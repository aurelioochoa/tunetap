// The 20 built-in songs, as a typed seed table (design doc §B — the content pipeline).
// One row composes an entire song: melody, bass and drums are generated from the seed
// (design doc §9), and the chart is derived from the same event list, so note-perfect
// sync is guaranteed by construction.
//
// A bad row fails `songs.test.ts`, never a kid's session.
//
// Unlock tiers (design doc §15, question 2): rows 1–5 are open from the start;
// rows 6–10 unlock at 10 total stars, 11–15 at 25, 16–20 at 45. The same thresholds
// gate the classical shelf in data/pieces.ts, and stars from both count toward them:
// 20 seeds + 24 pieces = 44 songs × 3 = 132 possible, so every tier is reachable
// several times over without replaying anything. (Imported songs are deliberately
// excluded from the total — see #endSong in core/controller.ts.)

export type Mood = 'sunny' | 'underwater' | 'space' | 'jungle' | 'disco';

export interface SongSeed {
  id: string;
  titleEn: string;
  titleEs: string;
  mood: Mood;
  /** Beats per minute. Bounds validated by songs.test.ts (80–160). */
  bpm: number;
  /** Note density target: notes per beat, 0.3–1.6 (validated). */
  density: number;
  /** Seed for the deterministic composition. */
  seed: number;
  /** Root note as a MIDI number (60 = C4). */
  root: number;
  /** 'major' and 'minor' are both pentatonic — no dissonance, both kid-friendly. */
  mode: 'major' | 'minor';
  /** Tier 1..4 — determines the star unlock threshold. */
  tier: 1 | 2 | 3 | 4;
}

export const TIER_STARS: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 10, 3: 25, 4: 45 };

/** Deterministic mood palette for an uploaded song, from its id. */
export function paletteForSong(id: string): MoodPalette {
  const moods = Object.keys(MOOD_PALETTES) as Mood[];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return MOOD_PALETTES[moods[Math.abs(h) % moods.length]!]!;
}

export interface MoodPalette {
  /** Pastel field background. */
  field: string;
  /** Lane glass highlight / note accent. */
  accent: string;
  /** Deep accent for holds and locked cards. */
  deep: string;
  /** Warm accent (stars, sparkles). */
  warm: string;
}

export const MOOD_PALETTES: Record<Mood, MoodPalette> = {
  sunny: { field: '#bfe9ff', accent: '#00b8d9', deep: '#0a6f9e', warm: '#ffd35e' },
  underwater: { field: '#b5e8e0', accent: '#0aa5a0', deep: '#0a6f6b', warm: '#ffd35e' },
  // `deep` is the note's rim, the hold's outline AND the HUD ink, so it has to be
  // dark enough to carry a note against its own pale field. Space and jungle were
  // the two palettes whose notes measured under 3:1 (2.73 and 2.93) — deepening
  // them clears the bar and sharpens the ink everywhere they are used.
  space: { field: '#d9ccff', accent: '#8f6bff', deep: '#4324ad', warm: '#ffd35e' },
  jungle: { field: '#c8f0b8', accent: '#58b92f', deep: '#215c11', warm: '#ffd35e' },
  disco: { field: '#ffd6ec', accent: '#ff5fa2', deep: '#c22e8a', warm: '#ffd35e' },
};

