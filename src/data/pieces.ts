// The classical repertoire — real melodies, as note data.
//
// **Copyright.** Every composer here died more than a century ago, so the works are
// firmly in the public domain (Pachelbel 1706, Vivaldi 1741, Bach 1750, Handel 1759,
// Petzold 1733, Haydn 1809, Mozart 1791, Beethoven 1827, Chopin 1849, Tchaikovsky
// 1893, Grieg 1907, Saint-Saëns 1921 — a test asserts the whole roster died before
// 1930). The site's rule is that everything it ships is free and open (see art/README
// and check-licenses.mjs); these melodies are typed in as numbers, not sampled from
// anyone's recording, so nothing is borrowed.
//
// **These are arrangements, not urtext.** Each entry is a single melodic line
// simplified for four lanes: ornaments, inner voices and repeats are dropped, and a
// piece may be transposed to a friendlier key. The contour and rhythm of the tune a
// kid recognises are what is preserved. `arranged: true` says so on the card.
//
// **Notation.** A melody is a space-separated list of `NOTE:BEATS` tokens. `-` is a
// rest. Note names are scientific pitch: `C4` is middle C, `D#5`/`Eb5` both parse.
// Beats are decimal, so `0.5` is an eighth at 4/4. Written this way because a bare
// MIDI array is unreadable and unreviewable, and someone musical has to be able to
// check these.

import type { Instrument } from '../core/instruments';
import type { Mood } from './songs';

export type Era = 'baroque' | 'classical' | 'romantic';

export interface Piece {
  id: string;
  titleEn: string;
  titleEs: string;
  /** Key into COMPOSERS. */
  composer: string;
  era: Era;
  /** Year of composition (or first publication where composition is uncertain). */
  year: number;
  bpm: number;
  /** Beats per bar — most are 4, the waltzes and minuets are 3. */
  beatsPerBar: number;
  mood: Mood;
  tier: 1 | 2 | 3 | 4;
  /** The tune, in the notation described above. */
  melody: string;
  /**
   * One chord per bar, as a MIDI note for the bass root. The arranger builds a triad
   * from it in the piece's own key, so the accompaniment follows the real harmony
   * rather than a generic loop.
   */
  chords: number[];
  /** Major or minor, for building triads over `chords`. */
  mode: 'major' | 'minor';
  melodyInstrument: Instrument;
  harmonyInstrument: Instrument;
  bassInstrument: Instrument;
  /** Delay send 0..1 — a nocturne wants air, a harpsichord piece does not. */
  space: number;
  /** Kit under the tune? Off for everything before the 20th century. */
  drums: boolean;
}

/** Semitones above C for each natural note name. */
const NOTE_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Parse one `C#4` / `Eb5` / `-` token into a MIDI number, or null for a rest. */
export function parseNote(token: string): number | null {
  if (token === '-') return null;
  const match = /^([A-G])([#b]?)(-?\d)$/.exec(token);
  if (!match) throw new Error(`unparseable note "${token}"`);
  const [, letter, accidental, octave] = match;
  const semitone = NOTE_BASE[letter!]! + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
  // MIDI 60 is C4, and MIDI 0 is C-1, hence the +1 on the octave.
  return (Number(octave) + 1) * 12 + semitone;
}

export interface ParsedNote {
  /** null = rest. */
  midi: number | null;
  /** Duration in beats. */
  beats: number;
}

export function parseMelody(melody: string): ParsedNote[] {
  return melody
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const [note, beats] = token.split(':');
      if (!note || !beats) throw new Error(`malformed token "${token}"`);
      const value = Number(beats);
      if (!Number.isFinite(value) || value <= 0) throw new Error(`bad duration in "${token}"`);
      return { midi: parseNote(note), beats: value };
    });
}

/**
 * The pieces. Ordered by era, which is also roughly the order of difficulty — the
 * Baroque entries are steady and even, the Romantic ones rubato-ish and wider.
 */
