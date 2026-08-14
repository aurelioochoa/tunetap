// The save layer (design doc §C): two flat localStorage stores, forward-only
// migrations keyed on a version field, and the rule that a deploy must never take
// a kid's progress with it — an old-shape save is migrated or discarded, never
// crashed on. Audio blobs live in IndexedDB (Phase 3); small data stays here.

export interface Progress {
  version: 1;
  /** Total stars across all songs. */
  stars: number;
  /** songId → best score. */
  bests: Record<string, number>;
  /** songId → best stars (0–3). */
  starsBySong: Record<string, number>;
}

export interface Settings {
  muted: boolean;
  reducedMotion: boolean;
  /** Dark theme — also used by the play field, not just the UI. */
  dark: boolean;
}

const PROGRESS_KEY = 'tunetap.progress';
const SETTINGS_KEY = 'tunetap.settings';

export function freshProgress(): Progress {
  return { version: 1, stars: 0, bests: {}, starsBySong: {} };
}

export function freshSettings(): Settings {
  return { muted: false, reducedMotion: false, dark: false };
}

export function loadProgress(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Progress {
  const raw = read(storage, PROGRESS_KEY);
  if (raw === null) return freshProgress();
  try {
    return migrateProgress(JSON.parse(raw));
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: Progress, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  write(storage, PROGRESS_KEY, JSON.stringify(progress));
}

export function loadSettings(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Settings {
  const raw = read(storage, SETTINGS_KEY);
  if (raw === null) return { ...freshSettings(), dark: systemPrefersDark() };
  try {
    const parsed = JSON.parse(raw);
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      reducedMotion: typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : false,
      dark: typeof parsed.dark === 'boolean' ? parsed.dark : systemPrefersDark(),
    };
  } catch {
    return freshSettings();
  }
}

export function saveSettings(settings: Settings, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  write(storage, SETTINGS_KEY, JSON.stringify(settings));
}

/**
 * Record a finished song's result. Pure — returns the new progress and whether the
 * score is a new best, so tests can assert exact outcomes without touching storage.
 */
/**
 * How a run's stars affect the unlock total.
 * - `counts`     — a built-in song: its stars raise the total that opens new tiers.
 * - `song-only`  — an imported song: it keeps its own stars and best on its card,
 *                  but contributes nothing to unlocks (see the note in controller.ts).
 */
export type StarCredit = 'counts' | 'song-only';

export function applyResult(
  progress: Progress,
  songId: string,
  score: number,
  stars: number,
  credit: StarCredit = 'counts',
): { progress: Progress; newBest: boolean } {
  // A scoreless run is not an achievement. `score > (bests ?? -1)` made 0 > -1 true,
  // so the very first play of a song threw "New best!" at a kid who hit nothing
  // (seen in a browser 2026-08-14). The best is still *recorded* — that is what
  // makes the second run's comparison work — but the banner needs a real score.
  const previous = progress.bests[songId] ?? -1;
  const newBest = score > 0 && score > previous;
  const earned = progress.starsBySong[songId] ?? 0;
  const bestStars = Math.max(earned, stars);
  // The running total is recomputed as "remove what this song contributed, add what
  // it contributes now", so replaying a song can never inflate it. An imported song
  // is recorded exactly the same way but leaves the total untouched.
  const total = credit === 'counts' ? progress.stars - earned + bestStars : progress.stars;
  return {
    progress: {
      version: 1,
      stars: total,
      bests: { ...progress.bests, [songId]: Math.max(progress.bests[songId] ?? -1, score) },
      starsBySong: { ...progress.starsBySong, [songId]: bestStars },
    },
    newBest,
  };
}

/** Stars already earned on a song. */
export function starsFor(progress: Progress, songId: string): number {
  return progress.starsBySong[songId] ?? 0;
}

function migrateProgress(parsed: unknown): Progress {
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('unrecognised save shape');
  }
  const p = parsed as Record<string, unknown>;
  if (p.version === 1) {
    return {
      version: 1,
      stars: typeof p.stars === 'number' ? p.stars : 0,
      bests: isStringMap(p.bests) ? p.bests : {},
      starsBySong: isStringMap(p.starsBySong) ? p.starsBySong : {},
    };
  }
  throw new Error('save version newer than this build');
}

/** Follow the OS setting until the kid picks a theme (design doc §C). */
function systemPrefersDark(): boolean {
  try {
    return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

function isStringMap(value: unknown): value is Record<string, number> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === 'number')
  );
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function read(storage: Pick<Storage, 'getItem'> | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(storage: Pick<Storage, 'setItem'> | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    /* full or blocked storage — the game plays on, the save just won't land */
  }
}