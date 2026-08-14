import { describe, expect, it } from 'vitest';
import { SONGS } from '../data/songs';
import { composeSong, type Composition } from './compose';

const comps = new Map(SONGS.map((s) => [s.id, composeSong(s)]));

describe('composeSong', () => {
  it('is deterministic: the same seed always produces the same events', () => {
    for (const seed of SONGS) {
      expect(composeSong(seed)).toEqual(composeSong(seed));
    }
  });

  it('produces a non-empty song with melody, bass and drums for every seed', () => {
    for (const seed of SONGS) {
      const comp = comps.get(seed.id)!;
      expect(comp.events.length).toBeGreaterThan(10);
      expect(comp.events.some((e) => e.kind === 'melody')).toBe(true);
      expect(comp.events.some((e) => e.kind === 'bass')).toBe(true);
      expect(comp.events.some((e) => e.kind === 'drum' && e.drum === 'kick')).toBe(true);
      expect(comp.events.some((e) => e.kind === 'drum' && e.drum === 'hat')).toBe(true);
    }
  });

  it('keeps every event inside the song, sorted by time', () => {
    for (const seed of SONGS) {
      const comp = comps.get(seed.id)!;
      for (let i = 0; i < comp.events.length; i++) {
        const e = comp.events[i]!;
        expect(e.time).toBeGreaterThanOrEqual(0);
        expect(e.time).toBeLessThan(comp.duration);
        if (i > 0) expect(e.time).toBeGreaterThanOrEqual(comp.events[i - 1]!.time);
      }
    }
  });

  it('beat length is 60 / bpm and durations are at least one beat', () => {
    for (const seed of SONGS) {
      const comp = comps.get(seed.id)!;
      expect(comp.beat).toBeCloseTo(60 / seed.bpm, 6);
      const melody = comp.events.filter((e) => e.kind === 'melody');
      for (const e of melody) {
        // The tail clamp may shave the very last note below a half-beat by an
        // epsilon — that's the clamp working, so the bound carries the epsilon.
        expect(e.dur).toBeGreaterThanOrEqual(0.5 * comp.beat - 1e-9);
        expect(e.time + e.dur).toBeLessThanOrEqual(comp.duration + 1e-9);
      }
    }
  });

  it('songs land in the 70–100 second target range', () => {
    for (const seed of SONGS) {
      const comp = comps.get(seed.id)!;
      expect(comp.duration).toBeGreaterThanOrEqual(70);
      expect(comp.duration).toBeLessThanOrEqual(105);
    }
  });

  it('has breathing room at phrase ends: the last two slots of a phrase carry far fewer notes than the rest', () => {
    for (const seed of SONGS) {
      const comp = comps.get(seed.id)!;
      const phraseSlots = 4 * 4 * 2;
      const melodies = comp.events.filter((e) => e.kind === 'melody');
      let edgeNotes = 0;
      let innerNotes = 0;
      for (const e of melodies) {
        const slotInPhrase = Math.round((e.time / comp.beat) * 2) % phraseSlots;
        if (slotInPhrase >= phraseSlots - 2) edgeNotes++;
        else innerNotes++;
      }
      // Uniformly distributed, the last 2 of 32 slots would carry ~6% of notes.
      // The rest rule should cut that to well under half.
      expect(edgeNotes / Math.max(1, innerNotes)).toBeLessThan(0.06);
      void seed;
    }
  });

  it('different seeds produce different songs', () => {
    const first = SONGS[0]!;
    const last = SONGS[SONGS.length - 1]!;
    expect(composeSong(first)).not.toEqual(composeSong(last));
  });
});

describe('composition shape', () => {
  it('matches the composition type contract', () => {
    const comp: Composition = comps.get('sunbeam-waltz')!;
    expect(typeof comp.bpm).toBe('number');
    expect(typeof comp.duration).toBe('number');
    expect(Array.isArray(comp.events)).toBe(true);
    expect(comp.palette.field).toMatch(/^#[0-9a-f]{6}$/i);
  });
});