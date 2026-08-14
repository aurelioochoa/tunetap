import { describe, expect, it } from 'vitest';
import { EN, type Strings } from './strings.en';
import { ES } from './strings.es';

describe('strings (design doc §11 — a missing translation fails here, not in front of a kid)', () => {
  it('Spanish covers every English key', () => {
    const enKeys = Object.keys(EN).sort();
    const esKeys = Object.keys(ES).sort();
    expect(esKeys).toEqual(enKeys);
  });

  it('has no empty or placeholder-only strings in either language', () => {
    for (const table of [EN, ES]) {
      for (const [key, value] of Object.entries(table)) {
        expect(value.trim(), `empty string for ${key}`).not.toBe('');
      }
    }
  });

  it('keeps placeholder braces consistent between languages', () => {
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(EN) as (keyof Strings)[]) {
      expect(placeholders(ES[key]), `placeholder mismatch in ${key}`).toEqual(placeholders(EN[key]));
    }
  });

  it('has no leftover template braces or placeholder text in the UI strings', () => {
    // `{name}` is a SUPPORTED placeholder — i18n.t() fills it, and the test above
    // holds the set of them identical across languages. What must not ship is a
    // brace that is not a well-formed placeholder: a stray `{`, an empty `{}`, or
    // a half-written `{stars`. Banning every brace outright (the original rule)
    // made the feature untestable and unusable.
    const PLACEHOLDER = /\{\w+\}/g;
    for (const table of [EN, ES]) {
      for (const [key, value] of Object.entries(table)) {
        const leftover = value.replace(PLACEHOLDER, '');
        expect(leftover, `stray brace in ${key}: ${value}`).not.toMatch(/[{}]/);
        expect(value, `placeholder text in ${key}`).not.toMatch(/lorem|TODO|placeholder/i);
      }
    }
  });

  it('the Spanish table is not byte-identical to the English one', () => {
    expect(JSON.stringify(ES)).not.toBe(JSON.stringify(EN));
  });
});