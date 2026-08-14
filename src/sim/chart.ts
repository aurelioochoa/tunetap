// Derives the playable chart from a composition (design doc §9: the chart IS the
// song's own event list, so sync is perfect by construction). Melody events become
// tap or hold notes.
//
// **Lane comes from PITCH.** The first version used `degree % 4`, which wrapped:
// scale degree 4 landed in lane 0, right next to degree 0, so a melody climbing a
// scale jumped back across the screen and the falling pattern had no relationship
// to the tune. Mapping the song's pitch range across the four lanes instead means
// the notes on screen trace the melody's actual shape — a rising line moves right,
// a leap looks like a leap. A kid tapping Ode to Joy is following its real contour
// with their hands, which is the whole reason a rhythm game and a melody belong
// together.

import type { Composition, MelodyEvent } from './compose';
import type { Chart, HoldNote, Lane, Note } from './types';

/** A melody note becomes a hold when it sustains at least this many beats. */
const HOLD_MIN_BEATS = 1.5;
/** Holds cap at two beats so a kid's thumb never locks in for long. */
export const HOLD_MAX_BEATS = 2;
/** Two notes closer than this are one gesture a hand cannot make; the later one goes. */
const MIN_GAP_SECONDS = 0.1;

/**
 * Split the song's pitch range into four bands of roughly equal population, so every
 * lane gets used. Equal *pitch* bands would leave the outer lanes almost empty for a
 * melody that mostly sits in the middle of its range — which is most melodies.
 *
 * The repair pass matters more than it looks. Quantiles alone collapse whenever one
 * pitch dominates: Ode to Joy is mostly E4, so the 50th and 75th percentiles were the
 * same note, band 2 was empty, and a third of the screen was never used. Nudging each
 * duplicated edge up to the next distinct pitch spreads them again, and if a melody
 * genuinely has fewer than four pitches the bands simply run out — which is correct,
 * because you cannot show four heights with three notes.
 */
function laneBands(midis: number[]): number[] {
  const sorted = [...midis].sort((a, b) => a - b);
  if (sorted.length === 0) return [0, 0, 0];
  const distinct = [...new Set(sorted)].sort((a, b) => a - b);
  const at = (q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const edges = [at(0.25), at(0.5), at(0.75)];

  for (let i = 0; i < edges.length; i++) {
    const floor = i === 0 ? distinct[0]! : edges[i - 1]!;
    if (edges[i]! > floor) continue;
    // This edge landed on (or below) the previous one — move it to the next pitch
    // the melody actually contains, so the band above it is not empty.
    const next = distinct.find((p) => p > floor);
    edges[i] = next ?? floor;
  }
  return edges;
}

function laneFor(midi: number, bands: number[]): Lane {
  if (midi < (bands[0] ?? 0)) return 0;
  if (midi < (bands[1] ?? 0)) return 1;
  if (midi < (bands[2] ?? 0)) return 2;
  return 3;
}

export function chartFromComposition(comp: Composition): Chart {
  const notes: Note[] = [];
  const melody = comp.events.filter((e): e is MelodyEvent => e.kind === 'melody');
  const bands = laneBands(melody.map((e) => e.midi));

  /** Last note placed in each lane, so a hold never swallows its lane's next note. */
  const lastEndInLane: number[] = [-Infinity, -Infinity, -Infinity, -Infinity];
  let lastTime = -Infinity;

  for (let i = 0; i < melody.length; i++) {
    const event = melody[i]!;
    // Two melody notes can share a moment (an octave doubling, a grace note). The
    // chart is what a hand plays, so anything inside the physical gap is dropped
    // rather than stacked into an impossible chord.
    if (event.time - lastTime < MIN_GAP_SECONDS) continue;

    const lane = laneFor(event.midi, bands);
    const next = melody[i + 1];
    const gapBeats = next ? (next.time - event.time) / comp.beat : Number.POSITIVE_INFINITY;
    const durBeats = event.dur / comp.beat;

    if (durBeats >= HOLD_MIN_BEATS && gapBeats >= HOLD_MIN_BEATS) {
      // The hold may never swallow the next melody note: clamp its length to the
      // gap minus a ¼-beat release cushion, and to the two-beat cap.
      const cushionBeats = Math.max(0, gapBeats - 0.25);
      const lengthBeats = Math.min(durBeats, HOLD_MAX_BEATS, cushionBeats);
      const end = event.time + lengthBeats * comp.beat;
      if (end > event.time && event.time > (lastEndInLane[lane] ?? -Infinity)) {
        const hold: HoldNote = { kind: 'hold', lane, time: event.time, end };
        notes.push(hold);
        lastEndInLane[lane] = end;
        lastTime = event.time;
        continue;
      }
    }

    if (event.time <= (lastEndInLane[lane] ?? -Infinity)) continue;
    notes.push({ kind: 'tap', lane, time: event.time });
    lastEndInLane[lane] = event.time;
    lastTime = event.time;
  }

  return { notes, duration: comp.duration };
}
