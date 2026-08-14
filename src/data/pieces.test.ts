import { describe, expect, it } from 'vitest';
import { PIECES, parseMelody, parseNote, pieceById } from './pieces';
import { COMPOSERS, ERAS, composerById, eraById } from './composers';
import { MOOD_PALETTES } from './songs';
import { arrangePiece } from '../sim/arrange';
import { chartFromComposition } from '../sim/chart';

// A bad row in this table would be a wrong note in front of a kid, under a real
// composer's name. The table is data, so it is checkable, so it gets checked.

describe('note notation', () => {
  it('parses scientific pitch to MIDI', () => {
    expect(parseNote('C4')).toBe(60); // middle C, the anchor everything else is off
    expect(parseNote('A4')).toBe(69); // A440, the tuning reference
    expect(parseNote('C-1')).toBe(0);
    expect(parseNote('G9')).toBe(127);
    expect(parseNote('-')).toBeNull();
  });

  it('treats sharps and flats as the same key', () => {
    expect(parseNote('D#4')).toBe(parseNote('Eb4'));
    expect(parseNote('A#3')).toBe(parseNote('Bb3'));
  });

  it('refuses anything it cannot read rather than guessing', () => {
    expect(() => parseNote('H4')).toThrow();
    expect(() => parseNote('C')).toThrow();
    expect(() => parseMelody('C4')).toThrow();
    expect(() => parseMelody('C4:0')).toThrow();
    expect(() => parseMelody('C4:-1')).toThrow();
  });
});

describe('the repertoire', () => {
  it('has unique ids and unique titles per language', () => {
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length);
    expect(new Set(PIECES.map((p) => p.titleEn)).size).toBe(PIECES.length);
    expect(new Set(PIECES.map((p) => p.titleEs)).size).toBe(PIECES.length);
  });

  it('every melody parses, and holds notes in a range a child can hear as a tune', () => {
    for (const piece of PIECES) {
      const notes = parseMelody(piece.melody);
      expect(notes.length, `${piece.id} is empty`).toBeGreaterThan(8);
      for (const note of notes) {
        if (note.midi === null) continue;
        // B2–C7. Outside this a melody stops reading as a melody on small speakers.
        expect(note.midi, `${piece.id} has a note out of range`).toBeGreaterThanOrEqual(47);
        expect(note.midi, `${piece.id} has a note out of range`).toBeLessThanOrEqual(96);
      }
    }
  });

  it('every melody is a whole number of bars', () => {
    // A melody that does not divide by its own bar length has a bar missing or a
    // duration typo, and the accompaniment would drift against it on every repeat.
    for (const piece of PIECES) {
      const total = parseMelody(piece.melody).reduce((sum, n) => sum + n.beats, 0);
      const bars = total / piece.beatsPerBar;
      expect(Math.abs(bars - Math.round(bars)), `${piece.id} is ${bars} bars`).toBeLessThan(1e-9);
    }
  });

  it('has a chord for every bar of the melody', () => {
    for (const piece of PIECES) {
      const total = parseMelody(piece.melody).reduce((sum, n) => sum + n.beats, 0);
      const bars = Math.round(total / piece.beatsPerBar);
      // The chord list cycles, so it must divide the bar count evenly or the harmony
      // lands on a different chord each time round.
      expect(bars % piece.chords.length, `${piece.id}: ${bars} bars, ${piece.chords.length} chords`).toBe(0);
    }
  });

  it('names a composer and era that exist', () => {
    for (const piece of PIECES) {
      expect(composerById(piece.composer), `${piece.id}`).toBeDefined();
      expect(eraById(piece.era), `${piece.id}`).toBeDefined();
      expect(MOOD_PALETTES[piece.mood], `${piece.id}`).toBeDefined();
    }
  });

  it('was written while its composer was alive', () => {
    for (const piece of PIECES) {
      const composer = composerById(piece.composer)!;
      expect(piece.year, `${piece.id}`).toBeGreaterThan(composer.born);
      // Für Elise and others were published posthumously; composition year is what
      // is recorded here, so it must fall inside the composer's life.
      expect(piece.year, `${piece.id}`).toBeLessThanOrEqual(composer.died);
    }
  });

  it('sits inside the era it claims', () => {
    for (const piece of PIECES) {
      const era = eraById(piece.era)!;
      // Era boundaries are conventions and pieces near them are argued over, so
      // allow a decade of slack rather than pretending the lines are sharp.
      expect(piece.year, `${piece.id} in ${era.id}`).toBeGreaterThanOrEqual(era.from - 10);
      expect(piece.year, `${piece.id} in ${era.id}`).toBeLessThanOrEqual(era.to + 10);
    }
  });

  it('covers all three eras and the three composers the shelf is built around', () => {
    const eras = new Set(PIECES.map((p) => p.era));
    expect(eras).toEqual(new Set(['baroque', 'classical', 'romantic']));
    for (const required of ['beethoven', 'mozart', 'chopin']) {
      expect(PIECES.some((p) => p.composer === required), `no ${required}`).toBe(true);
    }
  });

  it('opens with pieces a beginner can play', () => {
    expect(PIECES.filter((p) => p.tier === 1).length).toBeGreaterThanOrEqual(3);
  });
});

