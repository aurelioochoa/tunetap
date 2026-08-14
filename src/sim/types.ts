// The sim's shared types. Everything under src/sim/ is pure data and pure functions
// (design doc §12): no DOM, no audio, no rendering — unit-testable under Vitest.

export type Lane = 0 | 1 | 2 | 3;

export interface TapNote {
  kind: 'tap';
  lane: Lane;
  /** Absolute time in seconds from the song start. */
  time: number;
}

export interface HoldNote {
  kind: 'hold';
  lane: Lane;
  time: number;
  /** Absolute end time in seconds. */
  end: number;
}

export type Note = TapNote | HoldNote;

export interface Chart {
  notes: Note[];
  /** Total song length in seconds. */
  duration: number;
}

export type Hit = 'perfect' | 'good' | 'miss';

export interface NoteState {
  note: Note;
  status: 'pending' | 'hit' | 'missed';
  result?: Hit;
  /** Signed timing error in seconds: negative = early, positive = late. */
  delta?: number;
}

export interface PlayState {
  chart: Chart;
  notes: NoteState[];
  combo: number;
  maxCombo: number;
  score: number;
  perfects: number;
  goods: number;
  misses: number;
  /** 0–3, computed by `finish()`. */
  stars: number;
  finished: boolean;
  /**
   * The most recent hit, for the renderer's judgement flash. Sim state rather than
   * renderer state so "was that early or late?" is one testable answer — the view
   * draws the spark above the hit line when `delta` is negative, below when positive
   * (design doc §7a), which is how a kid corrects without being told.
   */
  lastHit?: { lane: Lane; result: Hit; delta: number; time: number };
}

/** Hit windows in seconds (design doc §7a): Perfect ±60 ms, Good ±160 ms. */
export const WINDOW_PERFECT = 0.06;
export const WINDOW_GOOD = 0.16;

export const SCORE_PERFECT = 300;
export const SCORE_GOOD = 150;

/** Star thresholds: accuracy ratio needed per star count. */
export const STAR_3 = 0.95;
export const STAR_2 = 0.8;
export const STAR_1 = 0.6;