// The scenery behind the lanes (design doc §9: "liquid glass music"). Procedural
// Canvas 2D drawing from the song's mood palette — no asset files, which is the
// rule check-licenses.mjs enforces at build time.
//
// Two parallax depths, both drifting slowly downward-ish so they read as depth
// without competing with the notes, which are the only thing that moves fast.
// Motion reads in two directions only (design doc §9): notes fall, the beat blooms.
//
// Reduced motion (design doc §D) freezes every particle at its t=0 position and
// drops the beat bloom — the scene is still a scene, it just holds still.

import type { Mood, MoodPalette } from '../data/songs';
import { mulberry32 } from '../core/rng';

/** Particles per depth layer. Small on purpose: this draws every frame under the
 *  notes, and a kid's tablet has a budget. */
const NEAR = 14;
const FAR = 22;

interface Particle {
  /** Base position in 0..1 of the field, scaled to pixels at draw time. */
  x: number;
  y: number;
  size: number;
  /** Drift speed in field-heights per second. */
  speed: number;
  /** Phase offset so nothing pulses in lockstep. */
  phase: number;
}

/** Deterministic per mood: the same mood always gets the same starfield, so a
 *  retry looks like the same place rather than a reshuffle. */
function particles(seed: number, count: number): Particle[] {
  const rng = mulberry32(seed);
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: rng(),
      y: rng(),
      size: 0.4 + rng() * 0.6,
      speed: 0.01 + rng() * 0.04,
      phase: rng() * Math.PI * 2,
    });
  }
  return out;
}

export class Backdrop {
  #mood: Mood = 'sunny';
  #palette: MoodPalette;
  #near: Particle[] = particles(1, NEAR);
  #far: Particle[] = particles(2, FAR);
  #reducedMotion: boolean;
  #dark = false;

  constructor(palette: MoodPalette, mood: Mood, reducedMotion: boolean) {
    this.#palette = palette;
    this.#mood = mood;
    this.#reducedMotion = reducedMotion;
    this.setMood(mood);
  }

  setMood(mood: Mood): void {
    this.#mood = mood;
    // Seed from the mood name so each mood keeps its own arrangement.
    let h = 0;
    for (let i = 0; i < mood.length; i++) h = (h * 31 + mood.charCodeAt(i)) | 0;
    this.#near = particles(h ^ 0x9e37, NEAR);
    this.#far = particles(h ^ 0x85eb, FAR);
  }

  setPalette(palette: MoodPalette): void {
    this.#palette = palette;
  }

  setReducedMotion(on: boolean): void {
    this.#reducedMotion = on;
  }

  setDark(on: boolean): void {
    this.#dark = on;
  }

