// The composition engine (design doc §9, §B). A SongSeed composes a full song —
// melody, bass and drums — as a list of events with exact times. Deterministic:
// the same seed always produces the same events, so tests assert exact outcomes
// and the chart (chart.ts) is derived from this same list.

import { mulberry32, type Rng } from '../core/rng';
import type { Instrument } from '../core/instruments';
import { MOOD_PALETTES, type SongSeed, type MoodPalette } from '../data/songs';

export interface MelodyEvent {
  kind: 'melody';
  time: number;
  dur: number;
  midi: number;
  /** Scale-degree index 0–4 — kept for the older seeded songs' phrasing logic. */
  degree: number;
}

export interface BassEvent {
  kind: 'bass';
  time: number;
  dur: number;
  midi: number;
}

/**
 * A note that sounds but is NOT played: inner harmony, arpeggios, counter-melody.
 * The chart is built from `melody` events alone, so everything here thickens the
 * music without adding a note a kid has to hit — which is how a song gets to sound
 * arranged rather than sparse while staying a 6-year-old's difficulty.
 */
export interface HarmonyEvent {
  kind: 'harmony';
  time: number;
  dur: number;
  midi: number;
  /** Softer than the melody by default; the arranger sets it per part. */
  gain?: number;
  instrument?: Instrument;
  pan?: number;
}

export interface DrumEvent {
  kind: 'drum';
  time: number;
  drum: 'kick' | 'hat' | 'clap';
}

export type SongEvent = MelodyEvent | BassEvent | HarmonyEvent | DrumEvent;

export interface Composition {
  bpm: number;
  /** Seconds per beat. */
  beat: number;
  /** Total length in seconds. */
  duration: number;
  events: SongEvent[];
  palette: MoodPalette;
  /** Which voices play this piece — era-appropriate for the classical repertoire. */
  voicing: Voicing;
}

/** The instruments a composition is played on (see core/instruments.ts). */
export interface Voicing {
  melody: Instrument;
  harmony: Instrument;
  bass: Instrument;
  /** Baroque/Classical pieces take no drum kit; the originals do. */
  drums: boolean;
  /** Delay send, 0..1 — a nocturne wants air, a chiptune does not. */
  space: number;
}

export const DEFAULT_VOICING: Voicing = {
  melody: 'musicBox',
  harmony: 'pluck',
  bass: 'bass',
  drums: true,
  space: 0.16,
};

/** Target song length in seconds (design doc §5: one song ≈ 70–90 s). */
const TARGET_SECONDS = 85;
/** 8th-note slots per beat. */
const SLOTS_PER_BEAT = 2;
/** Slots per 4-bar phrase. */
const SLOTS_PER_PHRASE = 4 * 4 * SLOTS_PER_BEAT;

/**
 * Full diatonic scales, as scale-degree index → semitone offset.
 *
 * These replaced the two pentatonics the first version used. Pentatonic guarantees
 * consonance against ANY chord, which is why it is the safe choice when there are
 * no chords — but it also caps how much music you can write, and it is why the
 * originals all sounded like the same tune. With a real chord progression under it
 * (below), a diatonic melody is just as consonant and has somewhere to go: the 4th
 * and 7th are what make a phrase sound like it is leaning toward home.
 */
const SCALES: Record<'major' | 'minor', number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  // Natural minor. The raised 7th of harmonic minor is deliberately absent: its
  // augmented second is the "spooky" interval, and this is a game for six-year-olds.
  minor: [0, 2, 3, 5, 7, 8, 10],
};

/**
 * Chord progressions as scale degrees, one chord per bar of a 4-bar phrase.
 * These are the handful of progressions most western songs a kid has ever heard are
 * built from — I–V–vi–IV alone accounts for a startling share of pop music.
 */
const PROGRESSIONS: Record<'major' | 'minor', readonly (readonly number[])[]> = {
  major: [
    [0, 4, 5, 3], // I–V–vi–IV
    [0, 5, 3, 4], // I–vi–IV–V
    [0, 3, 4, 0], // I–IV–V–I
    [0, 3, 0, 4], // I–IV–I–V
  ],
  minor: [
    [0, 5, 2, 6], // i–VI–III–VII
    [0, 3, 4, 0], // i–iv–v–i
    [0, 6, 5, 4], // i–VII–VI–V
  ],
};

