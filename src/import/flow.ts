// The import flow (design doc §3, §8): pick a file → decode → find its beats →
// preview before anything is committed → "Play it!" saves to the library. Every
// failure lands on the preview screen with friendly copy — never mid-song (§15.4).
// The analysis (`analyzeFile`) saves nothing; the controller holds the result and
// commits it to the library only when the kid hits Play.
//
// `decode` is injectable so the flow is unit-testable in Node (no AudioContext);
// the game wires the real `decodeAudioData`. `detectBeats` is pure, so the whole
// analysis is deterministic given the same samples.

import { detectBeats, chartFromBeats } from './beatdetect';
import type { LibrarySong } from './library';

/** The upload ceiling — a local-only library, but it is still a limit (2026-08-13). */
export const MAX_IMPORT_BYTES = 15 * 1024 * 1024;
/** Tracks shorter than this can't have four beats worth of rhythm. */
export const MIN_DURATION_MS = 5000;

export type ImportErrorKind = 'too-big' | 'decode' | 'too-short' | 'no-beats';

export type ImportResult =
  | { kind: 'ok'; song: LibrarySong }
  | { kind: 'error'; error: ImportErrorKind };

/** The structural subset of AudioBuffer the flow needs. */
export interface DecodedAudio {
  duration: number;
  sampleRate: number;
  numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
}

export type DecodeFn = (data: ArrayBuffer) => Promise<DecodedAudio>;

export async function analyzeFile(
  file: File,
  decode: DecodeFn,
  now: () => number = () => Date.now(),
): Promise<ImportResult> {
  if (file.size > MAX_IMPORT_BYTES) return { kind: 'error', error: 'too-big' };

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return { kind: 'error', error: 'decode' };
  }

  let decoded: DecodedAudio;
  try {
    decoded = await decode(buffer);
  } catch {
    return { kind: 'error', error: 'decode' };
  }

  if (decoded.duration * 1000 < MIN_DURATION_MS) return { kind: 'error', error: 'too-short' };

  // Downmix to mono: beat detection works on one channel.
  const mono = new Float32Array(Math.floor(decoded.duration * decoded.sampleRate));
  for (let c = 0; c < Math.min(decoded.numberOfChannels, 8); c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < channel.length && i < mono.length; i++) mono[i]! += channel[i]!;
  }
  for (let i = 0; i < mono.length; i++) mono[i]! /= Math.min(decoded.numberOfChannels, 8);

  const detection = detectBeats(mono, decoded.sampleRate);
  if (detection.beats.length < 4) return { kind: 'error', error: 'no-beats' };

  const chart = chartFromBeats(detection.beats, decoded.duration);
  const song: LibrarySong = {
    id: crypto.randomUUID(),
    name: file.name.replace(/\.[^.]+$/, '') || 'My song',
    audioBlob: file,
    chart,
    bpm: Math.round(detection.bpm),
    durationMs: Math.round(decoded.duration * 1000),
    createdAt: now(),
  };
  return { kind: 'ok', song };
}