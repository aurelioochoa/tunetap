// The play sim: hit judgement, scoring, combo, holds, stars. Pure functions over a
// plain PlayState (design doc §12) — no audio, no rendering, so tests assert exact
// outcomes. The renderer and the audio engine both read the same state.

import {
  SCORE_GOOD,
  SCORE_PERFECT,
  STAR_1,
  STAR_2,
  STAR_3,
  WINDOW_GOOD,
  WINDOW_PERFECT,
  type Chart,
  type Hit,
  type Lane,
  type NoteState,
  type PlayState,
} from './types';

export function createPlay(chart: Chart): PlayState {
  return {
    chart,
    notes: chart.notes.map((note) => ({ note, status: 'pending' })),
    combo: 0,
    maxCombo: 0,
    score: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    stars: 0,
    finished: false,
  };
}

/**
 * A tap on a lane. Hits the earliest pending note in that lane whose start is within
 * the Good window. A tap with nothing in range does nothing — no penalty, no combo
 * break: punishing a kid for tapping the air would be losing on the interface
 * (VALUES.md), and empty taps just sparkle the lane.
 *
 * Returns the hit result, or null if nothing was hit. Never 'miss': a tap either
 * lands on a note (perfect/good) or finds nothing, and only the clock (`advance`)
 * or an early release turns a note into a miss. The narrow return type is what
 * lets callers skip a branch that could never run.
 */
export function tap(state: PlayState, lane: Lane, time: number): Exclude<Hit, 'miss'> | null {
  const target = state.notes.find(
    (n) =>
      n.note.lane === lane &&
      n.status === 'pending' &&
      Math.abs(n.note.time - time) <= WINDOW_GOOD + 1e-9,
  );
  if (!target) return null;

  const delta = time - target.note.time;
  // Epsilon: the windows are exact decimals (0.06/0.16) and a boundary tap like
  // 2 + (−0.06) arrives as 1.9399999…, so a bare <= would wrongly reject it.
  const hit: Hit = Math.abs(delta) <= WINDOW_PERFECT + 1e-9 ? 'perfect' : 'good';
  target.status = 'hit';
  target.result = hit;
  target.delta = delta;
  state.lastHit = { lane, result: hit, delta, time };
  state.combo++;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.score += hit === 'perfect' ? SCORE_PERFECT : SCORE_GOOD;
  if (hit === 'perfect') state.perfects++;
  else state.goods++;
  return hit;
}

/**
 * Releasing a hold lane early converts the hold into a miss — the one penalty in the
 * game, and it is legible: the note visibly breaks at the moment of release.
 */
export function release(state: PlayState, lane: Lane, time: number): void {
  // Match the hold the finger is actually on — the one whose own span contains
  // `time` — not merely the first 'hit' hold in the lane. A completed hold keeps
  // status 'hit' for the rest of the song, so matching on lane+status alone made
  // every later hold in that lane unbreakable, and let a stray release (a second
  // finger tapping empty air, since input.ts maps every pointerup to release())
  // reach a hold that had already finished.
  const held = state.notes.find(
    (n) =>
      n.note.kind === 'hold' &&
      n.note.lane === lane &&
      n.status === 'hit' &&
      time >= n.note.time - WINDOW_GOOD &&
      time <= n.note.end + WINDOW_GOOD,
  );
  if (!held || held.note.kind !== 'hold') return;
  if (time < held.note.end - WINDOW_GOOD) {
    held.status = 'missed';
    held.result = 'miss';
    state.misses++;
    state.combo = 0;
  }
}

/**
 * Advance the clock: notes whose window has fully passed become misses. Held holds
 * complete automatically once their end passes — they are already 'hit', so the
 * pending guard skips them and nothing more is needed.
 */
export function advance(state: PlayState, time: number): void {
  for (const n of state.notes) {
    if (n.status !== 'pending') continue;
    if (n.note.time + WINDOW_GOOD < time) {
      n.status = 'missed';
      n.result = 'miss';
      state.misses++;
      state.combo = 0;
    }
  }
}

/** Stars from accuracy (design doc §8 — stars are only ever earned, never lost). */
export function computeStars(state: PlayState): number {
  const total = state.notes.length;
  if (total === 0) return 3;
  const ratio = (state.perfects + 0.5 * state.goods) / total;
  if (ratio >= STAR_3) return 3;
  if (ratio >= STAR_2) return 2;
  if (ratio >= STAR_1) return 1;
  return 0;
}

export function finish(state: PlayState): void {
  state.stars = computeStars(state);
  state.finished = true;
}

export function progress(state: PlayState): number {
  if (state.chart.duration <= 0) return 1;
  const last = state.notes.reduce((max, n) => Math.max(max, n.note.kind === 'hold' ? n.note.end : n.note.time), 0);
  return Math.min(1, last / state.chart.duration);
}

export function isPending(state: PlayState): boolean {
  return state.notes.some((n) => n.status === 'pending');
}