/** Bars per phrase — the unit the form repeats in. */
const PHRASE_BARS = 4;

/**
 * The form: which phrase-motif plays when. `A A B A` is the oldest song shape there
 * is, and it is the single biggest reason the new songs sound composed rather than
 * generated — the first version had no repetition at all, so nothing was ever
 * recognisable and every bar was a surprise.
 */
const FORM = [0, 0, 1, 0, 0, 2, 1, 0] as const;

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)] ?? items[0]!;
}

/** Semitone offset of a scale degree, wrapping into higher octaves as it climbs. */
function degreeToSemitone(scale: number[], degree: number): number {
  const size = scale.length;
  const octave = Math.floor(degree / size);
  const index = ((degree % size) + size) % size;
  return octave * 12 + (scale[index] ?? 0);
}

/** The triad built on a scale degree: root, third, fifth — all diatonic. */
function triad(scale: number[], degree: number): number[] {
  return [degree, degree + 2, degree + 4].map((d) => degreeToSemitone(scale, d));
}

/** One phrase's worth of melody, in slots relative to the phrase start. */
interface Motif {
  /** slot → true when a note begins there. */
  noteAt: boolean[];
  /** slot → scale degree, absolute (0 = tonic; may exceed the scale length). */
  degreeAt: number[];
}