describe('arranged pieces', () => {
  const arranged = PIECES.map((piece) => ({ piece, comp: arrangePiece(piece) }));

  it('produces a song of a sensible length with all its parts', () => {
    for (const { piece, comp } of arranged) {
      expect(comp.duration, `${piece.id}`).toBeGreaterThan(45);
      expect(comp.duration, `${piece.id}`).toBeLessThan(140);
      expect(comp.events.some((e) => e.kind === 'melody'), `${piece.id} has no melody`).toBe(true);
      expect(comp.events.some((e) => e.kind === 'harmony'), `${piece.id} has no harmony`).toBe(true);
      expect(comp.events.some((e) => e.kind === 'bass'), `${piece.id} has no bass`).toBe(true);
    }
  });

  it('keeps every note inside the song', () => {
    for (const { piece, comp } of arranged) {
      for (const e of comp.events) {
        expect(e.time, `${piece.id}`).toBeGreaterThanOrEqual(0);
        expect(e.time, `${piece.id}`).toBeLessThan(comp.duration + 1e-9);
        if (e.kind !== 'drum') {
          expect(e.time + e.dur, `${piece.id} note runs past the end`).toBeLessThanOrEqual(
            comp.duration + 1e-6,
          );
        }
      }
    }
  });

  it('gives drums only to the pieces that asked for them', () => {
    for (const { piece, comp } of arranged) {
      const hasDrums = comp.events.some((e) => e.kind === 'drum');
      expect(hasDrums, `${piece.id}`).toBe(piece.drums);
    }
  });

  it('charts to something a child can actually play', () => {
    for (const { piece, comp } of arranged) {
      const chart = chartFromComposition(comp);
      expect(chart.notes.length, `${piece.id} charted to nothing`).toBeGreaterThan(20);
      for (let i = 0; i < chart.notes.length; i++) {
        const note = chart.notes[i]!;
        expect(note.lane).toBeGreaterThanOrEqual(0);
        expect(note.lane).toBeLessThanOrEqual(3);
        if (i > 0) {
          // No two taps closer than 100 ms — the hands-cannot-do-this floor.
          expect(
            note.time - chart.notes[i - 1]!.time,
            `${piece.id} has an impossible pair`,
          ).toBeGreaterThanOrEqual(0.1 - 1e-9);
        }
      }
    }
  });

  it('uses all four lanes, because lane comes from pitch', () => {
    // Ode to Joy is mostly one note (E), which collapsed the pitch quantiles and
    // left lane 2 completely unused — a third of the screen dead for that song.
    // Measured in a browser 2026-08-14; the band repair in chart.ts is the fix.
    for (const { piece, comp } of arranged) {
      const notes = chartFromComposition(comp).notes;
      const counts = [0, 1, 2, 3].map((lane) => notes.filter((n) => n.lane === lane).length);
      for (const [lane, count] of counts.entries()) {
        expect(count, `${piece.id} never uses lane ${lane} (${counts})`).toBeGreaterThan(0);
        // And no single lane may swallow the song — that is a one-finger chart.
        expect(count / notes.length, `${piece.id} lane ${lane} of ${counts}`).toBeLessThan(0.6);
      }
    }
  });

  it('sends a rising melody rightwards across the lanes', () => {
    // The point of pitch-mapped lanes: the shape on screen IS the shape of the tune.
    const rising = arrangePiece({
      ...PIECES[0]!,
      id: 'test-scale',
      melody: 'C4:1 D4:1 E4:1 F4:1 G4:1 A4:1 B4:1 C5:1',
      chords: [48, 48],
      beatsPerBar: 4,
    });
    const lanes = chartFromComposition(rising)
      .notes.slice(0, 8)
      .map((n) => n.lane);
    for (let i = 1; i < lanes.length; i++) {
      expect(lanes[i]!, `lane went backwards on a rising scale`).toBeGreaterThanOrEqual(lanes[i - 1]!);
    }
    expect(lanes[0]).toBe(0);
    expect(lanes[lanes.length - 1]).toBe(3);
  });
});