export const PIECES: Piece[] = [
  // ---- Baroque ---------------------------------------------------------------
  {
    id: 'prelude-in-c',
    titleEn: 'Prelude in C',
    titleEs: 'Preludio en do',
    composer: 'bach',
    era: 'baroque',
    year: 1722,
    bpm: 92,
    beatsPerBar: 4,
    mood: 'sunny',
    tier: 1,
    // BWV 846. The whole prelude is one arpeggio figure moved through the harmony —
    // which makes it, by accident, an almost perfect rhythm-game chart.
    melody:
      'C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 G4:0.5 C5:0.5 E5:0.5 ' +
      'C4:0.5 D4:0.5 A4:0.5 D5:0.5 F5:0.5 A4:0.5 D5:0.5 F5:0.5 ' +
      'B3:0.5 D4:0.5 G4:0.5 D5:0.5 F5:0.5 G4:0.5 D5:0.5 F5:0.5 ' +
      'C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 G4:0.5 C5:0.5 E5:0.5 ' +
      'C4:0.5 E4:0.5 A4:0.5 E5:0.5 A5:0.5 A4:0.5 E5:0.5 A5:0.5 ' +
      'C4:0.5 D4:0.5 F#4:0.5 A4:0.5 D5:0.5 F#4:0.5 A4:0.5 D5:0.5 ' +
      'B3:0.5 D4:0.5 G4:0.5 D5:0.5 G5:0.5 G4:0.5 D5:0.5 G5:0.5 ' +
      'C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 G4:0.5 C5:0.5 E5:0.5',
    chords: [48, 50, 43, 48, 45, 50, 43, 48],
    mode: 'major',
    melodyInstrument: 'harpsichord',
    harmonyInstrument: 'harpsichord',
    bassInstrument: 'bass',
    space: 0.2,
    drums: false,
  },
  {
    id: 'minuet-in-g',
    titleEn: 'Minuet in G',
    titleEs: 'Minueto en sol',
    composer: 'petzold',
    era: 'baroque',
    year: 1725,
    bpm: 116,
    beatsPerBar: 3,
    mood: 'jungle',
    tier: 1,
    // BWV Anh. 114 — catalogued under Bach for two centuries, now credited to
    // Christian Petzold. The composer card says so; it is a genuinely good story
    // about how attribution works.
    melody:
      'D5:1 G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5:1 G4:1 G4:1 ' +
      'E5:1 C5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 G4:1 G4:1 ' +
      'C5:1 D5:0.5 C5:0.5 B4:0.5 A4:0.5 B4:1 C5:0.5 B4:0.5 A4:0.5 G4:0.5 ' +
      'F#4:1 G4:0.5 A4:0.5 B4:0.5 G4:0.5 A4:2 -:1',
    // 24 beats ÷ 3 = 8 bars, so 8 chords: G G C G | C G D D.
    chords: [43, 43, 48, 43, 48, 43, 50, 50],
    mode: 'major',
    melodyInstrument: 'harpsichord',
    harmonyInstrument: 'reed',
    bassInstrument: 'bass',
    space: 0.18,
    drums: false,
  },
  {
    id: 'spring',
    titleEn: 'Spring',
    titleEs: 'La primavera',
    composer: 'vivaldi',
    era: 'baroque',
    year: 1725,
    bpm: 104,
    beatsPerBar: 4,
    mood: 'jungle',
    tier: 2,
    // "La primavera", first movement of The Four Seasons. Transposed from E to C
    // so it sits in the same comfortable range as the rest of the shelf.
    melody:
      'E5:0.5 E5:0.5 E5:1 E5:0.5 E5:0.5 E5:1 ' +
      'E5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:1 -:1 ' +
      'D5:0.5 D5:0.5 D5:1 D5:0.5 D5:0.5 D5:1 ' +
      'D5:0.5 F#5:0.5 E5:0.5 D5:0.5 C#5:1 -:1 ' +
      'B4:0.5 C#5:0.5 D5:0.5 E5:0.5 F#5:1 G5:1 ' +
      'F#5:0.5 E5:0.5 D5:0.5 C#5:0.5 B4:2',
    chords: [52, 52, 50, 50, 45, 47],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'harpsichord',
    bassInstrument: 'bass',
    space: 0.26,
    drums: false,
  },

  {
    id: 'canon-in-d',
    titleEn: 'Canon in D',
    titleEs: 'Canon en re',
    composer: 'pachelbel',
    era: 'baroque',
    year: 1690,
    bpm: 92,
    beatsPerBar: 2,
    mood: 'underwater',
    tier: 1,
    // The famous eight-chord ground, twice: first the plain descending line every
    // string player learns, then the walking variation over the same harmony. Two
    // beats to a bar, because the ground changes chord every half bar of the original.
    melody:
      'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 ' +
      'A5:1 F#5:1 G5:1 E5:1 F#5:1 D5:1 E5:1 C#5:1 ' +
      'D5:1 B4:1 D5:1 A4:1 B4:1 D5:1 C#5:1 E5:1',
    // D A Bm F#m G D G A — the progression the whole piece is built on.
    chords: [50, 45, 47, 42, 43, 50, 43, 45],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'harpsichord',
    bassInstrument: 'bass',
    space: 0.3,
    drums: false,
  },
  {
    id: 'water-music-hornpipe',
    titleEn: 'Water Music',
    titleEs: 'Música acuática',
    composer: 'handel',
    era: 'baroque',
    year: 1717,
    bpm: 108,
    beatsPerBar: 4,
    mood: 'sunny',
    tier: 2,
    // The Hornpipe from the second suite — the one written to be played on a barge on
    // the Thames, where the music had to carry over open water, which is why it is all
    // bright rising fanfares.
    melody:
      'D5:0.5 E5:0.5 F#5:1 A5:1 F#5:1 ' +
      'E5:0.5 F#5:0.5 G5:1 B5:1 G5:1 ' +
      'F#5:0.5 G5:0.5 A5:1 F#5:1 D5:1 ' +
      'E5:1 C#5:1 A4:2 ' +
      'D5:0.5 F#5:0.5 A5:1 D6:1 A5:1 ' +
      'B5:0.5 A5:0.5 G5:1 F#5:1 E5:1 ' +
      'G5:1 F#5:1 E5:1 D5:1 ' +
      'C#5:1 E5:1 D5:2',
    chords: [50, 45, 43, 45, 50, 45, 43, 45],
    mode: 'major',
    melodyInstrument: 'reed',
    harmonyInstrument: 'harpsichord',
    bassInstrument: 'bass',
    space: 0.22,
    drums: false,
  },
  {
    id: 'jesu-joy',
    titleEn: 'Jesu, Joy of Man’s Desiring',
    titleEs: 'Jesús, alegría de los hombres',
    composer: 'bach',
    era: 'baroque',
    year: 1723,
    bpm: 76,
    beatsPerBar: 3,
    mood: 'sunny',
    tier: 2,
    // BWV 147. The tune everyone knows is not the chorale — it is the flowing line the
    // orchestra plays around it, three notes to a beat, which is what this follows.
    melody:
      'G4:1 A4:1 B4:1 D5:1 C5:1 C5:1 ' +
      'E5:1 D5:1 D5:1 G5:1 F#5:1 G5:1 ' +
      'A5:1 G5:1 D5:1 B4:1 G4:1 A4:1 ' +
      'B4:1 C5:1 D5:1 E5:1 D5:1 B4:1 ' +
      'G4:1 B4:1 A4:1 G4:1 F#4:1 G4:1 ' +
      'A4:1 D4:1 F#4:1 G4:3',
    chords: [43, 48, 43, 43, 50, 43, 48, 43, 48, 43, 50, 43],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'harpsichord',
    bassInstrument: 'bass',
    space: 0.3,
    drums: false,
  },
  {
    id: 'winter',
    titleEn: 'Winter',
    titleEs: 'El invierno',
    composer: 'vivaldi',
    era: 'baroque',
    year: 1725,
    bpm: 72,
    beatsPerBar: 4,
    mood: 'space',
    tier: 3,
    // "L'inverno", the slow movement: outside is a storm, inside is a fire, and the
    // violin sings over rain plucked out by everyone else. Transposed to C.
    melody:
      'E5:1 D5:1 C5:1 D5:1 ' +
      'E5:2 D5:1 C5:1 ' +
      'F5:1 E5:1 D5:1 C5:1 ' +
      'B4:2 -:1 D5:1 ' +
      'E5:1 G5:1 E5:1 C5:1 ' +
      'A5:2 G5:1 E5:1 ' +
      'F5:1 A5:1 G5:1 F5:1 ' +
      'E5:2 D5:1 C5:1',
    chords: [48, 43, 41, 43, 48, 45, 41, 48],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'pluck',
    bassInstrument: 'bass',
    space: 0.34,
    drums: false,
  },
  {
    id: 'queen-of-sheba',
    titleEn: 'Queen of Sheba',
    titleEs: 'La reina de Saba',
    composer: 'handel',
    era: 'baroque',
    year: 1748,
    bpm: 116,
    beatsPerBar: 4,
    mood: 'jungle',
    tier: 3,
    // From the oratorio Solomon: two oboes chasing each other up and down while the
    // queen arrives. Reduced to the one line, it is a running-eighths chart.
    melody:
      'D5:0.5 G5:0.5 B5:0.5 G5:0.5 D5:0.5 G5:0.5 B5:0.5 D6:0.5 ' +
      'C6:0.5 B5:0.5 A5:0.5 B5:0.5 G5:0.5 A5:0.5 F#5:0.5 A5:0.5 ' +
      'G5:0.5 A5:0.5 B5:0.5 C6:0.5 B5:0.5 A5:0.5 G5:0.5 F#5:0.5 ' +
      'E5:0.5 G5:0.5 C6:0.5 G5:0.5 E5:0.5 G5:0.5 C6:0.5 E6:0.5 ' +
      'D6:0.5 C6:0.5 B5:0.5 A5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 ' +
      'A4:0.5 D5:0.5 F#5:0.5 A5:0.5 D6:0.5 A5:0.5 F#5:0.5 D5:0.5 ' +
      'G5:0.5 F#5:0.5 G5:0.5 A5:0.5 B5:0.5 C6:0.5 B5:0.5 A5:0.5 ' +
      'G5:0.5 F#5:0.5 E5:0.5 D5:0.5 A5:1 -:1',
    chords: [43, 50, 43, 48, 43, 50, 43, 50],
    mode: 'major',
    melodyInstrument: 'reed',
    harmonyInstrument: 'harpsichord',
    bassInstrument: 'bass',
    space: 0.2,
    drums: false,
  },

  // ---- Classical -------------------------------------------------------------
  {
    id: 'twinkle-variations',
    titleEn: 'Twinkle, Twinkle',
    titleEs: 'Estrellita, ¿dónde estás?',
    composer: 'mozart',
    era: 'classical',
    year: 1782,
    bpm: 100,
    beatsPerBar: 4,
    mood: 'space',
    tier: 1,
    // K.265, twelve variations on "Ah vous dirai-je, Maman". Mozart did not write
    // the tune — it is an older French folk song — he wrote the variations on it.
    melody:
      'C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 ' +
      'F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2 ' +
      'G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 ' +
      'G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 ' +
      'C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 ' +
      'F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2',
    chords: [48, 53, 48, 43, 48, 43, 48, 53, 48, 43, 48, 53],
    mode: 'major',
    melodyInstrument: 'musicBox',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.22,
    drums: false,
  },
  {
    id: 'eine-kleine',
    titleEn: 'A Little Night Music',
    titleEs: 'Pequeña serenata nocturna',
    composer: 'mozart',
    era: 'classical',
    year: 1787,
    bpm: 126,
    beatsPerBar: 4,
    mood: 'space',
    tier: 2,
    // K.525, first movement. The opening is a rising G major arpeggio answered by
    // the same shape a fifth lower — question and answer, the plainest form there is.
    melody:
      'G4:1 D4:1 G4:0.5 D4:0.5 G4:0.5 B4:0.5 D5:2 -:2 ' +
      'D5:1 A4:1 D4:0.5 A4:0.5 D4:0.5 F#4:0.5 A4:2 -:2 ' +
      'G4:0.5 B4:0.5 D5:0.5 G5:0.5 B5:1 A5:0.5 G5:0.5 F#5:1 E5:1 D5:2 ' +
      'C5:0.5 B4:0.5 A4:0.5 G4:0.5 B4:1 A4:1 G4:2 -:2',
    chords: [43, 43, 50, 50, 43, 43, 50, 43],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.24,
    drums: false,
  },
  {
    id: 'turkish-march',
    titleEn: 'Turkish March',
    titleEs: 'Marcha turca',
    composer: 'mozart',
    era: 'classical',
    year: 1783,
    bpm: 104,
    beatsPerBar: 4,
    mood: 'disco',
    tier: 3,
    // K.331, third movement, "Rondo alla Turca". Written in imitation of the
    // Janissary bands Vienna had heard — hence the drums, which this arrangement
    // keeps because they are the point of the piece.
    melody:
      'B4:0.25 A4:0.25 G#4:0.25 A4:0.25 C5:0.5 -:0.5 ' +
      'D5:0.25 C5:0.25 B4:0.25 C5:0.25 E5:0.5 -:0.5 ' +
      'F5:0.25 E5:0.25 D#5:0.25 E5:0.25 B5:0.25 A5:0.25 G#5:0.25 A5:0.25 C6:1 -:1 ' +
      'A5:0.5 C6:0.5 B5:0.5 A5:0.5 G#5:1 A5:1 ' +
      'B4:0.25 A4:0.25 G#4:0.25 A4:0.25 C5:0.5 -:0.5 ' +
      'D5:0.25 C5:0.25 B4:0.25 C5:0.25 E5:0.5 -:0.5 ' +
      'F5:0.25 E5:0.25 D#5:0.25 E5:0.25 B5:0.25 A5:0.25 G#5:0.25 A5:0.25 C6:1 -:1 ' +
      'A5:0.5 C6:0.5 B5:0.5 A5:0.5 A5:2',
    // 24 beats ÷ 4 = 6 bars: Am Am Am Am | E Am.
    chords: [45, 45, 45, 45, 52, 45],
    mode: 'minor',
    melodyInstrument: 'piano',
    harmonyInstrument: 'pluck',
    bassInstrument: 'bass',
    space: 0.14,
    drums: true,
  },
  {
    id: 'ode-to-joy',
    titleEn: 'Ode to Joy',
    titleEs: 'Himno de la alegría',
    composer: 'beethoven',
    era: 'classical',
    year: 1824,
    bpm: 108,
    beatsPerBar: 4,
    mood: 'sunny',
    tier: 1,
    // From the finale of the Ninth Symphony, transposed to C. Almost the whole tune
    // moves by one step at a time, which is why every child can sing it back.
    melody:
      'E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 ' +
      'C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:0.5 D4:2 ' +
      'E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 ' +
      'C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2 ' +
      'D4:1 D4:1 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 C4:1 ' +
      'D4:1 E4:0.5 F4:0.5 E4:1 D4:1 C4:1 D4:1 G3:2 ' +
      'E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 ' +
      'C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2',
    chords: [48, 48, 48, 55, 48, 48, 55, 48, 50, 48, 50, 55, 48, 48, 55, 48],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.24,
    drums: false,
  },
  {
    id: 'fur-elise',
    titleEn: 'Für Elise',
    titleEs: 'Para Elisa',
    composer: 'beethoven',
    era: 'classical',
    year: 1810,
    bpm: 84,
    beatsPerBar: 3,
    mood: 'underwater',
    tier: 2,
    // WoO 59. Beethoven never published it; the manuscript surfaced forty years
    // after he died, and nobody is sure who "Elise" was.
    melody:
      'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1 -:0.5 ' +
      'C4:0.5 E4:0.5 A4:0.5 B4:1 -:0.5 E4:0.5 G#4:0.5 B4:0.5 C5:1 -:0.5 E4:0.5 ' +
      'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1 -:0.5 ' +
      'C4:0.5 E4:0.5 A4:0.5 B4:1 -:0.5 E4:0.5 C5:0.5 B4:0.5 A4:2',
    chords: [45, 45, 52, 45, 45, 45, 52, 45],
    mode: 'minor',
    melodyInstrument: 'piano',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.3,
    drums: false,
  },
  {
    id: 'symphony-five',
    titleEn: 'Symphony No. 5',
    titleEs: 'Sinfonía n.º 5',
    composer: 'beethoven',
    era: 'classical',
    year: 1808,
    bpm: 112,
    beatsPerBar: 4,
    mood: 'disco',
    tier: 3,
    // Four notes — three short and one long — and the entire first movement is
    // built from them. The clearest demonstration in music of doing a lot with little.
    // Each line is one 4-beat bar: rest, three short notes, one long one.
    melody:
      '-:0.5 G4:0.5 G4:0.5 G4:0.5 Eb4:2 ' +
      '-:0.5 F4:0.5 F4:0.5 F4:0.5 D4:2 ' +
      '-:0.5 G4:0.5 G4:0.5 G4:0.5 Eb5:1 D5:0.5 C5:0.5 ' +
      '-:0.5 Ab4:0.5 Ab4:0.5 Ab4:0.5 G4:2 ' +
      '-:0.5 F5:0.5 F5:0.5 F5:0.5 D5:2 ' +
      '-:0.5 Eb5:0.5 Eb5:0.5 Eb5:0.5 C5:2 ' +
      '-:0.5 G4:0.5 G4:0.5 G4:0.5 Eb4:2 ' +
      '-:0.5 F4:0.5 F4:0.5 F4:0.5 D4:2',
    chords: [48, 43, 48, 44, 50, 48, 48, 43],
    mode: 'minor',
    melodyInstrument: 'strings',
    harmonyInstrument: 'reed',
    bassInstrument: 'bass',
    space: 0.2,
    drums: false,
  },

  {
    id: 'surprise-symphony',
    titleEn: 'Surprise Symphony',
    titleEs: 'Sinfonía de la sorpresa',
    composer: 'haydn',
    era: 'classical',
    year: 1791,
    bpm: 84,
    beatsPerBar: 4,
    mood: 'sunny',
    tier: 1,
    // Symphony No. 94, slow movement. The joke is a sudden loud chord in the middle of
    // a very quiet tune; this arrangement has no dynamics, so it keeps the tune and
    // loses the joke — which is worth knowing before wondering where the surprise went.
    melody:
      'C5:1 C5:1 E5:1 E5:1 ' +
      'G5:1 G5:1 E5:2 ' +
      'F5:1 F5:1 D5:1 D5:1 ' +
      'B4:1 B4:1 G4:2 ' +
      'C5:1 C5:1 E5:1 E5:1 ' +
      'G5:1 G5:1 E5:2 ' +
      'F5:1 D5:1 F5:1 B4:1 ' +
      'C5:2 -:2',
    chords: [48, 48, 41, 43, 48, 48, 43, 48],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.24,
    drums: false,
  },
  {
    id: 'trumpet-rondo',
    titleEn: 'Trumpet Rondo',
    titleEs: 'Rondó de trompeta',
    composer: 'haydn',
    era: 'classical',
    year: 1796,
    bpm: 132,
    beatsPerBar: 4,
    mood: 'disco',
    tier: 3,
    // The finale of the Trumpet Concerto, written for a new kind of trumpet with keys
    // that could finally play a whole scale — which is why the tune runs up one.
    melody:
      'G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5:0.5 E5:0.5 F5:0.5 D5:0.5 ' +
      'E5:1 C5:1 G4:2 ' +
      'C5:0.5 D5:0.5 E5:0.5 F5:0.5 G5:0.5 A5:0.5 B5:0.5 G5:0.5 ' +
      'A5:1 F5:1 D5:2 ' +
      'E5:0.5 G5:0.5 C6:1 B5:0.5 A5:0.5 G5:1 ' +
      'F5:0.5 A5:0.5 C6:1 A5:0.5 F5:0.5 D5:1 ' +
      'E5:0.5 G5:0.5 B5:1 A5:0.5 F5:0.5 D5:1 ' +
      'C5:1 E5:1 G5:1 C5:1',
    chords: [48, 43, 48, 43, 48, 41, 43, 48],
    mode: 'major',
    melodyInstrument: 'reed',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.18,
    drums: false,
  },

  // ---- Romantic --------------------------------------------------------------
  {
    id: 'prelude-op28-7',
    titleEn: 'Prelude in A',
    titleEs: 'Preludio en la',
    composer: 'chopin',
    era: 'romantic',
    year: 1839,
    bpm: 88,
    beatsPerBar: 3,
    mood: 'underwater',
    tier: 2,
    // Op. 28 No. 7 — sixteen bars long, the shortest of the twenty-four preludes.
    // Chopin wrote one in every key, which is why there are exactly twenty-four.
    melody:
      'E5:0.5 A5:1 G#5:0.5 A5:0.5 B5:0.5 ' +
      'C#6:1.5 B5:0.5 A5:0.5 G#5:0.5 ' +
      'A5:1 E5:0.5 F#5:0.5 G#5:0.5 A5:0.5 ' +
      'B5:2.5 E5:0.5 ' +
      'A5:1 G#5:0.5 A5:0.5 B5:0.5 C#6:0.5 ' +
      'D6:1.5 C#6:0.5 B5:0.5 A5:0.5 ' +
      'B5:1 A5:0.5 G#5:0.5 F#5:0.5 E5:0.5 ' +
      'A5:3',
    chords: [57, 64, 57, 64, 57, 62, 64, 57],
    mode: 'major',
    melodyInstrument: 'piano',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.38,
    drums: false,
  },
  {
    id: 'nocturne-op9-2',
    titleEn: 'Nocturne',
    titleEs: 'Nocturno',
    composer: 'chopin',
    era: 'romantic',
    year: 1832,
    bpm: 76,
    beatsPerBar: 3,
    mood: 'space',
    tier: 3,
    // Op. 9 No. 2, transposed from E-flat to C. A nocturne is a "night piece" — the
    // form was invented by the Irish composer John Field, and Chopin made it famous.
    melody:
      'G4:1.5 C5:0.5 B4:0.5 C5:0.5 ' +
      'E5:1.5 D5:0.5 C5:0.5 B4:0.5 ' +
      'C5:1 G4:0.5 A4:0.5 B4:0.5 C5:0.5 ' +
      'D5:3 ' +
      'G4:1.5 C5:0.5 B4:0.5 C5:0.5 ' +
      'F5:1.5 E5:0.5 D5:0.5 C5:0.5 ' +
      'B4:1 C5:0.5 D5:0.5 E5:0.5 D5:0.5 ' +
      'C5:3',
    chords: [48, 55, 53, 55, 48, 53, 55, 48],
    mode: 'major',
    melodyInstrument: 'piano',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.42,
    drums: false,
  },
  {
    id: 'mountain-king',
    titleEn: 'In the Hall of the Mountain King',
    titleEs: 'En la gruta del rey de la montaña',
    composer: 'grieg',
    era: 'romantic',
    year: 1875,
    bpm: 120,
    beatsPerBar: 4,
    mood: 'jungle',
    tier: 4,
    // From the Peer Gynt incidental music. One short tune, repeated over and over,
    // getting faster and louder every time — the whole piece is one long accelerando.
    melody:
      'B3:0.5 C#4:0.5 D4:0.5 E4:0.5 F#4:0.5 D4:0.5 F#4:1 ' +
      'F4:0.5 D4:0.5 F4:0.5 E4:0.5 C#4:0.5 E4:0.5 C#4:1 ' +
      'B3:0.5 C#4:0.5 D4:0.5 E4:0.5 F#4:0.5 D4:0.5 F#4:0.5 B4:0.5 ' +
      'A4:0.5 F#4:0.5 D4:0.5 F#4:0.5 A4:2 ' +
      'B4:0.5 C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 D5:0.5 F#5:1 ' +
      'F5:0.5 D5:0.5 F5:0.5 E5:0.5 C#5:0.5 E5:0.5 C#5:1 ' +
      'B4:0.5 C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 D5:0.5 F#5:0.5 B5:0.5 ' +
      'A5:0.5 F#5:0.5 D5:0.5 F#5:0.5 B5:2',
    chords: [47, 47, 47, 42, 47, 47, 47, 47],
    mode: 'minor',
    melodyInstrument: 'pluck',
    harmonyInstrument: 'pluck',
    bassInstrument: 'bass',
    space: 0.16,
    drums: true,
  },
  {
    id: 'morning-mood',
    titleEn: 'Morning Mood',
    titleEs: 'Amanecer',
    composer: 'grieg',
    era: 'romantic',
    year: 1875,
    bpm: 80,
    beatsPerBar: 3,
    mood: 'sunny',
    tier: 1,
    // Also from Peer Gynt, and the opposite of the Mountain King: the same composer,
    // the same play, one tune climbing and falling back like a slow sunrise.
    melody:
      'E5:0.5 D5:0.5 C5:0.5 D5:0.5 E5:0.5 G5:0.5 ' +
      'E5:2 -:1 ' +
      'D5:0.5 C5:0.5 A4:0.5 C5:0.5 D5:0.5 F5:0.5 ' +
      'D5:2 -:1 ' +
      'E5:0.5 D5:0.5 C5:0.5 D5:0.5 E5:0.5 G5:0.5 ' +
      'A5:1 G5:1 E5:1 ' +
      'F5:0.5 E5:0.5 D5:0.5 E5:0.5 F5:0.5 A5:0.5 ' +
      'G5:2 -:1',
    chords: [48, 48, 41, 41, 48, 43, 41, 48],
    mode: 'major',
    melodyInstrument: 'reed',
    harmonyInstrument: 'strings',
    bassInstrument: 'bass',
    space: 0.36,
    drums: false,
  },
  {
    id: 'swan-lake',
    titleEn: 'Swan Lake',
    titleEs: 'El lago de los cisnes',
    composer: 'tchaikovsky',
    era: 'romantic',
    year: 1876,
    bpm: 88,
    beatsPerBar: 4,
    mood: 'space',
    tier: 2,
    // The theme that opens the ballet, played by one oboe over trembling strings. It
    // comes back every time the swans do, which is how a ballet tells you who is on
    // stage without a word being said.
    melody:
      'B4:2 F#5:2 ' +
      'A5:1 G5:1 F#5:1 E5:1 ' +
      'D5:2 C#5:1 B4:1 ' +
      'C#5:2 B4:2 ' +
      'B4:1 F#5:1 A5:1 G5:1 ' +
      'F#5:1 E5:1 D5:2 ' +
      'C#5:1 E5:1 D5:1 C#5:1 ' +
      'B4:4',
    chords: [47, 47, 52, 42, 47, 47, 42, 47],
    mode: 'minor',
    melodyInstrument: 'reed',
    harmonyInstrument: 'strings',
    bassInstrument: 'bass',
    space: 0.38,
    drums: false,
  },
  {
    id: 'the-swan',
    titleEn: 'The Swan',
    titleEs: 'El cisne',
    composer: 'saintSaens',
    era: 'romantic',
    year: 1886,
    bpm: 66,
    beatsPerBar: 3,
    mood: 'underwater',
    tier: 2,
    // "Le Cygne", from The Carnival of the Animals: the cello glides while two pianos
    // ripple underneath — the bird calm on top, the feet going hard below the water.
    melody:
      'D5:1 G5:1 F#5:1 ' +
      'E5:1.5 D5:0.5 C5:1 ' +
      'B4:1 D5:1 G5:1 ' +
      'F#5:2 E5:1 ' +
      'D5:1 B5:1 A5:1 ' +
      'G5:1.5 F#5:0.5 E5:1 ' +
      'D5:1 C#5:1 E5:1 ' +
      'D5:3',
    chords: [43, 48, 43, 50, 43, 48, 45, 50],
    mode: 'major',
    melodyInstrument: 'strings',
    harmonyInstrument: 'piano',
    bassInstrument: 'bass',
    space: 0.44,
    drums: false,
  },
  {
    id: 'nutcracker-march',
    titleEn: 'March of the Nutcracker',
    titleEs: 'Marcha del cascanueces',
    composer: 'tchaikovsky',
    era: 'romantic',
    year: 1892,
    bpm: 126,
    beatsPerBar: 4,
    mood: 'disco',
    tier: 4,
    // The March from Act I: a little trumpet call, answered by the strings, then both
    // at once. Drums on — it is a march, and the toy soldiers are marching to it.
    melody:
      'G5:0.5 -:0.5 D5:0.5 -:0.5 B4:0.5 -:0.5 G4:1 ' +
      'A4:0.5 -:0.5 D5:0.5 -:0.5 F#5:0.5 -:0.5 A5:1 ' +
      'G5:0.5 -:0.5 D5:0.5 -:0.5 B4:0.5 -:0.5 G4:1 ' +
      'A4:0.5 C5:0.5 B4:0.5 A4:0.5 G4:2 ' +
      'B4:0.25 C5:0.25 D5:0.5 B4:0.25 C5:0.25 D5:0.5 G5:1 D5:1 ' +
      'F#5:0.25 G5:0.25 A5:0.5 F#5:0.25 G5:0.25 A5:0.5 D6:1 A5:1 ' +
      'G5:0.5 D5:0.5 B4:0.5 G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5:0.5 ' +
      'G5:2 -:2',
    chords: [43, 50, 43, 50, 43, 50, 43, 43],
    mode: 'major',
    melodyInstrument: 'pluck',
    harmonyInstrument: 'strings',
    bassInstrument: 'bass',
    space: 0.2,
    drums: true,
  },
  {
    id: 'aquarium',
    titleEn: 'Aquarium',
    titleEs: 'El acuario',
    composer: 'saintSaens',
    era: 'romantic',
    year: 1886,
    bpm: 112,
    beatsPerBar: 4,
    mood: 'underwater',
    tier: 4,
    // Also from The Carnival of the Animals. The shimmer in the original comes from a
    // glass harmonica — an instrument played by rubbing wet fingers on spinning glass
    // bowls — so the music box is the closest voice this game has to it.
    melody:
      'A5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 ' +
      'B4:0.5 C5:0.5 D5:0.5 E5:0.5 F5:0.5 G5:0.5 A5:0.5 B5:0.5 ' +
      'C6:0.5 B5:0.5 A5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:0.5 C5:0.5 ' +
      'B4:1 E5:1 G#5:1 B5:1 ' +
      'A5:0.5 E5:0.5 C5:0.5 E5:0.5 A5:0.5 E5:0.5 C5:0.5 A4:0.5 ' +
      'F5:0.5 A5:0.5 C6:0.5 A5:0.5 F5:0.5 A5:0.5 C6:0.5 D6:0.5 ' +
      'E6:0.5 D6:0.5 C6:0.5 B5:0.5 A5:0.5 G#5:0.5 F5:0.5 E5:0.5 ' +
      'A5:2 -:2',
    chords: [45, 52, 45, 52, 45, 41, 52, 45],
    mode: 'minor',
    melodyInstrument: 'musicBox',
    harmonyInstrument: 'pluck',
    bassInstrument: 'bass',
    space: 0.4,
    drums: false,
  },
];

export function pieceById(id: string): Piece | undefined {
  return PIECES.find((p) => p.id === id);
}
