// The controller: the state machine that owns a session (design doc §5, §8).
// shelf → countin → playing → results, pause/quit reachable from anywhere on the
// play side. Game time comes from the AudioContext clock minus the song's start
// offset (design doc §12), so hit windows are sample-accurate.

import { audio } from './audio';
import { InputManager } from './input';
import { GameView } from '../render/game';
import { DomUI, type ShelfEntry, type ResultsData } from '../ui/dom';
import { SONGS, TIER_STARS, paletteForSong, songById, songTitle } from '../data/songs';
import { composeSong } from '../sim/compose';
import { arrangePiece } from '../sim/arrange';
import { chartFromComposition } from '../sim/chart';
import { PIECES, pieceById, type Piece } from '../data/pieces';
import { COMPOSERS, ERAS } from '../data/composers';
import { advance, createPlay, finish, release, tap } from '../sim/play';
import type { PlayState } from '../sim/types';
import { analyzeFile } from '../import/flow';
import { addSong, deleteSong as deleteLibrarySong, listSongs, getSong as getLibrarySong, type LibrarySong } from '../import/library';
import {
  applyResult,
  loadProgress,
  loadSettings,
  saveProgress,
  saveSettings,
  starsFor,
  type Progress,
  type Settings,
} from './save';
import { t, i18n } from '../i18n/i18n';
import type { SongHandle } from './audio';

/** Count-in length in seconds before the first beat (design doc §3). */
const COUNTIN = 3.0;
/** Minimum gap between miss sounds so a dense section doesn't pile them up. */
const MISS_SOUND_GAP = 0.15;

type Screen =
  | 'menu'
  | 'shelf'
  | 'guide'
  | 'settings'
  // The import screen is a screen like any other: it was being shown without ever
  // being recorded here, so the state machine could not answer "where am I?" — and
  // ESC, which asks exactly that, had nothing to go on.
  | 'import'
  | 'countin'
  | 'playing'
  | 'paused'
  | 'results';

export class Controller {
  #canvas: HTMLCanvasElement;
  #view: GameView;
  #ui: DomUI;
  #input: InputManager;
  #progress: Progress;
  #settings: Settings;

  #screen: Screen = 'menu';
  #currentId: string | null = null;
  /** The playing song's display name — an imported song has no seed to look up. */
  #currentTitle: string | null = null;
  #play: PlayState | null = null;
  #handle: SongHandle | null = null;
  #songTime = 0;
  #lastMissSound = -1;
  #mourned = new Set<PlayState['notes'][number]>();
  /** Analysed but not yet committed — the import preview (design doc §3). */
  #pendingImport: LibrarySong | null = null;
  /** The decoded buffer behind #pendingImport, so Play needs no second decode. */
  #pendingBuffer: AudioBuffer | null = null;

