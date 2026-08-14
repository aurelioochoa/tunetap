import { describe, expect, it } from 'vitest';
import type { Chart, PlayState } from './types';
import { SCORE_GOOD, SCORE_PERFECT, WINDOW_GOOD, WINDOW_PERFECT } from './types';
import { advance, computeStars, createPlay, finish, release, tap } from './play';

/** One tap + one hold, both in lane 1, 10 s apart. */
const CHART: Chart = {
  duration: 12,
  notes: [
    { kind: 'tap', lane: 1, time: 2 },
    { kind: 'hold', lane: 1, time: 10, end: 11.5 },
  ],
};

function fresh(): PlayState {
  return createPlay(CHART);
}

describe('tap', () => {
  it('hits a Perfect inside ±60 ms', () => {
    for (const delta of [-0.06, 0, 0.06]) {
      const state = fresh();
      expect(tap(state, 1, 2 + delta)).toBe('perfect');
      expect(state.perfects).toBe(1);
      expect(state.score).toBe(SCORE_PERFECT);
    }
  });

  it('hits a Good between ±160 ms and beyond the Perfect window', () => {
    for (const delta of [-0.16, -0.07, 0.07, 0.16]) {
      const state = fresh();
      expect(tap(state, 1, 2 + delta)).toBe('good');
      expect(state.goods).toBe(1);
      expect(state.score).toBe(SCORE_GOOD);
    }
  });

  it('misses outside the Good window', () => {
    for (const delta of [-0.17, 0.17, -1, 1.5]) {
      const state = fresh();
      expect(tap(state, 1, 2 + delta)).toBeNull();
      expect(state.misses).toBe(0);
      expect(state.combo).toBe(0);
    }
  });

  it('tapping an empty lane is a no-op, not a penalty', () => {
    const state = fresh();
    expect(tap(state, 2, 2)).toBeNull();
    expect(tap(state, 0, 2)).toBeNull();
    expect(state.misses).toBe(0);
    expect(state.combo).toBe(0);
    expect(state.score).toBe(0);
  });

  it('hits the earliest pending note in a lane', () => {
    const state = fresh();
    expect(tap(state, 1, 2.15)).toBe('good');
    expect(state.notes[0]!.status).toBe('hit');
    // The hold is still pending; a tap just before it hits it.
    expect(tap(state, 1, 9.95)).toBe('perfect');
    expect(state.notes[1]!.status).toBe('hit');
  });

  it('a second tap on the same lane cannot double-hit', () => {
    const state = fresh();
    tap(state, 1, 2);
    expect(tap(state, 1, 2)).toBeNull();
  });
});

describe('advance', () => {
  it('marks a note missed once its window has fully passed', () => {
    const state = fresh();
    advance(state, 2 + WINDOW_GOOD + 0.01);
    expect(state.notes[0]!.status).toBe('missed');
    expect(state.misses).toBe(1);
    expect(state.combo).toBe(0);
  });

  it('does not miss notes still inside their window', () => {
    const state = fresh();
    advance(state, 2 + WINDOW_GOOD - 0.01);
    expect(state.notes[0]!.status).toBe('pending');
  });

  it('a held hold completes automatically at its end', () => {
    const state = fresh();
    tap(state, 1, 2);
    tap(state, 1, 10);
    advance(state, 11.6);
    expect(state.notes[1]!.status).toBe('hit');
    expect(state.misses).toBe(0);
  });

  it('a hold that was never hit is missed', () => {
    const state = fresh();
    advance(state, 10 + WINDOW_GOOD + 0.01);
    expect(state.notes[1]!.status).toBe('missed');
  });
});

describe('release', () => {
  it('releasing early converts a held hold into a miss', () => {
    const state = fresh();
    tap(state, 1, 10);
    expect(state.combo).toBe(1);
    release(state, 1, 10.4);
    expect(state.notes[1]!.status).toBe('missed');
    expect(state.misses).toBe(1);
    expect(state.combo).toBe(0);
  });

  it('releasing at or after the end is fine', () => {
    const state = fresh();
    tap(state, 1, 10);
    release(state, 1, 11.6);
    expect(state.notes[1]!.status).toBe('hit');
  });

  it('releasing a lane with nothing held is a no-op', () => {
    const state = fresh();
    release(state, 1, 10);
    expect(state.misses).toBe(0);
  });
});

