// The DOM shell (design doc §10, §11): the menu, guide, settings, the shelf with
// its built-in songs and the kid's library, the import preview, the pause and
// results overlays, and the toast. Real <button>s everywhere — keyboard-navigable
// by the browser itself, and every label comes from the strings table. The play
// field stays canvas; this module owns everything that isn't the field.

import { t, i18n } from '../i18n/i18n';
import {
  MOOD_PALETTES,
  TIER_STARS,
  paletteForSong,
  songDifficulty,
  songTitle,
  type SongSeed,
} from '../data/songs';
import type { LibrarySong } from '../import/library';
import type { Piece } from '../data/pieces';
import { COMPOSERS, ERAS } from '../data/composers';
import type { ImportErrorKind } from '../import/flow';

export type ShelfEntry =
  | { kind: 'seed'; seed: SongSeed; stars: number; best: number; locked: boolean }
  | { kind: 'piece'; piece: Piece; stars: number; best: number; locked: boolean }
  | { kind: 'library'; song: LibrarySong; stars: number; best: number };

export interface ResultsData {
  score: number;
  stars: number;
  best: number;
  newBest: boolean;
  perfects: number;
  goods: number;
  misses: number;
  songTitle: string;
  /** Set only for the classical shelf — the bonus context, never a gate. */
  note?: { composer: string; years: string; era: string; fact: string; bio: string } | null;
}

export class DomUI {
  #root: HTMLElement;
  #hud: HTMLElement;
  #btnPause: HTMLButtonElement;
  #btnMute: HTMLButtonElement;
  #menu: HTMLElement;
  #btnPlay: HTMLButtonElement;
  #btnGuide: HTMLButtonElement;
  #btnSettings: HTMLButtonElement;
  #guide: HTMLElement;
  #btnGuideBack: HTMLButtonElement;
  #settings: HTMLElement;
  #btnSettingSound: HTMLButtonElement;
  #btnSettingDark: HTMLButtonElement;
  #btnSettingMotion: HTMLButtonElement;
  #btnSettingsBack: HTMLButtonElement;
  #shelf: HTMLElement;
  #shelfStars: HTMLElement;
  #progressTrack: HTMLElement;
  #progressScale: HTMLElement;
  #progressCaption: HTMLElement;
  #btnShelfBack: HTMLButtonElement;
  #cards: HTMLElement;
  #pauseOverlay: HTMLElement;
  #btnResume: HTMLButtonElement;
  #btnPauseMute: HTMLButtonElement;
  #btnReducedMotion: HTMLButtonElement;
  #btnQuit: HTMLButtonElement;
  #btnRetry: HTMLButtonElement;
  #btnBackToSongs: HTMLButtonElement;
  #resultsOverlay: HTMLElement;
  #toast: HTMLElement;
  #toastTimer: ReturnType<typeof setTimeout> | null = null;
  #fileInput: HTMLInputElement;
  #import: HTMLElement;
  #importTitle: HTMLElement;
  #importStatus: HTMLElement;
  #importMeta: HTMLElement;
  #btnImportPlay: HTMLButtonElement;
  #btnImportOther: HTMLButtonElement;
  #btnImportBack: HTMLButtonElement;
  #muted = false;
  #reducedMotion = false;
  #dark = false;

  onSong?: (id: string) => void;
  onImportFile?: (file: File) => void;
  onImportPlay?: () => void;
  onImportOther?: () => void;
  onImportBack?: () => void;
  onDeleteSong?: (id: string) => void;
  onResume?: () => void;
  onMute?: () => void;
  onReducedMotion?: () => void;
  onQuit?: () => void;
  onRetry?: () => void;
  onBackToSongs?: () => void;
  onPause?: () => void;
  onPlay?: () => void;
  onGuide?: () => void;
  onSettings?: () => void;
  onBackToMenu?: () => void;
  onToggleDark?: () => void;

