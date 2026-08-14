import { describe, expect, it } from 'vitest';
import { MOOD_PALETTES, SONGS, TIER_STARS } from './songs';
import { composeSong } from '../sim/compose';

describe('song seed table (design doc §B — a bad row fails here, never a session)', () => {
  it('has exactly 20 songs', () => {
    expect(SONGS.length).toBe(20);
  });

  it('has unique ids', () => {
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(SONGS.length);
  });

  it('has unique titles in each language', () => {
    expect(new Set(SONGS.map((s) => s.titleEn)).size).toBe(SONGS.length);
    expect(new Set(SONGS.map((s) => s.titleEs)).size).toBe(SONGS.length);
  });

  it('has ids matching the lowercase-hyphenated convention', () => {
    for (const s of SONGS) {
      expect(s.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('keeps bpm in 80–160 (design doc §B bound)', () => {
    for (const s of SONGS) {
      expect(s.bpm).toBeGreaterThanOrEqual(80);
      expect(s.bpm).toBeLessThanOrEqual(160);
    }
  });

  it('keeps density in 0.3–1.6 (design doc §B bound)', () => {
    for (const s of SONGS) {
      expect(s.density).toBeGreaterThanOrEqual(0.3);
      expect(s.density).toBeLessThanOrEqual(1.6);
    }
  });

  it('uses only known moods with palettes', () => {
    for (const s of SONGS) {
      expect(MOOD_PALETTES[s.mood]).toBeDefined();
    }
  });

  it('covers all four tiers, and tier thresholds are reachable', () => {
    const tiers = new Set(SONGS.map((s) => s.tier));
    expect(tiers).toEqual(new Set([1, 2, 3, 4]));
    expect(TIER_STARS[2]).toBeGreaterThan(0);
    expect(TIER_STARS[3]).toBeGreaterThan(TIER_STARS[2]);
    expect(TIER_STARS[4]).toBeGreaterThan(TIER_STARS[3]);
    // The seed table alone must be able to open its own top tier: 20 × 3 = 60 stars,
    // without counting the classical shelf in data/pieces.ts, which adds 72 more.
    expect(TIER_STARS[4]).toBeLessThanOrEqual(60);
    expect(TIER_STARS[2]).toBeLessThanOrEqual(15);
    expect(TIER_STARS[3]).toBeLessThanOrEqual(30);
  });

  it('has 5 songs in the open tier', () => {
    expect(SONGS.filter((s) => s.tier === 1).length).toBe(5);
  });

  it('every seed composes to a non-empty, valid song', () => {
    for (const s of SONGS) {
      const comp = composeSong(s);
      expect(comp.events.length).toBeGreaterThan(0);
      expect(comp.duration).toBeGreaterThan(0);
    }
  });

  it('tempo and density spread across the shelf (not all identical)', () => {
    const bpms = new Set(SONGS.map((s) => s.bpm));
    const densities = new Set(SONGS.map((s) => s.density));
    expect(bpms.size).toBeGreaterThanOrEqual(15);
    expect(densities.size).toBeGreaterThanOrEqual(15);
  });
});