  constructor(root: HTMLElement, progress: Progress, settings: Settings) {
    this.#progress = progress;
    this.#settings = settings;
    // The canvas must be created AFTER the DOM UI: DomUI builds its markup with
    // `root.innerHTML`, which replaces every child of #app — a canvas created
    // beforehand would be silently detached (no error, just a blank field).
    this.#ui = new DomUI(root, settings.muted, settings.reducedMotion, settings.dark);
    const canvas = document.createElement('canvas');
    root.appendChild(canvas);
    this.#canvas = canvas;
    const palette = composeSong(SONGS[0]!).palette;
    this.#view = new GameView(canvas, palette, settings.reducedMotion, SONGS[0]!.mood);
    this.#view.setDark(settings.dark);
    this.#view.setLabels({ perfect: t('perfect'), good: t('good'), miss: t('miss') });
    this.#input = new InputManager({
      onTap: (lane) => this.tap(lane),
      onRelease: (lane) => this.release(lane),
      onPause: () => this.togglePause(),
      onMute: () => this.toggleMute(),
      onBack: () => this.back(),
    });
    this.#input.attach(canvas);

    this.#ui.onSong = (id) => void this.startSong(id);
    this.#ui.onImportFile = (file) => void this.importFile(file);
    this.#ui.onImportPlay = () => void this.commitImport();
    this.#ui.onImportOther = () => this.#ui.triggerFilePick();
    this.#ui.onImportBack = () => this.quitToShelf();
    this.#ui.onDeleteSong = (id) => void this.removeLibrarySong(id);
    this.#ui.onResume = () => this.togglePause();
    this.#ui.onMute = () => this.toggleMute();
    this.#ui.onReducedMotion = () => this.toggleReducedMotion();
    this.#ui.onQuit = () => this.quitToShelf();
    this.#ui.onRetry = () => this.#currentId && this.startSong(this.#currentId);
    this.#ui.onBackToSongs = () => this.quitToShelf();
    this.#ui.onPause = () => this.togglePause();
    this.#ui.onPlay = () => void this.showShelf();
    this.#ui.onGuide = () => this.showGuide();
    this.#ui.onSettings = () => this.showSettings();
    this.#ui.onBackToMenu = () => this.quitToMenu();
    this.#ui.onToggleDark = () => this.toggleDark();

    window.addEventListener('resize', () => this.#view.resize());
    // A kid who switches tabs mid-song comes back to a paused game, not to a song
    // that kept playing without them. The game loop and the note scheduler both
    // stall while hidden, so without this the clock runs on and every note in the
    // gap is scored as a miss the moment the tab is visible again.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && (this.#screen === 'playing' || this.#screen === 'countin')) {
        this.togglePause();
      }
    });
    audio.setMuted(this.#settings.muted);
    this.#applyTheme(settings.dark);

    this.showMenu();
    requestAnimationFrame(() => this.loop());
  }

  // ---- session flow ----------------------------------------------------------

  async startSong(id: string): Promise<void> {
    const seed = songById(id);
    if (seed) {
      this.startComposition(seed);
      return;
    }
    const piece = pieceById(id);
    if (piece) {
      this.startPiece(piece);
      return;
    }
    // Imported song: load its chart from the library and decode its audio.
    let lib: LibrarySong | undefined;
    try {
      lib = await getLibrarySong(id);
    } catch {
      lib = undefined;
    }
    if (!lib) return;
    await this.startLibrarySong(lib);
  }

  async startLibrarySong(lib: LibrarySong, buffer?: AudioBuffer): Promise<void> {
    audio.ensure();
    if (this.#screen === 'paused') audio.resume();
    audio.stopSong();
    this.#play = createPlay(lib.chart);
    this.#mourned.clear();
    this.#currentId = lib.id;
    this.#currentTitle = lib.name;
    this.#view.setPalette(paletteForSong(lib.id));
    this.#view.announce(lib.name, null);
    try {
      this.#handle = audio.playBuffer(buffer ?? (await decodeBlob(lib.audioBlob)), COUNTIN);
    } catch {
      this.#ui.toast(t('importDecodeFailed'));
      this.quitToShelf();
      return;
    }
    this.#screen = 'countin';
    this.#ui.hideAll();
    this.#ui.showHud();
  }

  /** A written-out classical piece: same path as a generated song, different source. */
  private startPiece(piece: Piece): void {
    audio.ensure();
    if (this.#screen === 'paused') audio.resume();
    audio.stopSong();

    const comp = arrangePiece(piece);
    this.#play = createPlay(chartFromComposition(comp));
    this.#mourned.clear();
    this.#currentId = piece.id;
    this.#currentTitle = i18n.lang === 'es' ? piece.titleEs : piece.titleEn;
    this.#view.setPalette(comp.palette, piece.mood);
    this.#view.announce(this.#currentTitle, comp.beat);
    this.#handle = audio.playComposition(comp, COUNTIN);
    this.#screen = 'countin';
    this.#ui.hideAll();
    this.#ui.showHud();
  }

  private startComposition(seed: (typeof SONGS)[number]): void {
    audio.ensure();
    if (this.#screen === 'paused') audio.resume();
    audio.stopSong();

    const comp = composeSong(seed);
    const chart = chartFromComposition(comp);
    this.#play = createPlay(chart);
    this.#mourned.clear();
    this.#currentId = seed.id;
    this.#currentTitle = songTitle(seed, i18n.lang);
    this.#view.setPalette(comp.palette, seed.mood);
    // The beat grid drives the backdrop pulse and the hit line, so the field
    // breathes with the music rather than on a free-running sine.
    this.#view.announce(this.#currentTitle, comp.beat);
    this.#handle = audio.playComposition(comp, COUNTIN);
    this.#screen = 'countin';
    this.#ui.hideAll();
    this.#ui.showHud();
  }

  quitToShelf(): void {
    if (this.#screen === 'paused') audio.resume();
    audio.stopSong();
    this.#handle = null;
    this.#screen = 'shelf';
    this.#play = null;
    this.showShelf();
  }

  showMenu(): void {
    this.#screen = 'menu';
    this.#ui.showMenu();
  }

  showGuide(): void {
    this.#screen = 'guide';
    this.#ui.showGuide();
  }

  showSettings(): void {
    this.#screen = 'settings';
    this.#ui.showSettings();
  }

  /** From the shelf, guide or settings back to the menu. */
  quitToMenu(): void {
    if (this.#screen === 'paused') audio.resume();
    audio.stopSong();
    this.#handle = null;
    this.#play = null;
    this.showMenu();
  }

  /**
   * ESC: one step back from wherever we are (design doc §10). On the play side it
   * is the pause key, because leaving a song mid-run should be a deliberate choice
   * from the pause panel, not one stray keypress.
   */
  back(): void {
    switch (this.#screen) {
      case 'playing':
      case 'countin':
      case 'paused':
        this.togglePause();
        return;
      case 'guide':
      case 'settings':
      case 'shelf':
        this.quitToMenu();
        return;
      case 'import':
        this.quitToShelf();
        return;
      case 'results':
        this.quitToShelf();
        return;
      default:
        // Already at the menu — nowhere further back to go.
        return;
    }
  }

  togglePause(): void {
    if (this.#screen === 'playing' || this.#screen === 'countin') {
      audio.suspend();
      this.#screen = 'paused';
      this.#ui.showPause(this.#settings.muted, this.#settings.reducedMotion);
    } else if (this.#screen === 'paused') {
      audio.resume();
      this.#screen = this.#songTime < 0 ? 'countin' : 'playing';
      this.#ui.hideAll();
      this.#ui.showHud();
    }
  }

  toggleMute(): void {
    this.#settings.muted = !this.#settings.muted;
    audio.setMuted(this.#settings.muted);
    this.#ui.setMuted(this.#settings.muted);
    saveSettings(this.#settings);
  }

  toggleReducedMotion(): void {
    this.#settings.reducedMotion = !this.#settings.reducedMotion;
    this.#view.setReducedMotion(this.#settings.reducedMotion);
    this.#ui.setReducedMotion(this.#settings.reducedMotion);
    saveSettings(this.#settings);
  }

  toggleDark(): void {
    this.#settings.dark = !this.#settings.dark;
    this.#applyTheme(this.#settings.dark);
    saveSettings(this.#settings);
  }

  // ---- input ----------------------------------------------------------------

  tap(lane: 0 | 1 | 2 | 3): void {
    if (this.#screen !== 'playing' && this.#screen !== 'countin') return;
    const play = this.#play;
    if (!play || !this.#handle) return;
    const time = Math.max(0, this.#songTime);
    const hit = tap(play, lane, time);
    if (hit) {
      audio.playHitBlip(play.combo);
      // `tap()` returns 'perfect' | 'good' | null — never 'miss'. The signed error
      // it records lets the spark land above the hit line when the kid was early
      // and below it when late (design doc §7a).
      this.#view.celebrate(lane, time, hit, play.lastHit?.delta ?? 0);
    } else {
      this.#view.nudge(lane, time);
    }
  }

  release(lane: 0 | 1 | 2 | 3): void {
    if (this.#screen !== 'playing') return;
    const play = this.#play;
    if (!play) return;
    const before = play.misses;
    release(play, lane, this.#songTime);
    if (play.misses > before) {
      audio.playMiss();
      this.#lastMissSound = this.#songTime;
    }
  }

  // ---- the loop -------------------------------------------------------------

  loop(): void {
    const play = this.#play;

    if (play && (this.#screen === 'countin' || this.#screen === 'playing')) {
      this.#songTime = this.#handle ? audio.now - this.#handle.startCtxTime : 0;

      if (this.#screen === 'countin' && this.#songTime >= 0) this.#screen = 'playing';

      if (this.#screen === 'playing') {
        advance(play, this.#songTime);
        this.#view.noteCombo(play.combo);
        this.#reportMisses(play);
        if (this.#songTime >= play.chart.duration) {
          this.#endSong(play);
        }
      }
    }

    this.#draw();
    requestAnimationFrame(() => this.loop());
  }

  // ---- internals ------------------------------------------------------------

  #reportMisses(play: PlayState): void {
    for (const ns of play.notes) {
      if (ns.status === 'missed' && !this.#mourned.has(ns)) {
        this.#mourned.add(ns);
        this.#view.mourn(ns.note.lane, this.#songTime);
        if (this.#songTime - this.#lastMissSound > MISS_SOUND_GAP) {
          audio.playMiss();
          this.#lastMissSound = this.#songTime;
        }
      }
    }
  }

  #endSong(play: PlayState): void {
    finish(play);
    audio.stopSong();
    this.#handle = null;
    const id = this.#currentId;
    if (id) {
      const seed = songById(id);
      // An imported song keeps its stars and its best on its own card, but those
      // stars do NOT count toward the unlock total: imported charts are tap-only
      // and sparser than the built-ins, so 15 uploads would open tier 4 (45 stars)
      // without ever playing a built-in song. `applyResult` stays pure and the
      // rule lives here, where "is this one of ours?" is answerable.
      const piece = pieceById(id);
      const { progress, newBest } = applyResult(
        this.#progress,
        id,
        play.score,
        play.stars,
        seed || piece ? 'counts' : 'song-only',
      );
      this.#progress = progress;
      saveProgress(progress);
      const data: ResultsData = {
        score: play.score,
        stars: play.stars,
        best: progress.bests[id] ?? play.score,
        newBest,
        perfects: play.perfects,
        goods: play.goods,
        misses: play.misses,
        songTitle: seed ? songTitle(seed, i18n.lang) : (this.#currentTitle ?? id),
        note: piece ? this.#pieceNote(piece) : null,
      };
      this.#screen = 'results';
      this.#ui.showResults(data);
    } else {
      this.#screen = 'results';
    }
  }

  /** The composer line for the results screen, in the kid's language. */
  #pieceNote(piece: Piece): NonNullable<ResultsData['note']> | null {
    const composer = COMPOSERS[piece.composer];
    const era = ERAS.find((e) => e.id === piece.era);
    if (!composer || !era) return null;
    const es = i18n.lang === 'es';
    return {
      composer: composer.name,
      years: `${composer.born}–${composer.died}`,
      era: `${es ? era.nameEs : era.nameEn}, ${es ? composer.countryEs : composer.countryEn}`,
      fact: es ? composer.factEs : composer.factEn,
      bio: es ? composer.bioEs : composer.bioEn,
    };
  }

  #draw(): void {
    const play = this.#play;
    if (!play) {
      this.#view.drawIdle();
      return;
    }
    let countinPulse: number | null = null;
    if (this.#screen === 'countin' || (this.#screen === 'paused' && this.#songTime < 0)) {
      const phase = (this.#songTime + COUNTIN) % 0.75;
      countinPulse = Math.max(0, Math.sin((phase / 0.75) * Math.PI));
    }
    this.#view.draw(play, this.#songTime, countinPulse);
  }

  showShelf(): void {
    this.#screen = 'shelf';
    void (async () => {
      let lib: LibrarySong[] = [];
      try {
        lib = await listSongs();
      } catch {
        lib = [];
      }
      // The listing is async: if a song already started playing while we were
      // reading the library (Play it! does exactly that), don't stomp the field.
      if (this.#screen !== 'shelf') return;
      const entries: ShelfEntry[] = [
        ...SONGS.map((seed) => ({
          kind: 'seed' as const,
          seed,
          stars: starsFor(this.#progress, seed.id),
          best: this.#progress.bests[seed.id] ?? 0,
          locked: seed.tier > 1 && this.#progress.stars < TIER_STARS[seed.tier],
        })),
        ...PIECES.map((piece) => ({
          kind: 'piece' as const,
          piece,
          stars: starsFor(this.#progress, piece.id),
          best: this.#progress.bests[piece.id] ?? 0,
          locked: piece.tier > 1 && this.#progress.stars < TIER_STARS[piece.tier],
        })),
        ...lib.map((song) => ({
          kind: 'library' as const,
          song,
          stars: starsFor(this.#progress, song.id),
          best: this.#progress.bests[song.id] ?? 0,
        })),
      ];
      this.#ui.showShelf(entries, this.#progress.stars);
    })();
  }

  // ---- import (Phase 3) ------------------------------------------------------

  async importFile(file: File): Promise<void> {
    this.#screen = 'import';
    // The AudioContext is normally created when a song starts — but a kid can reach
    // "Add your song" from the shelf without ever starting one, and then decoding
    // has no context and EVERY file failed with "I couldn't read that file"
    // (reproduced in a browser 2026-08-14 with a valid WAV). Picking a file is
    // itself a user gesture, so the context may be created right here.
    audio.ensure();
    this.#ui.showImportBusy();
    this.#pendingBuffer = null;
    const result = await analyzeFile(file, async (data) => {
      const buf = await decodeData(data);
      this.#pendingBuffer = buf;
      return buf;
    });
    if (result.kind === 'error') {
      this.#ui.showImportError(result.error);
      return;
    }
    this.#pendingImport = result.song;
    this.#ui.showImportPreview(result.song);
  }

  /** "Play it!" — commit the previewed song to the library and start it. */
  async commitImport(): Promise<void> {
    const song = this.#pendingImport;
    if (!song) return;
    try {
      await addSong(song);
    } catch {
      // Storage blocked — the song still plays for this session.
    }
    this.#pendingImport = null;
    this.showShelf();
    const buffer = this.#pendingBuffer;
    this.#pendingBuffer = null;
    await this.startLibrarySong(song, buffer ?? undefined);
  }

  async removeLibrarySong(id: string): Promise<void> {
    try {
      await deleteLibrarySong(id);
    } catch {
      return;
    }
    if (this.#currentId === id) this.quitToShelf();
    this.showShelf();
  }

  #applyTheme(dark: boolean): void {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    this.#view.setDark(dark);
    this.#ui.setDark(dark);
  }
}

/** Decode an ArrayBuffer on the shared context (AudioBuffer also satisfies
 *  flow.ts's structural DecodedAudio: duration, sampleRate, numberOfChannels,
 *  getChannelData). */
async function decodeData(data: ArrayBuffer): Promise<AudioBuffer> {
  const ctx = audio.ctx;
  if (!ctx) throw new Error('no audio context');
  return ctx.decodeAudioData(data);
}

/** Decode a library blob for playback. */
async function decodeBlob(blob: Blob): Promise<AudioBuffer> {
  return decodeData(await blob.arrayBuffer());
}