export function composeSong(seed: SongSeed): Composition {
  const rng = mulberry32(seed.seed);
  const beat = 60 / seed.bpm;
  const barsWanted = Math.round(TARGET_SECONDS / (4 * beat));
  // Round to whole phrases so the form never stops mid-sentence.
  const phrases = Math.min(14, Math.max(6, Math.round(barsWanted / PHRASE_BARS)));
  const bars = phrases * PHRASE_BARS;
  const duration = bars * 4 * beat;
  const scale = SCALES[seed.mode];
  const progression = pick(rng, PROGRESSIONS[seed.mode]);
  const events: SongEvent[] = [];
  const slotsPerPhrase = PHRASE_BARS * 4 * SLOTS_PER_BEAT;

  // ---- Step 1: write three motifs, then play them in the FORM order -----------
  // Writing a few good bars and repeating them is what composing is; generating
  // every bar independently is what the first version did, and it is why no phrase
  // was ever memorable.
  const motifs: Motif[] = [];
  for (let m = 0; m < 3; m++) {
    const noteAt: boolean[] = new Array(slotsPerPhrase).fill(false);
    const degreeAt: number[] = new Array(slotsPerPhrase).fill(0);
    const pNote = Math.min(0.92, seed.density * 0.72);
    let degree = m === 0 ? 0 : Math.floor(rng() * 5);

    for (let slot = 0; slot < slotsPerPhrase; slot++) {
      const bar = Math.floor(slot / (4 * SLOTS_PER_BEAT));
      const onBeat = slot % SLOTS_PER_BEAT === 0;
      const strong = slot % (SLOTS_PER_BEAT * 2) === 0;

      let on = rng() < pNote;
      // Let the phrase breathe at its end, and bias sparse songs onto the beat.
      // The motif is reused across the whole song by the form below, so an edge
      // note written once is heard many times — the rest has to be decisive here.
      if (slot >= slotsPerPhrase - 2) on = on && rng() < 0.12;
      if (!onBeat && seed.density < 0.7) on = on && rng() < 0.5;
      if (!on) continue;

      const chordRoot = progression[bar % progression.length] ?? 0;
      const chordTones = [chordRoot, chordRoot + 2, chordRoot + 4];

      if (strong) {
        // Land on a chord tone on strong beats — this single rule is most of what
        // makes a melody sound like it belongs over its harmony rather than beside it.
        const target = pick(rng, chordTones);
        // Choose the octave of that chord tone nearest the current note, so the
        // line keeps its shape instead of leaping about.
        let best = target;
        for (const candidate of [target - 7, target, target + 7]) {
          if (Math.abs(candidate - degree) < Math.abs(best - degree)) best = candidate;
        }
        degree = best;
      } else {
        // Weak beats step by one or two — passing notes between the chord tones.
        degree += pick(rng, [-2, -1, -1, 1, 1, 2] as const);
      }
      degree = Math.max(-2, Math.min(9, degree));
      noteAt[slot] = true;
      degreeAt[slot] = degree;
    }
    motifs.push({ noteAt, degreeAt });
  }

  // ---- Step 2: lay the form out over the song --------------------------------
  for (let phrase = 0; phrase < phrases; phrase++) {
    const motif = motifs[FORM[phrase % FORM.length] ?? 0] ?? motifs[0]!;
    const phraseStartSlot = phrase * slotsPerPhrase;
    // The last phrase lifts an octave — a simple, very audible "we're finishing".
    const lift = phrase === phrases - 1 ? 7 : 0;

    for (let slot = 0; slot < slotsPerPhrase; slot++) {
      if (!motif.noteAt[slot]) continue;
      const absSlot = phraseStartSlot + slot;
      const time = (absSlot / SLOTS_PER_BEAT) * beat;
      if (time >= duration) break;
      const degree = (motif.degreeAt[slot] ?? 0) + lift;
      const midi = seed.root + 12 + degreeToSemitone(scale, degree);

      // Duration runs to the next melody note in this phrase, so held notes ring
      // instead of every note being a staccato blip.
      let nextSlot = slot + 1;
      while (nextSlot < slotsPerPhrase && !motif.noteAt[nextSlot]) nextSlot++;
      const gapSlots = nextSlot - slot;
      let dur = (gapSlots / SLOTS_PER_BEAT) * beat;
      dur = Math.min(dur, 2 * beat, duration - time);

      events.push({ kind: 'melody', time, dur, midi, degree });
    }
  }

  // ---- Step 3: harmony — a broken chord under the tune ------------------------
  // Arpeggiating rather than holding a block chord is the Alberti bass idea, which
  // is exactly what Mozart's left hand is doing half the time. It fills the bar
  // with movement without competing with the melody for attention.
  for (let bar = 0; bar < bars; bar++) {
    const chordRoot = progression[bar % progression.length] ?? 0;
    const tones = triad(scale, chordRoot);
    const pattern = [0, 2, 1, 2];
    for (let step = 0; step < 4; step++) {
      const time = bar * 4 * beat + step * beat;
      if (time >= duration) break;
      const tone = tones[pattern[step] ?? 0] ?? 0;
      events.push({
        kind: 'harmony',
        time,
        dur: beat * 0.9,
        midi: seed.root + tone,
        gain: 0.42,
        pan: -0.25,
      });
    }
    // A sustained pad an octave up on the downbeat glues the bar together.
    events.push({
      kind: 'harmony',
      time: bar * 4 * beat,
      dur: 3.6 * beat,
      midi: seed.root + 12 + (tones[1] ?? 0),
      gain: 0.16,
      pan: 0.3,
    });
  }

  // ---- Step 4: bass — the chord root, with a walk into the next chord ---------
  for (let bar = 0; bar < bars; bar++) {
    const barTime = bar * 4 * beat;
    const chordRoot = progression[bar % progression.length] ?? 0;
    const nextRoot = progression[(bar + 1) % progression.length] ?? 0;
    const root = seed.root - 12 + degreeToSemitone(scale, chordRoot);
    events.push({ kind: 'bass', time: barTime, dur: 1.8 * beat, midi: root });
    events.push({ kind: 'bass', time: barTime + 2 * beat, dur: 1.4 * beat, midi: root });
    // Approach note on the last eighth: step from this chord toward the next one.
    if (rng() < 0.55) {
      const target = seed.root - 12 + degreeToSemitone(scale, nextRoot);
      const approach = root + Math.sign(target - root || 1) * 2;
      events.push({ kind: 'bass', time: barTime + 3.5 * beat, dur: 0.45 * beat, midi: approach });
    }
  }

  // ---- Step 5: drums ---------------------------------------------------------
  for (let beatIdx = 0; beatIdx < bars * 4; beatIdx++) {
    const time = beatIdx * beat;
    const inBar = beatIdx % 4;
    if (inBar === 0 || inBar === 2 || rng() < 0.25) events.push({ kind: 'drum', time, drum: 'kick' });
    if (rng() < 0.72) events.push({ kind: 'drum', time: time + beat / 2, drum: 'hat' });
    if (inBar === 1 || inBar === 3) events.push({ kind: 'drum', time, drum: 'clap' });
  }

  events.sort((a, b) => a.time - b.time);

  return {
    bpm: seed.bpm,
    beat,
    duration,
    events,
    palette: MOOD_PALETTES[seed.mood],
    voicing: DEFAULT_VOICING,
  };
}