// Beat detection (design doc §12): a pure module — float samples in, beat chart
// out — so it is deterministic and unit-testable under Vitest with a synthesized
// known-BPM fixture. The pipeline is the classic spectral-flux onset detector:
//
//   1. STFT the mono signal (Hann window, 1024 frames / 512 hop).
//   2. flux = the positive part of the frame-to-frame magnitude difference.
//   3. BPM by autocorrelating the flux series over the 80–180 BPM lag range;
//      a weak peak means "no steady pulse" and the chart falls back to the onsets.
//   4. Onset peaks = flux local maxima above an adaptive threshold.
//   5. When a BPM is found, onsets snap to the nearest beat (±¼ beat); the chart
//      is the resulting tap-only note list (upload charts are taps only — §15.1).

import type { Chart, Lane, Note } from '../sim/types';

export interface BeatDetection {
  /** 0 when no steady pulse was found; the chart then follows the onsets alone. */
  bpm: number;
  /** Beat/onset times in seconds from the first sample. Sorted, unique. */
  beats: number[];
}

const FRAME = 1024;
const HOP = 512;
/** BPM search range: lags of the flux autocorrelation. */
const BPM_MIN = 80;
const BPM_MAX = 180;
/** An onset must clear this multiple of the local flux mean. */
const PEAK_THRESHOLD = 1.3;
/** Onsets closer than this (s) to a neighbour are merged. */
const MIN_GAP = 0.12;

export function detectBeats(samples: Float32Array, sampleRate: number): BeatDetection {
  const flux = spectralFlux(samples, sampleRate);
  const bpm0 = estimateBpm(flux, sampleRate);
  const onsets = findOnsets(flux, sampleRate);
  const { bpm, beats } = bpm0 > 0 ? fitGrid(onsets, bpm0) : { bpm: 0, beats: onsets };

  const out: number[] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const t of beats) {
    if (t < 0.05) continue; // the grid can start before the first sample
    if (t - last >= MIN_GAP) {
      out.push(t);
      last = t;
    }
  }
  return { bpm, beats: out };
}

/** Turn beat times into a playable tap-only chart (design doc §15.1). */
export function chartFromBeats(beats: number[], duration: number): Chart {
  const notes: Note[] = beats.map((time, i) => ({
    kind: 'tap',
    // A plain rotation, so the pattern reads as movement down the lanes.
    lane: (i % 4) as Lane,
    time,
  }));
  // The audio is the source of truth for an imported song: the chart may only
  // add a short tail so a beat right at the end still has a moment to register.
  const last = beats.length ? beats[beats.length - 1]! : 0;
  return { notes, duration: Math.max(duration, last + 0.25) };
}

// ---- pipeline ---------------------------------------------------------------

function spectralFlux(samples: Float32Array, sampleRate: number): number[] {
  const frameCount = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1);
  if (frameCount < 4) return [];

  const window = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1));

  const flux: number[] = [];
  let prev: Float32Array | null = null;
  const re = new Float32Array(FRAME);
  const im = new Float32Array(FRAME);
  const spectrum = new Float32Array(FRAME / 2);

  for (let f = 0; f < frameCount; f++) {
    const offset = f * HOP;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < FRAME && offset + i < samples.length; i++) {
      re[i] = samples[offset + i]! * window[i]!;
    }
    fft(re, im);
    for (let k = 0; k < FRAME / 2; k++) {
      spectrum[k] = Math.sqrt(re[k]! * re[k]! + im[k]! * im[k]!);
    }
    if (prev) {
      let f2 = 0;
      for (let k = 0; k < spectrum.length; k++) {
        const d = spectrum[k]! - prev[k]!;
        if (d > 0) f2 += d;
      }
      flux.push(f2);
    }
    prev = spectrum.slice();
  }
  return flux;
}

/** In-place radix-2 FFT (FRAME is a power of two). */
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]!; re[i] = re[j]!; re[j] = tr;
      const ti = im[i]!; im[i] = im[j]!; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const wRe = Math.cos((-2 * Math.PI) / len);
    const wIm = Math.sin((-2 * Math.PI) / len);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < len / 2; k++) {
        const uRe = re[i + k]!;
        const uIm = im[i + k]!;
        const vRe = re[i + k + len / 2]! * curRe - im[i + k + len / 2]! * curIm;
        const vIm = re[i + k + len / 2]! * curIm + im[i + k + len / 2]! * curRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + len / 2] = uRe - vRe;
        im[i + k + len / 2] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

