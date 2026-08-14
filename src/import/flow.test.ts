import { describe, expect, it } from 'vitest';
import { analyzeFile, MIN_DURATION_MS, MAX_IMPORT_BYTES, type DecodedAudio } from './flow';

const SR = 22050;

function clickDecoded(duration = 8): DecodedAudio {
  const samples = new Float32Array(Math.floor(SR * duration));
  for (let k = 0; k * 0.5 < duration; k++) {
    const start = Math.floor((k * 0.5 + 0.1) * SR);
    for (let i = 0; i < SR * 0.06; i++) {
      const env = Math.exp(-i / (SR * 0.008));
      const idx = start + i;
      if (idx < samples.length) samples[idx]! += Math.sin((2 * Math.PI * 120 * i) / SR) * env * 0.8;
    }
  }
  return { duration, sampleRate: SR, numberOfChannels: 1, getChannelData: () => samples };
}

function file(name = 'my-song.mp3', size = 1000): File {
  return new File([new Uint8Array(size)], name, { type: 'audio/mpeg' });
}

describe('analyzeFile', () => {
  it('analyses a rhythmic file into a library song (taps only)', async () => {
    const result = await analyzeFile(file(), async () => clickDecoded());
    if (result.kind !== 'ok') throw new Error(`expected ok, got ${result.error}`);
    expect(result.song.name).toBe('my-song');
    expect(result.song.durationMs).toBe(8000);
    expect(result.song.bpm).toBeGreaterThan(0);
    expect(result.song.chart.notes.length).toBeGreaterThanOrEqual(10);
    expect(result.song.chart.notes.every((n) => n.kind === 'tap')).toBe(true);
    expect(result.song.audioBlob).toBeInstanceOf(File);
    expect(result.song.chart.duration).toBe(8);
  });

  it('rejects files over the size cap without decoding', async () => {
    let decoded = false;
    const result = await analyzeFile(file('big.wav', MAX_IMPORT_BYTES + 1), async () => {
      decoded = true;
      return clickDecoded();
    });
    expect(result).toEqual({ kind: 'error', error: 'too-big' });
    expect(decoded).toBe(false);
  });

  it('reports decode failures', async () => {
    const result = await analyzeFile(file(), async () => {
      throw new Error('bad file');
    });
    expect(result).toEqual({ kind: 'error', error: 'decode' });
  });

  it('rejects tracks too short to have a rhythm', async () => {
    const result = await analyzeFile(file(), async () => clickDecoded(1));
    expect(result).toEqual({ kind: 'error', error: 'too-short' });
  });

  it('reports no beats on silence', async () => {
    const silent: DecodedAudio = {
      duration: 8,
      sampleRate: SR,
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(SR * 8),
    };
    const result = await analyzeFile(file(), async () => silent);
    expect(result).toEqual({ kind: 'error', error: 'no-beats' });
  });

  it('keeps a name when the file has no extension', async () => {
    const result = await analyzeFile(new File(['x'], 'song'), async () => clickDecoded());
    if (result.kind !== 'ok') throw new Error(`expected ok`);
    expect(result.song.name).toBe('song');
  });
});