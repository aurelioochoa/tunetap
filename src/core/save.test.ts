import { describe, expect, it } from 'vitest';
import {
  applyResult,
  freshProgress,
  loadProgress,
  saveProgress,
  starsFor,
  type Progress,
} from './save';

class FakeStorage {
  #map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.#map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.#map.set(key, value);
  }
}

describe('applyResult', () => {
  it('records the score, best stars and total stars', () => {
    const { progress } = applyResult(freshProgress(), 'sunbeam-waltz', 1200, 2);
    expect(progress.bests['sunbeam-waltz']).toBe(1200);
    expect(progress.starsBySong['sunbeam-waltz']).toBe(2);
    expect(progress.stars).toBe(2);
  });

  it('never lowers a best, and flags new bests', () => {
    let p = freshProgress();
    ({ progress: p } = applyResult(p, 's', 1000, 2));
    const second = applyResult(p, 's', 900, 1);
    expect(second.newBest).toBe(false);
    expect(second.progress.bests['s']).toBe(1000);
    expect(second.progress.starsBySong['s']).toBe(2);
    expect(second.progress.stars).toBe(2);
  });

  it('does not call a scoreless first run a new best', () => {
    // 0 > (undefined ?? -1) was true, so a kid who hit nothing on a song they had
    // never played got "New best!" (seen in a browser 2026-08-14).
    const { progress, newBest } = applyResult(freshProgress(), 'sunbeam-waltz', 0, 0);
    expect(newBest).toBe(false);
    expect(progress.bests['sunbeam-waltz']).toBe(0); // still recorded
  });

  it('flags a real first score as a new best', () => {
    const { newBest } = applyResult(freshProgress(), 'sunbeam-waltz', 300, 1);
    expect(newBest).toBe(true);
  });

  it("an imported song keeps its own stars but does not move the unlock total", () => {
    // Otherwise 15 uploads (tap-only, sparser charts) open tier 4 at 45 stars
    // without a kid ever playing a built-in song.
    let p = freshProgress();
    ({ progress: p } = applyResult(p, 'sunbeam-waltz', 1000, 3)); // built-in
    expect(p.stars).toBe(3);
    ({ progress: p } = applyResult(p, 'uuid-of-import', 900, 3, 'song-only'));
    expect(p.stars, 'unlock total is unchanged by an import').toBe(3);
    expect(p.starsBySong['uuid-of-import'], 'the card still shows its stars').toBe(3);
    expect(p.bests['uuid-of-import'], 'and its best score').toBe(900);
  });

  it('replaying a built-in never inflates the running total', () => {
    let p = freshProgress();
    ({ progress: p } = applyResult(p, 'a', 100, 2));
    ({ progress: p } = applyResult(p, 'a', 100, 2));
    ({ progress: p } = applyResult(p, 'a', 100, 3));
    expect(p.stars).toBe(3);
  });

  it('total stars is the sum of per-song bests, not a running add', () => {
    let p = freshProgress();
    ({ progress: p } = applyResult(p, 'a', 100, 3));
    ({ progress: p } = applyResult(p, 'b', 100, 1));
    expect(p.stars).toBe(4);
    ({ progress: p } = applyResult(p, 'a', 100, 1)); // worse — no change
    expect(p.stars).toBe(4);
  });

  it('starsFor reads per-song stars', () => {
    const { progress } = applyResult(freshProgress(), 'x', 1, 3);
    expect(starsFor(progress, 'x')).toBe(3);
    expect(starsFor(progress, 'y')).toBe(0);
  });
});

describe('load/save round trip', () => {
  it('survives a save → load cycle', () => {
    const storage = new FakeStorage();
    let progress = loadProgress(storage);
    ({ progress } = applyResult(progress, 'a', 42, 1));
    saveProgress(progress, storage);
    const loaded = loadProgress(storage);
    expect(loaded).toEqual(progress);
  });

  it('returns a fresh save when nothing is stored', () => {
    expect(loadProgress(new FakeStorage())).toEqual(freshProgress());
  });

  it('returns a fresh save on garbage', () => {
    const storage = new FakeStorage();
    storage.setItem('tunetap.progress', 'not json {');
    expect(loadProgress(storage)).toEqual(freshProgress());
  });

  it('migrates a future version to a fresh save rather than crashing', () => {
    const storage = new FakeStorage();
    storage.setItem('tunetap.progress', JSON.stringify({ version: 99, stars: 5 }));
    expect(loadProgress(storage)).toEqual(freshProgress());
  });

  it('rejects non-object saves', () => {
    const storage = new FakeStorage();
    storage.setItem('tunetap.progress', JSON.stringify([1, 2]));
    expect(loadProgress(storage)).toEqual(freshProgress());
  });

  it('accepts an old v1 save with missing fields', () => {
    const storage = new FakeStorage();
    storage.setItem('tunetap.progress', JSON.stringify({ version: 1 }));
    const p: Progress = loadProgress(storage);
    expect(p.stars).toBe(0);
    expect(p.bests).toEqual({});
    expect(p.starsBySong).toEqual({});
  });
});

describe('settings', () => {
  it('round-trips muted, reducedMotion and dark', async () => {
    const { loadSettings, saveSettings } = await import('./save');
    const storage = new FakeStorage();
    expect(loadSettings(storage)).toEqual({ muted: false, reducedMotion: false, dark: false });
    saveSettings({ muted: true, reducedMotion: true, dark: true }, storage);
    expect(loadSettings(storage)).toEqual({ muted: true, reducedMotion: true, dark: true });
  });

  it('falls back on garbage', async () => {
    const { loadSettings } = await import('./save');
    const storage = new FakeStorage();
    storage.setItem('tunetap.settings', '{}');
    expect(loadSettings(storage)).toEqual({ muted: false, reducedMotion: false, dark: false });
  });

  it('keeps the stored dark choice over the system one', async () => {
    const { loadSettings } = await import('./save');
    const storage = new FakeStorage();
    storage.setItem('tunetap.settings', JSON.stringify({ muted: false, reducedMotion: false, dark: true }));
    expect(loadSettings(storage).dark).toBe(true);
    storage.setItem('tunetap.settings', JSON.stringify({ muted: false, reducedMotion: false }));
    expect(loadSettings(storage).dark).toBe(false);
  });
});