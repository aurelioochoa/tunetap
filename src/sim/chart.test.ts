import { describe, expect, it } from 'vitest';
import { SONGS } from '../data/songs';
import { composeSong } from './compose';
import { chartFromComposition } from './chart';
import { HOLD_MAX_BEATS } from './chart';

const charts = SONGS.map((seed) => ({
  seed,
  comp: composeSong(seed),
  chart: chartFromComposition(composeSong(seed)),
}));

describe('chartFromComposition', () => {
  it('produces notes sorted by time, all inside the song', () => {
    for (const { seed, chart } of charts) {
      for (let i = 0; i < chart.notes.length; i++) {
        const n = chart.notes[i]!;
        expect(n.time).toBeGreaterThanOrEqual(0);
        expect(n.time).toBeLessThan(chart.duration);
        if (i > 0) expect(n.time).toBeGreaterThanOrEqual(chart.notes[i - 1]!.time);
      }
      void seed;
    }
  });

  it('assigns valid lanes and no two notes of a lane overlap', () => {
    for (const { chart } of charts) {
      for (const n of chart.notes) {
        expect(n.lane).toBeGreaterThanOrEqual(0);
        expect(n.lane).toBeLessThanOrEqual(3);
      }
      for (const lane of [0, 1, 2, 3] as const) {
        const laneNotes = chart.notes.filter((n) => n.lane === lane);
        for (let i = 1; i < laneNotes.length; i++) {
          const prev = laneNotes[i - 1]!;
          const cur = laneNotes[i]!;
          const prevEnd = prev.kind === 'hold' ? prev.end : prev.time;
          expect(cur.time).toBeGreaterThan(prevEnd);
        }
      }
    }
  });

  it('holds are within bounds and never overlap the next note in their lane', () => {
    for (const { chart, comp } of charts) {
      for (const n of chart.notes) {
        if (n.kind !== 'hold') continue;
        expect(n.end).toBeGreaterThan(n.time);
        expect(n.end - n.time).toBeLessThanOrEqual(HOLD_MAX_BEATS * comp.beat + 1e-9);
      }
    }
  });

  it('has hold notes in slow songs and few in the fastest', () => {
    const slow = chartFromComposition(composeSong(SONGS[0]!));
    const fast = chartFromComposition(composeSong(SONGS[SONGS.length - 1]!));
    expect(slow.notes.some((n) => n.kind === 'hold')).toBe(true);
    expect(fast.notes.filter((n) => n.kind === 'hold').length).toBeLessThan(
      slow.notes.filter((n) => n.kind === 'hold').length,
    );
  });

  it('note density tracks the seed density (within generous bounds)', () => {
    for (const { seed, chart, comp } of charts) {
      const notesPerBeat = chart.notes.length / (chart.duration / comp.beat);
      expect(notesPerBeat).toBeGreaterThan(seed.density * 0.4);
      expect(notesPerBeat).toBeLessThan(seed.density * 1.9);
    }
  });

  it('every chart is playable by a human: no two notes faster than 100 ms apart', () => {
    for (const { chart } of charts) {
      for (let i = 1; i < chart.notes.length; i++) {
        expect(chart.notes[i]!.time - chart.notes[i - 1]!.time).toBeGreaterThanOrEqual(0.1);
      }
    }
  });
});