// Two holds in ONE lane. The single-hold fixture above cannot catch a release()
// that matches by lane+status alone: once the lane's first hold completes it stays
// 'hit' forever and absorbs every later release, so holds after the first can never
// be broken (verified in a browser 2026-08-14 — the second hold, released instantly,
// still scored 600 and kept the combo).
describe('release with several holds in one lane', () => {
  const TWO_HOLDS: Chart = {
    duration: 20,
    notes: [
      { kind: 'hold', lane: 1, time: 2, end: 4 },
      { kind: 'hold', lane: 1, time: 10, end: 12 },
    ],
  };

  it('breaks the SECOND hold when it is released early', () => {
    const state = createPlay(TWO_HOLDS);
    tap(state, 1, 2);
    advance(state, 4.2); // the first hold completes and stays 'hit'
    tap(state, 1, 10);
    release(state, 1, 10.2); // let go almost immediately
    expect(state.notes[1]!.status).toBe('missed');
    expect(state.misses).toBe(1);
    expect(state.combo).toBe(0);
  });

  it('leaves a completed hold alone when a later release lands in its lane', () => {
    const state = createPlay(TWO_HOLDS);
    tap(state, 1, 2);
    advance(state, 4.2);
    release(state, 1, 6); // a stray release between the two holds
    expect(state.notes[0]!.status).toBe('hit');
    expect(state.misses).toBe(0);
    expect(state.combo).toBe(1);
  });

  it('a second finger tapping empty air cannot break the hold under the first', () => {
    // input.ts maps every pointerup to release(), so an empty-air tap in the same
    // lane fires one while a real hold is still being held.
    const state = createPlay(TWO_HOLDS);
    tap(state, 1, 10);
    tap(state, 1, 10.05); // nothing in range — play.ts returns null, no penalty
    release(state, 1, 11.9); // released within the Good window of the end
    expect(state.notes[1]!.status).toBe('hit');
    expect(state.misses).toBe(0);
  });
});

describe('combo and scoring', () => {
  it('combo climbs on hits and resets on a miss', () => {
    const state = createPlay({
      duration: 8,
      notes: [
        { kind: 'tap', lane: 0, time: 1 },
        { kind: 'tap', lane: 1, time: 2 },
        { kind: 'tap', lane: 2, time: 3 },
      ],
    });
    tap(state, 0, 1);
    tap(state, 1, 2);
    expect(state.combo).toBe(2);
    expect(state.maxCombo).toBe(2);
    advance(state, 5);
    expect(state.combo).toBe(0);
    expect(state.maxCombo).toBe(2);
  });

  it('score accumulates Perfects and Goods at their rates', () => {
    const state = createPlay({
      duration: 8,
      notes: [
        { kind: 'tap', lane: 0, time: 1 },
        { kind: 'tap', lane: 1, time: 2 },
      ],
    });
    tap(state, 0, 1);
    tap(state, 1, 2.1);
    expect(state.score).toBe(SCORE_PERFECT + SCORE_GOOD);
  });
});

describe('stars', () => {
  function starsFrom(notes: { hit: boolean; perfect: boolean }[]): number {
    const chart: Chart = {
      duration: 100,
      notes: notes.map((n, i) => ({ kind: 'tap' as const, lane: (i % 4) as 0 | 1 | 2 | 3, time: i * 2 })),
    };
    const state = createPlay(chart);
    notes.forEach((n, i) => {
      if (n.hit) tap(state, (i % 4) as 0 | 1 | 2 | 3, i * 2 + (n.perfect ? 0 : 0.1));
    });
    return computeStars(state);
  }

  it('3 stars for ~95% accuracy', () => {
    expect(starsFrom(Array.from({ length: 20 }, () => ({ hit: true, perfect: true })))).toBe(3);
    expect(starsFrom([...Array.from({ length: 19 }, () => ({ hit: true, perfect: true })), { hit: true, perfect: false }])).toBe(3);
  });

  it('2 stars between 80% and 95%', () => {
    expect(starsFrom([...Array.from({ length: 17 }, () => ({ hit: true, perfect: true })), { hit: true, perfect: false }, { hit: true, perfect: false }, { hit: true, perfect: false }])).toBe(2);
  });

  it('all-goods is a 0-star run (goods count half)', () => {
    expect(starsFrom(Array.from({ length: 20 }, () => ({ hit: true, perfect: false })))).toBe(0);
  });

  it('1 star between 60% and 80%', () => {
    expect(starsFrom([...Array.from({ length: 12 }, () => ({ hit: true, perfect: true })), ...Array.from({ length: 8 }, () => ({ hit: false, perfect: false }))])).toBe(1);
  });

  it('0 stars below 60%', () => {
    expect(starsFrom(Array.from({ length: 20 }, () => ({ hit: false, perfect: false })))).toBe(0);
    expect(starsFrom([...Array.from({ length: 5 }, () => ({ hit: true, perfect: true })), ...Array.from({ length: 15 }, () => ({ hit: false, perfect: false }))])).toBe(0);
  });

  it('an empty chart is a 3-star win', () => {
    expect(computeStars(createPlay({ notes: [], duration: 1 }))).toBe(3);
  });

  it('finish sets stars and marks the run done', () => {
    const state = fresh();
    finish(state);
    expect(state.finished).toBe(true);
    expect(state.stars).toBeGreaterThanOrEqual(0);
    expect(state.stars).toBeLessThanOrEqual(3);
  });
});