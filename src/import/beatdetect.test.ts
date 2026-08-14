import { describe, expect, it } from 'vitest';
import { chartFromBeats, detectBeats } from './beatdetect';

const SR = 22050;

/** A track with short percussive bursts at the given times (seconds). */
function clickTrack(times: number[], duration: number): Float32Array {
  const samples = new Float32Array(Math.floor(SR * duration));
  for (const t of times) {
    const start = Math.floor(t * SR);
    for (let i = 0; i < SR * 0.06; i++) {
      const env = Math.exp(-i / (SR * 0.008));
      const v = Math.sin((2 * Math.PI * 120 * i) / SR) * env;
      const idx = start + i;
      if (idx < samples.length) samples[idx]! += v * 0.8;
    }
  }
  return samples;
}

describe('detectBeats', () => {
  it('finds the BPM and beat grid of a 120 BPM click track', () => {
    const beat = 0.5;
    const times: number[] = [];
    for (let k = 0; k < 24; k++) times.push(k * beat + 0.1);
    const result = detectBeats(clickTrack(times, 13), SR);
    expect(result.bpm).toBeGreaterThan(105);
    expect(result.bpm).toBeLessThan(135);
    expect(result.beats.length).toBeGreaterThanOrEqual(20);
    for (const t of result.beats) {
      const k = Math.round(t / beat);
      expect(Math.abs(t - k * beat)).toBeLessThan(0.06);
    }
  });

  it('snaps near-grid onsets to the beat', () => {
    const beat = 0.5;
    const times: number[] = [];
    for (let k = 0; k < 16; k++) times.push(k * beat + 0.1 + (k % 3 === 0 ? 0.03 : 0));
    const result = detectBeats(clickTrack(times, 9), SR);
    // The grid is a least-squares fit to all onsets, so jittered beats absorb a
    // few tens of ms — well inside the Good window (±160 ms).
    for (const t of result.beats) {
      const k = Math.round(t / beat);
      expect(Math.abs(t - k * beat)).toBeLessThan(0.1);
    }
  });

  it('returns silence as no beats and no BPM', () => {
    const result = detectBeats(new Float32Array(SR * 6), SR);
    expect(result.bpm).toBe(0);
    expect(result.beats).toEqual([]);
  });

  it('returns the onsets when there is no steady pulse', () => {
    // Irregular, well-separated hits: no periodic grid, but they must be found.
    const times = [0.2, 1.4, 3.1, 4.9, 7.0, 9.3, 11.5, 14.0];
    const result = detectBeats(clickTrack(times, 15), SR);
    expect(result.beats.length).toBeGreaterThanOrEqual(6);
    for (const t of times) {
      expect(result.beats.some((b) => Math.abs(b - t) < 0.08)).toBe(true);
    }
  });

  it('merges onsets closer than the minimum gap', () => {
    const times = [1.0, 1.05, 1.1, 1.15];
    const result = detectBeats(clickTrack(times, 4), SR);
    let last = -Infinity;
    for (const t of result.beats) {
      expect(t - last).toBeGreaterThanOrEqual(0.11);
      last = t;
    }
  });
});

describe('chartFromBeats', () => {
  it('builds tap-only notes on a diagonal lane walk', () => {
    const chart = chartFromBeats([0.5, 1.0, 1.5, 2.0, 2.5], 3);
    expect(chart.notes.map((n) => n.kind)).toEqual(['tap', 'tap', 'tap', 'tap', 'tap']);
    expect(chart.notes.map((n) => n.lane)).toEqual([0, 1, 2, 3, 0]);
    expect(chart.notes.map((n) => n.time)).toEqual([0.5, 1.0, 1.5, 2.0, 2.5]);
  });

  it('adds only a short tail past the last note', () => {
    const chart = chartFromBeats([1.0], 0.5);
    expect(chart.duration).toBe(1.25);
  });

  it('handles an empty beat list', () => {
    const chart = chartFromBeats([], 4);
    expect(chart.notes).toEqual([]);
    expect(chart.duration).toBe(4);
  });
});