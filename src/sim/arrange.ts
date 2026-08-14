// Turns a written-out Piece (data/pieces.ts) into the same Composition shape the
// procedural songs produce, so everything downstream — the chart, the renderer, the
// audio scheduler — treats a Beethoven symphony and a generated chiptune identically.
//
// The one structural difference from composeSong(): the melody here is *given*, not
// invented. So this module's whole job is the accompaniment — take the piece's chord
// list and build a bass line and an inner voice that suit its era.

import { parseMelody, type Piece } from '../data/pieces';
import { MOOD_PALETTES } from '../data/songs';
import type { Composition, SongEvent } from './compose';

/** How many times to play the piece through, so a run lasts a normal song's length. */
const TARGET_SECONDS = 80;

/** Triad intervals above the root, in semitones. */
const TRIAD = { major: [0, 4, 7], minor: [0, 3, 7] } as const;

/**
 * Accompaniment figure per era. This is the single most era-defining choice in the
 * arrangement, far more than the instrument: a Baroque piece walks steadily in
 * eighths, a Classical one rocks an Alberti bass, a Romantic one spreads a wide
 * slow chord under a singing line.
 */
type Figure = 'walking' | 'alberti' | 'spread';

const FIGURE_BY_ERA: Record<Piece['era'], Figure> = {
  baroque: 'walking',
  classical: 'alberti',
  romantic: 'spread',
};

export function arrangePiece(piece: Piece): Composition {
  const beat = 60 / piece.bpm;
  const parsed = parseMelody(piece.melody);
  const oneThrough = parsed.reduce((sum, n) => sum + n.beats, 0);
  const barsPerPass = Math.max(1, Math.ceil(oneThrough / piece.beatsPerBar));

  // Repeat the piece until it fills a normal song. Real performances repeat too —
  // a minuet is played twice through by convention — so this is not a hack.
  const passes = Math.max(1, Math.round(TARGET_SECONDS / (oneThrough * beat)));
  const duration = oneThrough * beat * passes;
  const events: SongEvent[] = [];
  const triad = TRIAD[piece.mode];
  const figure = FIGURE_BY_ERA[piece.era];

  for (let pass = 0; pass < passes; pass++) {
    const passOffset = pass * oneThrough * beat;

    // ---- melody: exactly as written -----------------------------------------
    let cursor = 0;
    for (const note of parsed) {
      if (note.midi !== null) {
        const time = passOffset + cursor * beat;
        // Slightly detach each note from the next so repeated pitches re-articulate
        // instead of running together into one long tone.
        const dur = Math.min(note.beats * beat * 0.92, duration - time);
        if (time < duration && dur > 0) {
          events.push({ kind: 'melody', time, dur, midi: note.midi, degree: 0 });
        }
      }
      cursor += note.beats;
    }

    // ---- accompaniment: one bar at a time, from the chord list ---------------
    for (let bar = 0; bar < barsPerPass; bar++) {
      const root = piece.chords[bar % piece.chords.length] ?? piece.chords[0] ?? 48;
      const barTime = passOffset + bar * piece.beatsPerBar * beat;
      if (barTime >= duration) break;
      const tones = triad.map((interval) => root + interval);

      // Bass: the root on the downbeat, every bar, every era.
      events.push({
        kind: 'bass',
        time: barTime,
        dur: Math.min(piece.beatsPerBar * beat * 0.9, duration - barTime),
        midi: root - 12,
      });

      if (figure === 'walking') {
        // Steady eighths through the chord — the Baroque continuo, always moving.
        const steps = piece.beatsPerBar * 2;
        for (let step = 0; step < steps; step++) {
          const time = barTime + step * beat * 0.5;
          if (time >= duration) break;
          const tone = tones[step % tones.length]! + (step >= tones.length ? 12 : 0);
          events.push({ kind: 'harmony', time, dur: beat * 0.45, midi: tone, gain: 0.34, pan: -0.3 });
        }
      } else if (figure === 'alberti') {
        // low–high–middle–high, the pattern under half of Mozart's left hands.
        const order = [0, 2, 1, 2];
        const steps = piece.beatsPerBar * 2;
        for (let step = 0; step < steps; step++) {
          const time = barTime + step * beat * 0.5;
          if (time >= duration) break;
          const tone = tones[order[step % order.length]!]!;
          events.push({ kind: 'harmony', time, dur: beat * 0.5, midi: tone, gain: 0.3, pan: -0.28 });
        }
      } else {
        // Spread: a wide rolled chord that rings for the whole bar.
        for (let i = 0; i < tones.length; i++) {
          const time = barTime + i * beat * 0.06;
          if (time >= duration) break;
          events.push({
            kind: 'harmony',
            time,
            dur: Math.min(piece.beatsPerBar * beat * 0.95, duration - time),
            midi: tones[i]!,
            gain: 0.26,
            pan: -0.2 + i * 0.15,
          });
        }
      }
    }

    // ---- drums, for the two pieces that want them ---------------------------
    if (piece.drums) {
      const beats = barsPerPass * piece.beatsPerBar;
      for (let b = 0; b < beats; b++) {
        const time = passOffset + b * beat;
        if (time >= duration) break;
        const inBar = b % piece.beatsPerBar;
        if (inBar === 0) events.push({ kind: 'drum', time, drum: 'kick' });
        else if (inBar === 2) events.push({ kind: 'drum', time, drum: 'clap' });
        events.push({ kind: 'drum', time: time + beat * 0.5, drum: 'hat' });
      }
    }
  }

  events.sort((a, b) => a.time - b.time);

  return {
    bpm: piece.bpm,
    beat,
    duration,
    events,
    palette: MOOD_PALETTES[piece.mood],
    voicing: {
      melody: piece.melodyInstrument,
      harmony: piece.harmonyInstrument,
      bass: piece.bassInstrument,
      drums: piece.drums,
      space: piece.space,
    },
  };
}
