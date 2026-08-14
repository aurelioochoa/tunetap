import { describe, expect, it } from 'vitest';
import { MOOD_PALETTES, type Mood } from '../data/songs';
import { contrastRatio, fieldAtHitLine, luminance, noteBodyColor } from './backdrop';

// Why this file exists: on 2026-08-14 the notes were a WHITE fill on a pale pastel
// field, which measured 1.09:1 in a real browser — only the dark outline made them
// visible at all. Nothing in the suite could have caught it, because the colours
// were chosen by eye. These tests hold the choice to a number.
//
// 3:1 is the WCAG bar for non-text graphics, which is what a falling note is.
const MIN_CONTRAST = 3;
const MOODS = Object.keys(MOOD_PALETTES) as Mood[];

describe('note legibility against the field', () => {
  for (const mood of MOODS) {
    for (const dark of [false, true]) {
      it(`${mood} notes clear ${MIN_CONTRAST}:1 in ${dark ? 'dark' : 'light'} mode`, () => {
        const palette = MOOD_PALETTES[mood];
        const ratio = contrastRatio(noteBodyColor(palette, dark), fieldAtHitLine(palette, dark));
        expect(ratio, `${mood} ${dark ? 'dark' : 'light'} measured ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          MIN_CONTRAST,
        );
      });
    }
  }

  it('flips the note bias with the theme', () => {
    // On a pale field the note must be the darker thing; on a dark field, lighter.
    // Biasing both the same way is what sank dark-mode notes to 2.2:1 mid-fix.
    for (const mood of MOODS) {
      const palette = MOOD_PALETTES[mood];
      expect(luminance(noteBodyColor(palette, false))).toBeLessThan(
        luminance(fieldAtHitLine(palette, false)),
      );
      expect(luminance(noteBodyColor(palette, true))).toBeGreaterThan(
        luminance(fieldAtHitLine(palette, true)),
      );
    }
  });
});

describe('colour helpers', () => {
  it('round-trips its own output — mix/shade emit rgb(), luminance must read it', () => {
    // luminance() used to parse only #rrggbb, so feeding it a mix() result silently
    // returned the luminance of black and every contrast check would have "passed".
    expect(luminance('#ffffff')).toBeCloseTo(1, 5);
    expect(luminance('rgb(255,255,255)')).toBeCloseTo(1, 5);
    expect(luminance('#000000')).toBeCloseTo(0, 5);
    expect(luminance('rgb(0,0,0)')).toBeCloseTo(0, 5);
  });

  it('contrast is symmetric and bounded by 21:1', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
  });
});