function estimateBpm(flux: number[], sampleRate: number): number {
  if (flux.length < 32) return 0;
  const n = flux.length;
  const lagMin = Math.ceil((60 * sampleRate) / (HOP * BPM_MAX));
  const lagMax = Math.floor((60 * sampleRate) / (HOP * BPM_MIN));

  const mean = flux.reduce((a, b) => a + b, 0) / n;
  const values = new Float64Array(n);
  let best = 0;
  let bestLag = 0;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < n; i++) sum += (flux[i]! - mean) * (flux[i + lag]! - mean);
    values[lag] = sum;
    if (sum > best) {
      best = sum;
      bestLag = lag;
    }
  }
  if (bestLag === 0) return 0;
  // The lag is frame-quantised; a parabola through the neighbours recovers the
  // fractional lag, so a 120 BPM track reads as 120, not 117.45.
  const a = values[bestLag - 1] ?? 0;
  const b = values[bestLag] ?? 0;
  const c = values[bestLag + 1] ?? 0;
  const denom = a - 2 * b + c;
  const delta = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
  const bpm = (60 * sampleRate) / (HOP * (bestLag + Math.min(Math.max(delta, -0.5), 0.5)));
  // A barely-there peak (a flat, pulseless flux series) means no steady beat.
  const energy = flux.reduce((a, b) => a + b * b, 0);
  if (energy === 0 || best / (energy + 1e-9) < 0.05) return 0;
  return bpm;
}

function findOnsets(flux: number[], sampleRate: number): number[] {
  const onsets: number[] = [];
  const n = flux.length;
  const radius = 3;
  const windowSize = Math.max(8, Math.floor(sampleRate / (HOP * 8)));
  for (let i = 1; i < n - 1; i++) {
    const from = Math.max(0, i - windowSize);
    const to = Math.min(n, i + windowSize);
    let localMean = 0;
    for (let j = from; j < to; j++) localMean += flux[j]!;
    localMean /= to - from;
    if (flux[i]! < localMean * PEAK_THRESHOLD + 1e-6) continue;
    let peak = true;
    for (let j = Math.max(0, i - radius); j <= Math.min(n - 1, i + radius); j++) {
      if (j !== i && flux[j]! > flux[i]!) {
        peak = false;
        break;
      }
    }
    if (peak) onsets.push((i * HOP) / sampleRate);
  }
  return onsets;
}

/**
 * Fit the beat grid to the onsets themselves: iteratively assign each onset a
 * beat index, then solve the least-squares line t = k·B + φ for the beat period
 * B and phase φ. This uses every onset to recover the BPM to sub-frame accuracy
 * (the frame-quantised autocorrelation peak alone drifts ~0.6% — 70 ms late by
 * the end of a song, which is inside the hit windows and feels wrong), and the
 * phase no longer inherits the onset detector's leading-edge bias.
 */
function fitGrid(onsets: number[], initialBpm: number): { bpm: number; beats: number[] } {
  const n = onsets.length;
  if (n < 4) return { bpm: initialBpm, beats: onsets };

  let bpm = initialBpm;
  let B = 60 / bpm;
  let phase = gridPhase(onsets, B);
  const ks = new Int32Array(n);

  for (let iter = 0; iter < 10; iter++) {
    for (let i = 0; i < n; i++) ks[i] = Math.round((onsets[i]! - phase) / B);
    let sk = 0;
    let st = 0;
    let skk = 0;
    let skt = 0;
    for (let i = 0; i < n; i++) {
      const k = ks[i]!;
      const t = onsets[i]!;
      sk += k;
      st += t;
      skk += k * k;
      skt += k * t;
    }
    const denom = n * skk - sk * sk;
    if (denom === 0) break;
    B = (n * skt - sk * st) / denom;
    phase = (st - sk * B) / n;
    bpm = 60 / B;
  }

  const beats: number[] = [];
  let lastK = Number.NEGATIVE_INFINITY;
  for (const t of onsets) {
    const k = Math.round((t - phase) / B);
    const snapped = k * B + phase;
    if (Math.abs(snapped - t) <= B / 4) {
      if (k === lastK) continue; // two onsets on one beat → one note
      beats.push(snapped);
      lastK = k;
    }
  }
  return { bpm, beats };
}

/** Circular mean of the onsets' position within the beat — the grid's phase. */
function gridPhase(onsets: number[], beat: number): number {
  let s = 0;
  let c = 0;
  for (const t of onsets) {
    const angle = (t / beat) * 2 * Math.PI;
    s += Math.sin(angle);
    c += Math.cos(angle);
  }
  if (s === 0 && c === 0) return 0;
  const phase = (Math.atan2(s, c) / (2 * Math.PI)) * beat;
  return phase < 0 ? phase + beat : phase;
}