describe('composer and era notes', () => {
  it('every composer has both languages filled in', () => {
    for (const composer of Object.values(COMPOSERS)) {
      for (const field of [composer.factEn, composer.factEs, composer.countryEn, composer.countryEs]) {
        expect(field.trim().length).toBeGreaterThan(2);
      }
      expect(composer.died).toBeGreaterThan(composer.born);
    }
  });

  it('every composer has a biography in both languages, longer than the one-line fact', () => {
    // The results screen shows the fact AND the bio, so a bio that is just the fact
    // again would print the same sentence twice. It is a paragraph or it is nothing.
    for (const composer of Object.values(COMPOSERS)) {
      for (const [label, bio, fact] of [
        ['en', composer.bioEn, composer.factEn],
        ['es', composer.bioEs, composer.factEs],
      ] as const) {
        expect(bio.trim().length, `${composer.id} ${label} bio is too short`).toBeGreaterThan(
          Math.max(200, fact.trim().length),
        );
        expect(bio.trim(), `${composer.id} ${label} bio repeats the fact`).not.toBe(fact.trim());
        // Three sentences at least — the shape asked for, and a cheap way to catch a
        // bio that is one enormous run-on line.
        expect(
          bio.split(/[.!?](?:\s|$)/).filter((part) => part.trim().length > 0).length,
          `${composer.id} ${label} bio is not a few sentences`,
        ).toBeGreaterThanOrEqual(3);
      }
      expect(composer.bioEn, `${composer.id} bio is not translated`).not.toBe(composer.bioEs);
    }
  });

  it('every composer is out of copyright — the whole shelf must be public domain', () => {
    // Life of the author plus 70 years is the longest term in the countries this
    // site serves. Everyone here died before 1930, so every work is free worldwide.
    for (const composer of Object.values(COMPOSERS)) {
      expect(composer.died, `${composer.name}`).toBeLessThan(1930);
    }
  });

  it('eras run in order and do not overlap', () => {
    for (let i = 1; i < ERAS.length; i++) {
      expect(ERAS[i]!.from).toBeGreaterThanOrEqual(ERAS[i - 1]!.to);
    }
    for (const era of ERAS) {
      expect(era.to).toBeGreaterThan(era.from);
      expect(era.blurbEn.trim().length).toBeGreaterThan(20);
      expect(era.blurbEs.trim().length).toBeGreaterThan(20);
    }
  });

  it('finds pieces by id', () => {
    expect(pieceById('ode-to-joy')?.composer).toBe('beethoven');
    expect(pieceById('nope')).toBeUndefined();
  });
});
