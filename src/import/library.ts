// The kid's song library (design doc §C): IndexedDB object store `tunetap.songs`,
// v1 — the one deliberate storage exception (localStorage cannot hold multi-MB
// audio), blessed 2026-08-13 and noted in SHIP-CHECKLIST §2. Blobs are stored as
// Blobs (structured-cloned by the browser) and decoded on play; the chart and
// BPM ride along so a song never needs re-analysis.

import type { Chart } from '../sim/types';

export interface LibrarySong {
  id: string;
  /** The file's name without its extension, shown on the shelf. */
  name: string;
  audioBlob: Blob;
  chart: Chart;
  bpm: number;
  durationMs: number;
  createdAt: number;
}

const DB_NAME = 'tunetap';
const STORE = 'songs';
const VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexedDB open failed'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = fn(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexedDB request failed'));
    tx.oncomplete = () => db.close();
  });
}

export async function addSong(song: LibrarySong): Promise<void> {
  await withStore('readwrite', (store) => store.add(song));
}

export async function getSong(id: string): Promise<LibrarySong | undefined> {
  return withStore('readonly', (store) => store.get(id));
}

/** Newest first — the kid's latest import leads the section. */
export async function listSongs(): Promise<LibrarySong[]> {
  const all = await withStore('readonly', (store) => store.getAll());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSong(id: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(id));
}