export const SONGS: SongSeed[] = [
  // Tier 1 — open from the start: slow, sparse, gentle.
  { id: 'sunbeam-waltz', titleEn: 'Sunbeam Waltz', titleEs: 'Vals del rayo de sol', mood: 'sunny', bpm: 90, density: 0.4, seed: 101, root: 60, mode: 'major', tier: 1 },
  { id: 'bubble-drift', titleEn: 'Bubble Drift', titleEs: 'Deriva de burbujas', mood: 'underwater', bpm: 92, density: 0.45, seed: 102, root: 57, mode: 'minor', tier: 1 },
  { id: 'moonbeam-hop', titleEn: 'Moonbeam Hop', titleEs: 'Salto de luz lunar', mood: 'space', bpm: 96, density: 0.5, seed: 103, root: 60, mode: 'major', tier: 1 },
  { id: 'toucan-tango', titleEn: 'Toucan Tango', titleEs: 'Tango del tucán', mood: 'jungle', bpm: 100, density: 0.55, seed: 104, root: 62, mode: 'minor', tier: 1 },
  { id: 'glitter-groove', titleEn: 'Glitter Groove', titleEs: 'Groove de purpurina', mood: 'disco', bpm: 104, density: 0.6, seed: 105, root: 60, mode: 'major', tier: 1 },
  // Tier 2 — unlocks at 10 stars.
  { id: 'lemonade-day', titleEn: 'Lemonade Day', titleEs: 'Día de limonada', mood: 'sunny', bpm: 108, density: 0.6, seed: 106, root: 62, mode: 'major', tier: 2 },
  { id: 'coral-carousel', titleEn: 'Coral Carousel', titleEs: 'Carrusel de coral', mood: 'underwater', bpm: 110, density: 0.65, seed: 107, root: 58, mode: 'minor', tier: 2 },
  { id: 'comet-chase', titleEn: 'Comet Chase', titleEs: 'Caza de cometas', mood: 'space', bpm: 112, density: 0.7, seed: 108, root: 63, mode: 'major', tier: 2 },
  { id: 'monkey-maracas', titleEn: 'Monkey Maracas', titleEs: 'Maracas de mono', mood: 'jungle', bpm: 116, density: 0.7, seed: 109, root: 60, mode: 'minor', tier: 2 },
  { id: 'neon-night', titleEn: 'Neon Night', titleEs: 'Noche de neón', mood: 'disco', bpm: 120, density: 0.75, seed: 110, root: 65, mode: 'major', tier: 2 },
  // Tier 3 — unlocks at 25 stars.
  { id: 'buttercup-bounce', titleEn: 'Buttercup Bounce', titleEs: 'Salto de botón de oro', mood: 'sunny', bpm: 120, density: 0.75, seed: 111, root: 64, mode: 'major', tier: 3 },
  { id: 'jellyfish-jig', titleEn: 'Jellyfish Jig', titleEs: 'Jig de medusa', mood: 'underwater', bpm: 124, density: 0.8, seed: 112, root: 56, mode: 'minor', tier: 3 },
  { id: 'starlight-sprint', titleEn: 'Starlight Sprint', titleEs: 'Carrera de luz de estrellas', mood: 'space', bpm: 126, density: 0.85, seed: 113, root: 62, mode: 'major', tier: 3 },
  { id: 'firefly-frolic', titleEn: 'Firefly Frolic', titleEs: 'Juego de luciérnagas', mood: 'jungle', bpm: 128, density: 0.85, seed: 114, root: 59, mode: 'minor', tier: 3 },
  { id: 'disco-dandelion', titleEn: 'Disco Dandelion', titleEs: 'Diente de león disco', mood: 'disco', bpm: 132, density: 0.9, seed: 115, root: 66, mode: 'major', tier: 3 },
  // Tier 4 — unlocks at 45 stars.
  { id: 'picnic-parade', titleEn: 'Picnic Parade', titleEs: 'Desfile de picnic', mood: 'sunny', bpm: 132, density: 0.9, seed: 116, root: 60, mode: 'major', tier: 4 },
  { id: 'seaweed-swing', titleEn: 'Seaweed Swing', titleEs: 'Vaivén de algas', mood: 'underwater', bpm: 134, density: 0.95, seed: 117, root: 57, mode: 'minor', tier: 4 },
  { id: 'rocket-reel', titleEn: 'Rocket Reel', titleEs: 'Carrete de cohete', mood: 'space', bpm: 136, density: 1.0, seed: 118, root: 64, mode: 'major', tier: 4 },
  { id: 'parrot-polka', titleEn: 'Parrot Polka', titleEs: 'Polca del loro', mood: 'jungle', bpm: 138, density: 1.05, seed: 119, root: 61, mode: 'minor', tier: 4 },
  { id: 'mirrorball-march', titleEn: 'Mirrorball March', titleEs: 'Marcha de bola de espejos', mood: 'disco', bpm: 140, density: 1.1, seed: 120, root: 65, mode: 'major', tier: 4 },
];

export function songById(id: string): SongSeed | undefined {
  return SONGS.find((s) => s.id === id);
}

/**
 * A seed's title in the given language. One helper rather than the
 * `lang === 'es' ? titleEs : titleEn` ternary repeated per call site — the results
 * screen used to hardcode `titleEn`, so a Spanish player got an English title on
 * the one screen that names the song.
 */
export function songTitle(seed: SongSeed, lang: 'en' | 'es'): string {
  return lang === 'es' ? seed.titleEs : seed.titleEn;
}

/** How hard a song reads on the shelf, from its note density (design doc §5:
 *  difficulty is the shelf, never a slider). */
export function songDifficulty(seed: SongSeed): 1 | 2 | 3 {
  if (seed.density < 0.6) return 1;
  if (seed.density < 0.9) return 2;
  return 3;
}