import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addSong, deleteSong, getSong, listSongs, type LibrarySong } from './library';

function song(id: string, createdAt: number): LibrarySong {
  return {
    id,
    name: id,
    audioBlob: new Blob(['fake audio'], { type: 'audio/wav' }),
    chart: { notes: [{ kind: 'tap', lane: 0, time: 0.5 }], duration: 3 },
    bpm: 120,
    durationMs: 3000,
    createdAt,
  };
}

describe('library', () => {
  beforeEach(() => {
    indexedDB.deleteDatabase('tunetap');
  });

  it('round-trips a song through the store', async () => {
    await addSong(song('a', 1));
    const got = await getSong('a');
    expect(got?.name).toBe('a');
    expect(got?.chart.notes).toHaveLength(1);
    expect(got?.audioBlob).toBeInstanceOf(Blob);
  });

  it('lists newest first', async () => {
    await addSong(song('a', 1));
    await addSong(song('b', 3));
    await addSong(song('c', 2));
    expect((await listSongs()).map((s) => s.id)).toEqual(['b', 'c', 'a']);
  });

  it('deletes a song', async () => {
    await addSong(song('a', 1));
    await deleteSong('a');
    expect(await getSong('a')).toBeUndefined();
    expect(await listSongs()).toEqual([]);
  });

  it('returns undefined for a missing song', async () => {
    expect(await getSong('nope')).toBeUndefined();
  });
});