  constructor(root: HTMLElement, muted: boolean, reducedMotion: boolean, dark: boolean) {
    this.#root = root;
    root.innerHTML = `
      <div id="hud" hidden>
        <button id="btn-pause" type="button"></button>
        <button id="btn-mute" type="button"></button>
      </div>
      <section id="menu" class="screen">
        <div id="menu-inner">
          <h1 id="menu-title">Tune Tap</h1>
          <p id="menu-subtitle"></p>
          <button id="btn-play" class="glossy primary" type="button"></button>
          <button id="btn-guide" class="glossy" type="button"></button>
          <button id="btn-settings" class="glossy" type="button"></button>
        </div>
      </section>
      <section id="guide" class="screen" hidden>
        <div class="inner-panel">
          <h1 id="guide-title"></h1>
          <p id="guide-intro"></p>
          <div class="guide-block">
            <h2 id="guide-controls"></h2>
            <p id="guide-pc"></p>
            <p id="guide-mobile"></p>
            <p id="guide-holds"></p>
          </div>
          <div class="guide-block">
            <h2 id="guide-scores"></h2>
            <p id="guide-scoring"></p>
            <p id="guide-stars"></p>
          </div>
          <button id="btn-guide-back" class="glossy" type="button"></button>
        </div>
      </section>
      <section id="settings" class="screen" hidden>
        <div class="inner-panel">
          <h1 id="settings-title"></h1>
          <button id="btn-setting-sound" class="toggle-btn" type="button"></button>
          <button id="btn-setting-dark" class="toggle-btn" type="button"></button>
          <button id="btn-setting-motion" class="toggle-btn" type="button"></button>
          <button id="btn-settings-back" class="glossy" type="button"></button>
        </div>
      </section>
      <section id="shelf" class="screen" hidden>
        <div id="shelf-topbar">
          <button id="btn-shelf-back" class="soft-btn" type="button"></button>
          <h1 id="shelf-title"></h1>
        </div>
        <div id="shelf-progress">
          <span id="shelf-stars" class="shelf-stars"></span>
          <div class="progress-body">
            <div id="shelf-progress-track" class="progress-track" role="progressbar"></div>
            <div id="shelf-progress-scale" class="progress-scale" aria-hidden="true"></div>
          </div>
          <p id="shelf-progress-caption"></p>
        </div>
        <div id="cards"></div>
      </section>
      <input id="file-input" type="file" accept="audio/*" hidden />
      <section id="import" class="screen" hidden>
        <div class="inner-panel">
          <h1 id="import-title"></h1>
          <p id="import-status"></p>
          <p id="import-meta" hidden></p>
          <button id="btn-import-play" class="glossy primary" type="button" disabled></button>
          <button id="btn-import-other" class="soft-btn" type="button"></button>
          <button id="btn-import-back" class="soft-btn" type="button"></button>
        </div>
      </section>
      <div id="pause-overlay" class="overlay" hidden>
        <div class="panel">
          <button id="btn-resume" type="button"></button>
          <button id="btn-pause-mute" type="button"></button>
          <button id="btn-reduced-motion" type="button"></button>
          <button id="btn-quit" type="button"></button>
        </div>
      </div>
      <div id="results-overlay" class="overlay" hidden>
        <div class="panel">
          <p id="results-song"></p>
          <div id="results-stars"></div>
          <p id="results-newbest" hidden></p>
          <p id="results-score"></p>
          <p id="results-accuracy"></p>
          <p id="results-breakdown"></p>
          <div id="results-note" hidden>
            <p id="results-note-who"></p>
            <p id="results-note-fact"></p>
            <p id="results-note-bio"></p>
          </div>
          <button id="btn-retry" type="button"></button>
          <button id="btn-back-to-songs" type="button"></button>
        </div>
      </div>
      <div id="toast" role="status" hidden></div>
    `;

    this.#hud = this.#el('#hud');
    this.#btnPause = this.#el<HTMLButtonElement>('#btn-pause');
    this.#btnMute = this.#el<HTMLButtonElement>('#btn-mute');
    this.#menu = this.#el('#menu');
    this.#btnPlay = this.#el<HTMLButtonElement>('#btn-play');
    this.#btnGuide = this.#el<HTMLButtonElement>('#btn-guide');
    this.#btnSettings = this.#el<HTMLButtonElement>('#btn-settings');
    this.#guide = this.#el('#guide');
    this.#btnGuideBack = this.#el<HTMLButtonElement>('#btn-guide-back');
    this.#settings = this.#el('#settings');
    this.#btnSettingSound = this.#el<HTMLButtonElement>('#btn-setting-sound');
    this.#btnSettingDark = this.#el<HTMLButtonElement>('#btn-setting-dark');
    this.#btnSettingMotion = this.#el<HTMLButtonElement>('#btn-setting-motion');
    this.#btnSettingsBack = this.#el<HTMLButtonElement>('#btn-settings-back');
    this.#shelf = this.#el('#shelf');
    this.#shelfStars = this.#el('#shelf-stars');
    this.#progressTrack = this.#el('#shelf-progress-track');
    this.#progressScale = this.#el('#shelf-progress-scale');
    this.#progressCaption = this.#el('#shelf-progress-caption');
    this.#btnShelfBack = this.#el<HTMLButtonElement>('#btn-shelf-back');
    this.#cards = this.#el('#cards');
    this.#pauseOverlay = this.#el('#pause-overlay');
    this.#btnResume = this.#el<HTMLButtonElement>('#btn-resume');
    this.#btnPauseMute = this.#el<HTMLButtonElement>('#btn-pause-mute');
    this.#btnReducedMotion = this.#el<HTMLButtonElement>('#btn-reduced-motion');
    this.#btnQuit = this.#el<HTMLButtonElement>('#btn-quit');
    this.#resultsOverlay = this.#el('#results-overlay');
    this.#btnRetry = this.#el<HTMLButtonElement>('#btn-retry');
    this.#btnBackToSongs = this.#el<HTMLButtonElement>('#btn-back-to-songs');
    this.#toast = this.#el('#toast');
    this.#fileInput = this.#el<HTMLInputElement>('#file-input');
    this.#import = this.#el('#import');
    this.#importTitle = this.#el('#import-title');
    this.#importStatus = this.#el('#import-status');
    this.#importMeta = this.#el('#import-meta');
    this.#btnImportPlay = this.#el<HTMLButtonElement>('#btn-import-play');
    this.#btnImportOther = this.#el<HTMLButtonElement>('#btn-import-other');
    this.#btnImportBack = this.#el<HTMLButtonElement>('#btn-import-back');

    this.#muted = muted;
    this.#reducedMotion = reducedMotion;
    this.#dark = dark;

    this.#el('#menu-subtitle').textContent = t('menuSubtitle');
    this.#btnPlay.textContent = t('menuPlay');
    this.#btnGuide.textContent = t('menuGuide');
    this.#btnSettings.textContent = t('menuSettings');
    this.#el('#guide-title').textContent = t('guideTitle');
    // guideIntro was written and translated but never rendered — the one sentence
    // that says what the game is was missing from the screen that explains it.
    this.#el('#guide-intro').textContent = t('guideIntro');
    this.#el('#guide-controls').textContent = t('guideControls');
    this.#el('#guide-pc').textContent = t('guidePc');
    this.#el('#guide-mobile').textContent = t('guideMobile');
    this.#el('#guide-holds').textContent = t('guideHolds');
    this.#el('#guide-scores').textContent = t('guideScores');
    this.#el('#guide-scoring').textContent = t('guideScoring');
    this.#el('#guide-stars').textContent = t('guideStars');
    this.#el('#settings-title').textContent = t('settingsTitle');
    this.#btnGuideBack.textContent = t('back');
    this.#btnSettingsBack.textContent = t('back');
    this.#btnShelfBack.textContent = t('back');
    this.#el('#shelf-title').textContent = t('shelfTitle');
    this.#btnPause.textContent = t('pause');
    this.#btnResume.textContent = t('resume');
    this.#btnQuit.textContent = t('quit');
    this.#btnRetry.textContent = t('retry');
    this.#btnBackToSongs.textContent = t('backToSongs');
    this.#btnImportPlay.textContent = t('importPlay');
    this.#btnImportOther.textContent = t('importOtherFile');
    this.#btnImportBack.textContent = t('back');
    this.#updateToggleLabels();

    this.#fileInput.addEventListener('change', () => {
      const file = this.#fileInput.files?.[0];
      if (file) this.onImportFile?.(file);
      this.#fileInput.value = '';
    });
    this.#btnImportPlay.addEventListener('click', () => this.onImportPlay?.());
    this.#btnImportOther.addEventListener('click', () => this.onImportOther?.());
    this.#btnImportBack.addEventListener('click', () => this.onImportBack?.());

    this.#btnPlay.addEventListener('click', () => this.onPlay?.());
    this.#btnGuide.addEventListener('click', () => this.onGuide?.());
    this.#btnSettings.addEventListener('click', () => this.onSettings?.());
    this.#btnGuideBack.addEventListener('click', () => this.onBackToMenu?.());
    this.#btnSettingsBack.addEventListener('click', () => this.onBackToMenu?.());
    this.#btnShelfBack.addEventListener('click', () => this.onBackToMenu?.());
    this.#btnSettingSound.addEventListener('click', () => this.onMute?.());
    this.#btnSettingDark.addEventListener('click', () => this.onToggleDark?.());
    this.#btnSettingMotion.addEventListener('click', () => this.onReducedMotion?.());
    this.#btnPause.addEventListener('click', () => this.onPause?.());
    this.#btnMute.addEventListener('click', () => this.onMute?.());
    this.#btnResume.addEventListener('click', () => this.onResume?.());
    this.#btnPauseMute.addEventListener('click', () => this.onMute?.());
    this.#btnReducedMotion.addEventListener('click', () => this.onReducedMotion?.());
    this.#btnQuit.addEventListener('click', () => this.onQuit?.());
    this.#btnRetry.addEventListener('click', () => this.onRetry?.());
    this.#btnBackToSongs.addEventListener('click', () => this.onBackToSongs?.());

    // Arrow keys move focus through the cards; Enter/Space is the browser's own
    // button behaviour, so keyboard play needs no extra wiring.
    this.#cards.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const buttons = [...this.#cards.querySelectorAll<HTMLButtonElement>('button:not([disabled])')];
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (index === -1) return;
      const cols = Math.max(2, Math.floor(this.#cards.clientWidth / 240));
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : -cols;
      const next = buttons[(index + step + buttons.length) % buttons.length];
      next?.focus();
    });
  }

  showMenu(): void {
    this.#hideOverlays();
    this.#hud.hidden = true;
    this.#hideScreens();
    this.#menu.hidden = false;
    this.#btnPlay.focus();
  }

  showGuide(): void {
    this.#hideOverlays();
    this.#hud.hidden = true;
    this.#hideScreens();
    this.#guide.hidden = false;
    this.#btnGuideBack.focus();
  }

  showSettings(): void {
    this.#hideOverlays();
    this.#hud.hidden = true;
    this.#hideScreens();
    this.#settings.hidden = false;
    this.#updateToggleLabels();
    this.#btnSettingSound.focus();
  }

  showShelf(entries: ShelfEntry[], totalStars: number): void {
    this.#hideOverlays();
    this.#hud.hidden = true;
    this.#hideScreens();
    this.#shelf.hidden = false;
    this.#renderProgress(totalStars);
    this.#cards.innerHTML = '';

    const importButton = document.createElement('button');
    importButton.type = 'button';
    importButton.className = 'card import-card';
    importButton.innerHTML = `
      <span class="import-glyph" aria-hidden="true"></span>
      <span class="card-title"></span>
      <span class="card-hint"></span>
    `;
    importButton.querySelector('.card-title')!.textContent = t('addYourSong');
    importButton.querySelector('.card-hint')!.textContent = t('addYourSongHint');
    importButton.addEventListener('click', () => this.triggerFilePick());
    this.#cards.appendChild(importButton);

    for (const entry of entries) {
      if (entry.kind === 'seed') this.#cards.appendChild(this.#card(entry));
    }

    // The classical shelf, grouped by era and running oldest first. The grouping is
    // the whole history lesson: a kid scrolling down is moving forward in time, and
    // the headings say what changed. Nothing here has to be read to play a note.
    const pieces = entries.filter((e): e is Extract<ShelfEntry, { kind: 'piece' }> => e.kind === 'piece');
    if (pieces.length > 0) {
      for (const era of ERAS) {
        const inEra = pieces.filter((e) => e.piece.era === era.id);
        if (inEra.length === 0) continue;
        this.#cards.appendChild(
          this.#sectionHeader(
            i18n.lang === 'es' ? era.nameEs : era.nameEn,
            `${era.from}–${era.to}`,
            i18n.lang === 'es' ? era.blurbEs : era.blurbEn,
          ),
        );
        for (const entry of inEra) this.#cards.appendChild(this.#card(entry));
      }
    }

    const library = entries.filter((e): e is Extract<ShelfEntry, { kind: 'library' }> => e.kind === 'library');
    if (library.length > 0) {
      const header = document.createElement('h2');
      header.className = 'your-songs';
      header.textContent = t('yourSongs');
      this.#cards.appendChild(header);
      for (const entry of library) {
        this.#cards.appendChild(this.#card(entry));
      }
    }
  }

  /**
   * The star count, and how far the next unlock is. All three milestones are drawn at
   * once, from TIER_STARS — a bare "★ 12" told a kid nothing about what 12 was worth,
   * and a single "next unlock" number hides that there are three of them. The count
   * itself stays: a kid must be able to read "★ 12", not only a bar.
   */
  #renderProgress(totalStars: number): void {
    const milestones = [TIER_STARS[2], TIER_STARS[3], TIER_STARS[4]];
    const max = milestones[milestones.length - 1]!;
    const value = Math.max(0, Math.min(totalStars, max));

    this.#shelfStars.textContent = `★ ${totalStars}`;

    const track = this.#progressTrack;
    track.innerHTML = '';
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(max));
    track.setAttribute('aria-valuenow', String(value));
    // The clamped value, not the raw one: past the last milestone the bar is full, and
    // "45 of 45" is what the bar says. The true count is right beside it as "★ 60".
    track.setAttribute('aria-label', t('starProgressLabel', { stars: value, max }));
    const fill = document.createElement('span');
    fill.className = 'progress-fill';
    fill.style.width = `${(value / max) * 100}%`;
    track.appendChild(fill);

    const scale = this.#progressScale;
    scale.innerHTML = '';
    for (const milestone of milestones) {
      const percent = (milestone / max) * 100;
      const notch = document.createElement('span');
      notch.className = 'progress-notch';
      placeOnTrack(notch, percent);
      track.appendChild(notch);
      const label = document.createElement('span');
      label.textContent = String(milestone);
      placeOnTrack(label, percent);
      scale.appendChild(label);
    }

    // The next milestone still ahead. Past the last one there is nothing to count
    // down to, so the line says the shelf is fully open instead of "0 more".
    const next = milestones.find((milestone) => milestone > totalStars);
    this.#progressCaption.textContent =
      next === undefined ? t('allSongsOpen') : t('moreToUnlock', { stars: next - totalStars });
  }

  /** A full-width heading that breaks the card grid into a named section. */
  #sectionHeader(title: string, dates: string, blurb: string): HTMLElement {
    const header = document.createElement('div');
    header.className = 'era-header';
    const h = document.createElement('h2');
    h.textContent = title;
    const when = document.createElement('span');
    when.className = 'era-dates';
    when.textContent = dates;
    h.appendChild(when);
    const p = document.createElement('p');
    p.textContent = blurb;
    header.append(h, p);
    return header;
  }

  showPause(muted: boolean, reducedMotion: boolean): void {
    this.#muted = muted;
    this.#reducedMotion = reducedMotion;
    this.#updateToggleLabels();
    this.#pauseOverlay.hidden = false;
    this.#btnResume.focus();
  }

  showResults(data: ResultsData): void {
    this.#hideOverlays();
    this.#hud.hidden = true;
    this.#resultsOverlay.hidden = false;

    // The song's own name — the results screen names the run a kid just finished.
    this.#el('#results-song').textContent = data.songTitle;

    // Stars land one at a time rather than all at once: three little arrivals read
    // as a reward, one simultaneous flip reads as a status line.
    const stars = this.#el('#results-stars');
    stars.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const dot = document.createElement('span');
      dot.className = 'star-dot';
      stars.appendChild(dot);
      if (i < data.stars) {
        if (this.#reducedMotion) {
          dot.classList.add('on');
        } else {
          window.setTimeout(() => dot.classList.add('on', 'pop'), 180 + i * 260);
        }
      }
    }

    const newBest = this.#el('#results-newbest');
    newBest.textContent = t('newBest');
    newBest.hidden = !data.newBest;

    const total = data.perfects + data.goods + data.misses;
    const accuracy = total > 0 ? Math.round(((data.perfects + data.goods * 0.5) / total) * 100) : 0;
    this.#el('#results-accuracy').textContent = `${accuracy}%`;
    this.#el('#results-breakdown').textContent =
      `${data.perfects} ${t('perfect')} · ${data.goods} ${t('good')} · ${data.misses} ${t('miss')}`;

    // The bonus layer, and the one place it gets real estate: a kid who just played
    // Ode to Joy is, for a few seconds, curious about Ode to Joy. It sits BELOW the
    // score and above nothing — "Again" is still the first thing the eye and the
    // keyboard land on, so a kid who does not care never has to deal with it.
    const note = this.#el('#results-note');
    if (data.note) {
      this.#el('#results-note-who').textContent =
        `${data.note.composer} · ${data.note.years} · ${data.note.era}`;
      this.#el('#results-note-fact').textContent = data.note.fact;
      // The paragraph, under the one-liner. It is capped in height and scrolls inside
      // itself (see index.html) so a long life never grows the panel past the buttons.
      const bio = this.#el('#results-note-bio');
      bio.textContent = data.note.bio;
      bio.scrollTop = 0;
      note.hidden = false;
    } else {
      note.hidden = true;
    }

    this.#countUp(this.#el('#results-score'), data.score, data.best);
    this.#btnRetry.focus();
  }

  /** Tick the score up to its final value — the number arriving feels earned. */
  #countUp(el: HTMLElement, score: number, best: number): void {
    const render = (value: number): void => {
      el.textContent = `${t('score')} · ${value}   ${t('best')} · ${best}`;
    };
    if (this.#reducedMotion || score <= 0) {
      render(score);
      return;
    }
    const started = performance.now();
    const DURATION = 700;
    const step = (now: number): void => {
      // Bail if the panel has gone away (retry pressed mid-count) — otherwise the
      // timer keeps writing into a hidden screen and fights the next run's results.
      if (this.#resultsOverlay.hidden) return;
      const p = Math.min(1, (now - started) / DURATION);
      render(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    render(0);
    requestAnimationFrame(step);
  }

  hideAll(): void {
    this.#hideOverlays();
    this.#hideScreens();
  }

  showHud(): void {
    this.#hud.hidden = false;
  }

  toast(message: string): void {
    this.#toast.textContent = message;
    this.#toast.hidden = false;
    if (this.#toastTimer) clearTimeout(this.#toastTimer);
    this.#toastTimer = setTimeout(() => {
      this.#toast.hidden = true;
    }, 2600);
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    this.#updateToggleLabels();
  }

  setReducedMotion(on: boolean): void {
    this.#reducedMotion = on;
    this.#updateToggleLabels();
  }

  setDark(on: boolean): void {
    this.#dark = on;
    this.#updateToggleLabels();
  }

  // ---- internals -------------------------------------------------------------

  // ---- import screen ---------------------------------------------------------

  triggerFilePick(): void {
    this.#fileInput.click();
  }

  showImportBusy(): void {
    this.#hideOverlays();
    this.#hud.hidden = true;
    this.#hideScreens();
    this.#import.hidden = false;
    this.#importTitle.textContent = t('importTitle');
    this.#importStatus.textContent = t('importListening');
    this.#importMeta.hidden = true;
    this.#btnImportPlay.disabled = true;
  }

  showImportPreview(song: LibrarySong): void {
    this.#importTitle.textContent = song.name;
    this.#importStatus.textContent =
      `${song.chart.notes.length} ${t('importNotes')}${song.bpm > 0 ? ` · ${Math.round(song.bpm)} ${t('importBpm')}` : ''}`;
    this.#importMeta.hidden = false;
    this.#importMeta.textContent = formatDuration(song.durationMs);
    this.#btnImportPlay.disabled = false;
    this.#btnImportPlay.focus();
  }

  showImportError(kind: ImportErrorKind): void {
    this.#importTitle.textContent = t('importTitle');
    this.#importStatus.textContent = importErrorCopy(kind);
    this.#importMeta.hidden = true;
    this.#btnImportPlay.disabled = true;
    this.#btnImportOther.focus();
  }

  #card(entry: ShelfEntry): HTMLButtonElement {
    const seed = entry.kind === 'seed' ? entry.seed : null;
    const piece = entry.kind === 'piece' ? entry.piece : null;
    const palette =
      entry.kind === 'seed'
        ? MOOD_PALETTES[entry.seed.mood]
        : entry.kind === 'piece'
          ? MOOD_PALETTES[entry.piece.mood]
          : paletteForSong(entry.song.id);
    const button = document.createElement('button');
    button.type = 'button';
    const locked = entry.kind !== 'library' && entry.locked;
    button.className = locked ? 'card locked' : 'card';
    if (locked) button.disabled = true;
    button.style.setProperty('--accent', palette.accent);
    button.style.setProperty('--deep', palette.deep);
    button.style.setProperty('--field', palette.field);
    button.style.setProperty('--warm', palette.warm);

    // A band of the song's own mood colours across the top of the card, so the
    // shelf reads as art at a glance rather than as a list of names. Pure CSS
    // gradients from the palette — the zero-asset rule holds (design doc §9).
    const art = document.createElement('span');
    art.className = 'card-art';
    art.setAttribute('aria-hidden', 'true');
    button.appendChild(art);

    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent =
      entry.kind === 'seed'
        ? songTitle(seed!, i18n.lang)
        : entry.kind === 'piece'
          ? (i18n.lang === 'es' ? piece!.titleEs : piece!.titleEn)
          : entry.song.name;
    button.appendChild(title);

    // Who wrote it and when — the one line of history that rides on the card itself.
    if (piece) {
      const by = document.createElement('span');
      by.className = 'card-composer';
      const composer = COMPOSERS[piece.composer];
      by.textContent = `${composer ? composer.name : piece.composer} · ${piece.year}`;
      button.appendChild(by);
    }

    // Tempo and how busy the chart is — the two things that tell a kid what they
    // are picking. Difficulty comes from the seed's density, never a slider (§14).
    const meta = document.createElement('span');
    meta.className = 'card-meta';
    const bpm = entry.kind === 'seed' ? seed!.bpm : entry.kind === 'piece' ? piece!.bpm : entry.song.bpm;
    const level =
      entry.kind === 'seed' ? songDifficulty(seed!) : entry.kind === 'piece' ? piece!.tier > 2 ? 3 : piece!.tier : 1;
    meta.append(`${bpm} ${t('importBpm')}`);
    const dots = document.createElement('span');
    dots.className = 'diff-dots';
    dots.setAttribute('aria-label', `${t('difficulty')} ${level}/3`);
    for (let i = 0; i < 3; i++) {
      const d = document.createElement('span');
      d.className = `diff-dot${i < level ? ' on' : ''}`;
      dots.appendChild(d);
    }
    meta.appendChild(dots);
    button.appendChild(meta);

    if (locked) {
      const tier = seed?.tier ?? piece?.tier ?? 1;
      const lock = document.createElement('span');
      lock.className = 'lock';
      lock.setAttribute('aria-label', t('locked'));
      button.appendChild(lock);
      const need = document.createElement('span');
      need.className = 'card-hint';
      // "★ 10 to unlock" — a bare "★ 10" was ambiguous with the stars a kid has
      // already earned, which are drawn the same way on every unlocked card.
      need.textContent = t('unlockAt', { stars: tier === 1 ? 0 : TIER_STARS[tier] });
      button.appendChild(need);
    } else {
      const stars = document.createElement('span');
      stars.className = 'card-stars';
      for (let i = 0; i < 3; i++) {
        const dot = document.createElement('span');
        dot.className = `star-dot${i < entry.stars ? ' on' : ''}`;
        stars.appendChild(dot);
      }
      button.appendChild(stars);
      if (entry.best > 0) {
        const best = document.createElement('span');
        best.className = 'card-hint';
        best.textContent = `${t('best')} ${entry.best}`;
        button.appendChild(best);
      }
    }

    if (entry.kind === 'library') {
      const del = document.createElement('span');
      del.className = 'card-del';
      del.textContent = '✕';
      del.setAttribute('aria-label', t('importDelete'));
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!del.classList.contains('armed')) {
          del.classList.add('armed');
          del.textContent = t('importDeleteConfirm');
          setTimeout(() => {
            del.classList.remove('armed');
            del.textContent = '✕';
          }, 3000);
          return;
        }
        this.onDeleteSong?.(entry.song.id);
      });
      button.appendChild(del);
    }

    button.addEventListener('click', () => {
      if (entry.kind === 'seed') this.onSong?.(entry.seed.id);
      else if (entry.kind === 'piece') this.onSong?.(entry.piece.id);
      else this.onSong?.(entry.song.id);
    });
    return button;
  }

  #hideOverlays(): void {
    this.#pauseOverlay.hidden = true;
    this.#resultsOverlay.hidden = true;
  }

  #hideScreens(): void {
    this.#menu.hidden = true;
    this.#guide.hidden = true;
    this.#settings.hidden = true;
    this.#shelf.hidden = true;
    this.#import.hidden = true;
  }

  #updateToggleLabels(): void {
    this.#btnMute.textContent = this.#muted ? t('unmute') : t('mute');
    this.#btnPauseMute.textContent = this.#muted ? t('unmute') : t('mute');
    // Real switches: the label stays the setting's name and the state rides on
    // `aria-pressed`, which a screen reader announces and CSS draws as a track and
    // knob. A '✓' glued onto the label was invisible to assistive tech and made the
    // button's accessible name change every time it was pressed.
    this.#toggle(this.#btnSettingSound, t('sound'), !this.#muted);
    this.#toggle(this.#btnSettingDark, t('darkMode'), this.#dark);
    this.#toggle(this.#btnSettingMotion, t('reducedMotion'), this.#reducedMotion);
    this.#toggle(this.#btnReducedMotion, t('reducedMotion'), this.#reducedMotion);
  }

  /** Render a toggle button as a labelled switch in the given state. */
  #toggle(button: HTMLButtonElement, label: string, on: boolean): void {
    button.setAttribute('aria-pressed', String(on));
    let text = button.querySelector('.toggle-label');
    let knob = button.querySelector('.toggle-switch');
    if (!text || !knob) {
      button.textContent = '';
      text = document.createElement('span');
      text.className = 'toggle-label';
      knob = document.createElement('span');
      knob.className = 'toggle-switch';
      knob.setAttribute('aria-hidden', 'true');
      knob.appendChild(document.createElement('span'));
      button.append(text, knob);
    }
    text.textContent = label;
  }

  #el<T extends HTMLElement = HTMLElement>(selector: string): T {
    const el = this.#root.querySelector<T>(selector);
    if (!el) throw new Error(`missing UI element ${selector}`);
    return el;
  }
}

/**
 * Put a mark at `percent` along the progress track. The top milestone sits at 100%,
 * where a centred mark hangs half outside the track (and its label off the row), so
 * that one anchors to the right edge instead.
 */
function placeOnTrack(el: HTMLElement, percent: number): void {
  if (percent >= 100) {
    el.style.right = '0';
  } else {
    el.style.left = `${percent}%`;
    el.style.transform = 'translateX(-50%)';
  }
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function importErrorCopy(kind: ImportErrorKind): string {
  switch (kind) {
    case 'too-big':
      return t('importTooBig');
    case 'decode':
      return t('importDecodeFailed');
    case 'too-short':
      return t('importTooShort');
    case 'no-beats':
      return t('importNoBeats');
  }
}