  /**
   * Draw the field gradient and its scenery.
   * `beatPhase` is 0..1 through the current beat, or null when no song is running —
   * it drives a gentle bloom so the music is visible with the sound off (§7a).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    beatPhase: number | null,
  ): void {
    const p = this.#palette;
    const t = this.#reducedMotion ? 0 : time;

    // ---- field gradient ----
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (this.#dark) {
      g.addColorStop(0, shade(p.field, 0.8));
      g.addColorStop(0.55, shade(p.deep, 0.72));
      g.addColorStop(1, shade(p.field, 0.9));
    } else {
      g.addColorStop(0, p.field);
      g.addColorStop(0.6, mix(p.field, '#ffffff', 0.4));
      // Not pure white: the hit line sits at 78% height, and a blown-out white
      // there is what let a pale note measure ~1.1:1 against its own background.
      // Keeping a tint of the mood colour holds the notes legible and looks better.
      g.addColorStop(1, mix(p.field, '#ffffff', 0.62));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // ---- beat bloom: a soft radial swell from behind the hit line ----
    if (beatPhase !== null && !this.#reducedMotion) {
      const swell = Math.pow(1 - beatPhase, 2.2);
      if (swell > 0.02) {
        const r = Math.max(w, h) * (0.35 + swell * 0.25);
        const bloom = ctx.createRadialGradient(w / 2, h * 0.78, 0, w / 2, h * 0.78, r);
        bloom.addColorStop(0, withAlpha(p.accent, 0.16 * swell));
        bloom.addColorStop(1, withAlpha(p.accent, 0));
        ctx.fillStyle = bloom;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // ---- scenery, far layer then near ----
    this.#layer(ctx, w, h, t, this.#far, 0.55, 0.28);
    this.#layer(ctx, w, h, t, this.#near, 1, 0.42);
  }

  /** One parallax depth. `scale` sizes it, `alpha` fades it back. */
  #layer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    list: Particle[],
    scale: number,
    alpha: number,
  ): void {
    const p = this.#palette;
    const unit = Math.min(w, h);
    ctx.save();
    for (const item of list) {
      // Everything drifts on a wrapped 0..1 axis, so the scene never runs out.
      const drift = (item.y + time * item.speed) % 1;
      const y = this.#mood === 'underwater' ? (1 - drift) * h : drift * h;
      const sway = this.#reducedMotion ? 0 : Math.sin(time * 0.6 + item.phase) * unit * 0.012;
      const x = item.x * w + sway;
      const size = item.size * unit * 0.035 * scale;
      ctx.globalAlpha = alpha * (this.#dark ? 0.55 : 0.75);
      this.#shape(ctx, x, y, size, item, time);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** The one thing that differs per mood: what a speck of scenery looks like. */
  #shape(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    item: Particle,
    time: number,
  ): void {
    const p = this.#palette;
    switch (this.#mood) {
      case 'underwater': {
        // Rising bubbles: a ring with a highlight, the same visual grammar as notes.
        ctx.strokeStyle = withAlpha('#ffffff', 0.8);
        ctx.lineWidth = Math.max(1, size * 0.12);
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = withAlpha('#ffffff', 0.35);
        ctx.beginPath();
        ctx.arc(x - size * 0.3, y - size * 0.3, size * 0.25, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'space': {
        // Stars that twinkle on their own phase, never in unison.
        const twinkle = this.#reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(time * 2 + item.phase);
        ctx.fillStyle = withAlpha('#ffffff', 0.5 + twinkle * 0.5);
        star(ctx, x, y, size * 0.9, 4);
        ctx.fill();
        break;
      }
      case 'jungle': {
        // Leaves: two arcs meeting at a point, rotated on their phase.
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(item.phase + (this.#reducedMotion ? 0 : time * 0.3));
        ctx.fillStyle = withAlpha(p.deep, 0.55);
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.quadraticCurveTo(size * 0.8, 0, 0, size);
        ctx.quadraticCurveTo(-size * 0.8, 0, 0, -size);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'disco': {
        // Soft light discs — the disco mood pulses, it never strobes (design doc §D).
        const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 1.6);
        glow.addColorStop(0, withAlpha(p.warm, 0.5));
        glow.addColorStop(1, withAlpha(p.warm, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, size * 1.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        // Sunny: warm motes with a soft halo.
        const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 1.4);
        glow.addColorStop(0, withAlpha('#ffffff', 0.85));
        glow.addColorStop(1, withAlpha(p.warm, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, size * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/** An n-pointed star path, centred at (x, y). */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points: number): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 === 0 ? r : r * 0.38;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Darken a `#rrggbb` colour by t (0..1 toward black). */
export function shade(hex: string, t: number): string {
  const { r, g, b } = rgb(hex);
  return `rgb(${Math.round(r * (1 - t))},${Math.round(g * (1 - t))},${Math.round(b * (1 - t))})`;
}

/** Blend two `#rrggbb` colours, t = 0 gives `a`, t = 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const ca = rgb(a);
  const cb = rgb(b);
  return `rgb(${Math.round(ca.r + (cb.r - ca.r) * t)},${Math.round(
    ca.g + (cb.g - ca.g) * t,
  )},${Math.round(ca.b + (cb.b - ca.b) * t)})`;
}

/**
 * Relative luminance and contrast ratio (WCAG). Kept here beside the colour maths
 * because the note palette is chosen against a measured number, not by eye: a white
 * bubble on a pastel field measured 1.09:1 and was effectively invisible (2026-08-14).
 */
export function luminance(hex: string): number {
  const { r, g, b } = rgb(hex);
  const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * The colour covering most of a note's face, and the field colour right behind it
 * at the hit line — the two the eye actually compares. `#drawBubble` builds its
 * radial gradient from these same expressions, and `notes.test.ts` holds the pair
 * to 3:1 for every mood in both themes.
 *
 * The bias flips with the theme: on a pale field the note is the DARK thing, on a
 * dark field it is the LIGHT one. Biasing both the same way sank dark-mode notes
 * to 2.2:1.
 */
export function noteBodyColor(palette: MoodPalette, dark: boolean): string {
  return dark ? mix(palette.accent, '#ffffff', 0.4) : mix(palette.accent, palette.deep, 0.8);
}

/**
 * The field colour behind the hit line, where notes are judged. The hit line sits
 * at 78% of the field height, between the gradient's 0.6 and 1.0 stops below — this
 * is that interpolated value, kept as one expression so the contrast test measures
 * the background a note is actually seen against.
 */
export function fieldAtHitLine(palette: MoodPalette, dark: boolean): string {
  return dark ? shade(palette.deep, 0.72) : mix(palette.field, '#ffffff', 0.5);
}

/** `#rrggbb` → `rgba(...)` at the given alpha. */
export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = rgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Parse `#rrggbb` or `rgb(r,g,b)` — `mix()` and `shade()` return the latter, and
 *  their output feeds back into `luminance()`, so both forms must round-trip. */
function rgb(color: string): { r: number; g: number; b: number } {
  if (color.startsWith('#')) {
    const n = parseInt(color.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const parts = color.match(/-?\d+(\.\d+)?/g);
  if (!parts || parts.length < 3) return { r: 0, g: 0, b: 0 };
  return { r: Number(parts[0]), g: Number(parts[1]), b: Number(parts[2]) };
}
