// The play field (design doc §9, §10): Canvas 2D, four lanes of translucent glass,
// notes as glossy bubbles with dark outlines, a glowing hit line that pulses with
// the beat. The view is a pure function of sim state + the audio clock — it holds
// no game rules, only transient effects (sparkles, ripples, pulses).

import type { Mood, MoodPalette } from '../data/songs';
import type { Hit, NoteState, PlayState } from '../sim/types';
import { Backdrop, mix, noteBodyColor, shade, withAlpha } from './backdrop';

const LANES = 4;
const LEAD_SECONDS = 1.8;
/** Count-in length, mirrored from the controller so the digits match the beats. */
const COUNTIN = 3.0;

/** A do-nothing state for the idle field behind the shelf. */
const EMPTY_STATE: PlayState = {
  chart: { notes: [], duration: 1 },
  notes: [],
  combo: 0,
  maxCombo: 0,
  score: 0,
  perfects: 0,
  goods: 0,
  misses: 0,
  stars: 0,
  finished: false,
};

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
  color: string;
}

interface Ripple {
  lane: number;
  born: number;
  life: number;
  strong: boolean;
}

/** A judgement word floating off the hit line: Perfect / Good / Almost. */
interface Judgement {
  lane: number;
  text: string;
  born: number;
  /** Signed timing error — negative rises above the line, positive sinks below. */
  delta: number;
  tone: 'perfect' | 'good' | 'miss';
}

/** A missed note's ghost, falling on past the line (design doc §8: legible, not punishing). */
interface Ghost {
  lane: number;
  y: number;
  born: number;
}

export class GameView {
  #canvas: HTMLCanvasElement;
  #ctx: CanvasRenderingContext2D;
  #palette: MoodPalette;
  #backdrop: Backdrop;
  #reducedMotion: boolean;
  #dark = false;
  #w = 0;
  #h = 0;
  #dpr = 1;
  #hitY = 0;
  #pxPerSec = 0;
  #sparkles: Sparkle[] = [];
  #ripples: Ripple[] = [];
  #judgements: Judgement[] = [];
  #ghosts: Ghost[] = [];
  #comboPop = 0;
  /** Milestone flourish (every 10) — decays like #comboPop but bigger. */
  #comboFlourish = 0;
  #lastCombo = 0;
  /** Per-lane hit flash strength, decays each frame. */
  #laneFlash = [0, 0, 0, 0];
  /** Song title, shown over the field for the first seconds of a run. */
  #title: string | null = null;
  /** Seconds per beat, for the beat-locked pulse. Null = no song running. */
  #beat: number | null = null;
  /** Labels for the judgement words — set by the controller from the strings table. */
  #labels: Record<Hit, string> = { perfect: 'Perfect', good: 'Good', miss: 'Almost' };

  constructor(canvas: HTMLCanvasElement, palette: MoodPalette, reducedMotion: boolean, mood: Mood = 'sunny') {
    this.#canvas = canvas;
    this.#palette = palette;
    this.#reducedMotion = reducedMotion;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    this.#ctx = ctx;
    this.#backdrop = new Backdrop(palette, mood, reducedMotion);
    this.resize();
  }

  setPalette(palette: MoodPalette, mood?: Mood): void {
    this.#palette = palette;
    this.#backdrop.setPalette(palette);
    if (mood) this.#backdrop.setMood(mood);
  }

  /** The judgement words, in the kid's language (design doc §11). */
  setLabels(labels: Record<Hit, string>): void {
    this.#labels = labels;
  }

  /** A song is starting: show its name, and lock the pulse to its beat. */
  announce(title: string | null, beat: number | null): void {
    this.#title = title;
    this.#beat = beat;
    this.#judgements = [];
    this.#ghosts = [];
    this.#lastCombo = 0;
  }

  setReducedMotion(on: boolean): void {
    this.#reducedMotion = on;
    this.#backdrop.setReducedMotion(on);
    if (on) {
      this.#sparkles = [];
      this.#ripples = [];
      this.#ghosts = [];
    }
  }

  /** Dark theme: the field gradient darkens with the palette, the HUD ink flips to light. */
  setDark(on: boolean): void {
    this.#dark = on;
    this.#backdrop.setDark(on);
  }

  resize(): void {
    const canvas = this.#canvas;
    this.#dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.#w = canvas.clientWidth;
    this.#h = canvas.clientHeight;
    canvas.width = Math.round(this.#w * this.#dpr);
    canvas.height = Math.round(this.#h * this.#dpr);
    this.#hitY = Math.round(this.#h * 0.78);
    this.#pxPerSec = (this.#hitY + 80) / LEAD_SECONDS;
  }

  /** A hit landed: pop the lane, throw sparkles, ring a ripple, name the judgement. */
  celebrate(lane: number, time: number, result: 'perfect' | 'good', delta = 0): void {
    this.#laneFlash[lane] = 1;
    this.#comboPop = 1;
    const strong = result === 'perfect';
    this.#ripples.push({ lane, born: time, life: strong ? 0.45 : 0.3, strong });
    this.#judgements.push({
      lane,
      text: this.#labels[result],
      born: time,
      delta,
      tone: result,
    });
    if (this.#reducedMotion) return;
    const palette = this.#palette;
    const laneX = this.#laneX(lane);
    const count = strong ? 16 : 9;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 130;
      this.#sparkles.push({
        x: laneX,
        y: this.#hitY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        born: time,
        life: 0.35 + Math.random() * 0.3,
        size: 1.5 + Math.random() * 3,
        color: Math.random() < 0.5 ? palette.warm : '#ffffff',
      });
    }
  }

  /** A tap with nothing in range: the lane sparkles, nobody is punished (play.ts). */
  nudge(lane: number, time: number): void {
    this.#laneFlash[lane] = Math.max(this.#laneFlash[lane] ?? 0, 0.7);
    if (this.#reducedMotion) return;
    const x = this.#laneX(lane);
    for (let i = 0; i < 5; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 30 + Math.random() * 60;
      this.#sparkles.push({
        x,
        y: this.#hitY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        born: time,
        life: 0.25 + Math.random() * 0.2,
        size: 1.5 + Math.random() * 2,
        color: '#ffffff',
      });
    }
  }

  /** A note went by unhit: it dims and falls on through the line, and the word shows. */
  mourn(lane: number, time: number): void {
    this.#laneFlash[lane] = Math.max(this.#laneFlash[lane] ?? 0, 0.4);
    this.#judgements.push({
      lane,
      text: this.#labels.miss,
      born: time,
      delta: 0.2, // a miss always reads as "late" — it fell past the line
      tone: 'miss',
    });
    if (!this.#reducedMotion) this.#ghosts.push({ lane, y: this.#hitY, born: time });
  }

  /** The idle field behind the shelf: lanes and hit line, no notes. */
  drawIdle(): void {
    this.draw(EMPTY_STATE, 0, null);
  }

  /**
   * Draw one frame. `time` is the song clock (negative during the count-in);
   * `countinPulse` 0..1 is the current count-in beat's pulse, or null when the
   * song has started.
   */
  draw(state: PlayState, time: number, countinPulse: number | null): void {
    const ctx = this.#ctx;
    ctx.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
    ctx.clearRect(0, 0, this.#w, this.#h);

    this.#backdrop.draw(ctx, this.#w, this.#h, time, this.#beatPhase(time));
    this.#drawLanes(ctx, state, time);
    this.#drawHitLine(ctx, time, countinPulse);

    // Notes
    for (const ns of state.notes) {
      const n = ns.note;
      const t = n.time;
      if (time < t - LEAD_SECONDS) continue;
      if (n.kind === 'hold') {
        if (time > n.end + 0.2) continue;
        this.#drawHold(ctx, ns, time);
      } else {
        if (time > t + 0.2) continue;
        this.#drawBubble(ctx, ns, time);
      }
    }

    this.#drawEffects(ctx, time);
    this.#drawCountin(ctx, time);
    this.#drawHud(ctx, state, time);
  }

  // ---- drawing ---------------------------------------------------------------

  /** 0..1 through the current beat, or null when no song is running. */
  #beatPhase(time: number): number | null {
    if (this.#beat === null || this.#beat <= 0 || time < 0) return null;
    return (time % this.#beat) / this.#beat;
  }

  #drawLanes(ctx: CanvasRenderingContext2D, state: PlayState, time: number): void {
    const w = this.#laneWidth();
    for (let lane = 0; lane < LANES; lane++) {
      // The lane's LEFT edge. #laneX() is its centre — passing that here drew every
      // lane half a width to the right of the notes falling in it, and ran the
      // fourth lane off the canvas (caught by pixel-sampling the field, 2026-08-14).
      const x = lane * w;
      const flash = this.#laneFlash[lane] ?? 0;

      // Glass: bright at the edges, clear down the middle, so each lane reads as a
      // rounded column rather than a flat band.
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, withAlpha('#ffffff', this.#dark ? 0.1 : 0.34));
      g.addColorStop(0.5, withAlpha('#ffffff', this.#dark ? 0.03 : 0.08));
      g.addColorStop(1, withAlpha('#ffffff', this.#dark ? 0.1 : 0.34));
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, w, this.#h);

      // The next note's lane lifts, so the eye knows where the next hit is coming.
      const upcoming = state.notes.find(
        (ns) =>
          ns.status === 'pending' &&
          ns.note.lane === lane &&
          ns.note.time - time < LEAD_SECONDS &&
          ns.note.time - time > 0,
      );
      if (upcoming) {
        const lift = ctx.createLinearGradient(0, this.#hitY - this.#h * 0.35, 0, this.#hitY);
        lift.addColorStop(0, withAlpha(this.#palette.accent, 0));
        lift.addColorStop(1, withAlpha(this.#palette.accent, this.#dark ? 0.16 : 0.12));
        ctx.fillStyle = lift;
        ctx.fillRect(x, this.#hitY - this.#h * 0.35, w, this.#h * 0.35);
      }

      if (flash > 0.01) {
        ctx.fillStyle = withAlpha('#ffffff', flash * (this.#dark ? 0.28 : 0.45));
        ctx.fillRect(x, 0, w, this.#h);
      }

      // Dividers on the true edges.
      ctx.strokeStyle = withAlpha('#ffffff', this.#dark ? 0.22 : 0.6);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 0.75, 0);
      ctx.lineTo(x + 0.75, this.#h);
      ctx.stroke();
    }
    // The final right edge, which the per-lane loop above never reaches.
    ctx.strokeStyle = withAlpha('#ffffff', this.#dark ? 0.22 : 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(this.#w - 0.75, 0);
    ctx.lineTo(this.#w - 0.75, this.#h);
    ctx.stroke();
  }

  #drawHitLine(ctx: CanvasRenderingContext2D, time: number, countinPulse: number | null): void {
    const palette = this.#palette;
    const y = this.#hitY;
    // Locked to the song's beat when there is one, so the line is the clock a kid
    // can watch (design doc §13, tip 1) rather than a free-running sine.
    const phase = this.#beatPhase(time);
    const beatPulse = phase === null ? 0.5 + 0.5 * Math.sin(time * Math.PI * 2) : Math.pow(1 - phase, 2);
    const pulse = countinPulse !== null ? countinPulse : beatPulse;
    const glow = 0.55 + pulse * 0.45;

    // A soft shelf of light under the line grounds it against the field.
    const halo = ctx.createLinearGradient(0, y - 26, 0, y + 26);
    halo.addColorStop(0, withAlpha(palette.accent, 0));
    halo.addColorStop(0.5, withAlpha(palette.accent, 0.18 * glow));
    halo.addColorStop(1, withAlpha(palette.accent, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, y - 26, this.#w, 52);

    ctx.save();
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 18 * glow;
    const g = ctx.createLinearGradient(0, y - 3, 0, y + 3);
    g.addColorStop(0, withAlpha('#ffffff', 0.9));
    g.addColorStop(0.5, palette.accent);
    g.addColorStop(1, withAlpha('#ffffff', 0.9));
    ctx.fillStyle = g;
    ctx.globalAlpha = glow;
    ctx.fillRect(0, y - 2.5, this.#w, 5);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  #drawBubble(ctx: CanvasRenderingContext2D, ns: NoteState, time: number): void {
    const n = ns.note;
    if (n.kind !== 'tap') return;
    const y = this.#yFor(n.time, time);
    const laneX = this.#laneX(n.lane);
    const r = Math.min(26, this.#laneWidth() * 0.32);
    const approaching = Math.abs(n.time - time) < 0.16;
    const gone = ns.status === 'missed';
    const outline = this.#dark ? '#04121c' : this.#palette.deep;
    const p = this.#palette;

    ctx.save();
    ctx.globalAlpha = gone ? 0.22 : 1;

    // Trail: a short comet tail so fast notes read as moving, not teleporting.
    if (!this.#reducedMotion && !gone) {
      const tail = ctx.createLinearGradient(0, y - r * 2.6, 0, y);
      tail.addColorStop(0, withAlpha(p.accent, 0));
      tail.addColorStop(1, withAlpha(p.accent, 0.3));
      ctx.fillStyle = tail;
      ctx.fillRect(laneX - r * 0.5, y - r * 2.6, r, r * 2.6);
    }

    // The bubble itself. A WHITE fill on a pale pastel field measured 1.09:1 against
    // its background (2026-08-14) — effectively invisible, with only the outline
    // carrying it. Filling with the mood's accent, light at the top and deep at the
    // bottom, gives the note its own value while keeping the glossy read.
    // Weighted toward the palette's `deep` end: the field behind the hit line is
    // near-white, so a note that is mostly accent-plus-white measures ~1.4:1 against
    // it and still reads as a pale blob. Deep at the rim with only a small light
    // core keeps the glossy sphere look while giving the note real value.
    const body = ctx.createRadialGradient(laneX - r * 0.3, y - r * 0.35, r * 0.05, laneX, y, r);
    // The 0.6/0.7 stop covers most of the note's face, so it IS the colour the eye
    // compares with the field — `noteBodyColor()` returns exactly that, and
    // notes.test.ts holds it to 3:1 per mood per theme. Take it from the helper
    // rather than repeating the expression, or the test stops describing the pixels.
    const face = noteBodyColor(p, this.#dark);
    if (this.#dark) {
      // On a dark field the note must be the LIGHT thing — biasing it toward `deep`
      // like the light theme does drops it to ~2.2:1 against its own background.
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.25, mix(p.accent, '#ffffff', 0.72));
      body.addColorStop(0.7, face);
      body.addColorStop(1, p.accent);
    } else {
      body.addColorStop(0, mix(p.accent, '#ffffff', 0.45));
      body.addColorStop(0.18, mix(p.accent, p.deep, 0.15));
      body.addColorStop(0.6, face);
      body.addColorStop(1, p.deep);
    }
    ctx.fillStyle = body;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(laneX, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Specular highlight — the Frutiger Aero gloss.
    ctx.fillStyle = withAlpha('#ffffff', 0.92);
    ctx.beginPath();
    ctx.ellipse(laneX - r * 0.28, y - r * 0.38, r * 0.3, r * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();

    if (approaching) {
      ctx.strokeStyle = withAlpha('#ffffff', 0.95);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(laneX, y, r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawHold(ctx: CanvasRenderingContext2D, ns: NoteState, time: number): void {
    const n = ns.note;
    if (n.kind !== 'hold') return;
    const laneX = this.#laneX(n.lane);
    const w = Math.min(52, this.#laneWidth() * 0.6);
    const startY = this.#yFor(n.time, time);
    const endY = this.#yFor(n.end, time);
    const held = ns.status === 'hit';
    const missed = ns.status === 'missed';
    const top = Math.min(startY, endY);
    const height = Math.max(10, Math.abs(endY - startY) + 16);
    const p = this.#palette;

    ctx.save();
    ctx.globalAlpha = missed ? 0.22 : 1;

    // The tube: a glass column filled with the mood colour, brighter while held.
    const body = ctx.createLinearGradient(laneX - w / 2, 0, laneX + w / 2, 0);
    if (held) {
      body.addColorStop(0, mix(p.accent, '#ffffff', 0.55));
      body.addColorStop(0.5, mix(p.warm, '#ffffff', 0.25));
      body.addColorStop(1, mix(p.accent, '#ffffff', 0.55));
    } else {
      body.addColorStop(0, mix(p.accent, '#ffffff', 0.7));
      body.addColorStop(0.5, p.accent);
      body.addColorStop(1, mix(p.accent, p.deep, 0.5));
    }
    ctx.fillStyle = body;
    ctx.strokeStyle = this.#dark ? '#04121c' : p.deep;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(laneX - w / 2, top - 8, w, height, 12);
    ctx.fill();
    ctx.stroke();

    // A shimmer travels up the tube while it is being held — visible proof the
    // press is registering, which is the whole feedback a hold can give.
    if (held && !this.#reducedMotion) {
      const shimmerY = top - 8 + (1 - ((time * 1.6) % 1)) * height;
      const shimmer = ctx.createLinearGradient(0, shimmerY - 18, 0, shimmerY + 18);
      shimmer.addColorStop(0, withAlpha('#ffffff', 0));
      shimmer.addColorStop(0.5, withAlpha('#ffffff', 0.75));
      shimmer.addColorStop(1, withAlpha('#ffffff', 0));
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(laneX - w / 2, top - 8, w, height, 12);
      ctx.clip();
      ctx.fillStyle = shimmer;
      ctx.fillRect(laneX - w / 2, shimmerY - 18, w, 36);
      ctx.restore();
    }

    // A hold broken early snaps: a jagged break where the finger came off, so the
    // one penalty in the game is legible (design doc §8).
    if (missed) {
      ctx.strokeStyle = this.#dark ? '#ffd7e6' : p.deep;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      const breakY = Math.max(top, Math.min(this.#hitY, top + height * 0.5));
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const bx = laneX - w / 2 + (w / 4) * i;
        const by = breakY + (i % 2 === 0 ? -5 : 5);
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }

    // The head cap.
    ctx.globalAlpha = missed ? 0.22 : 1;
    ctx.fillStyle = withAlpha('#ffffff', 0.9);
    ctx.beginPath();
    ctx.arc(laneX, top + 8, w * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** The 3-2-1 count-in, one digit per beat (design doc §3). */
  #drawCountin(ctx: CanvasRenderingContext2D, time: number): void {
    if (time >= 0 || time < -COUNTIN) return;
    const remaining = -time; // 3 → 0
    const digit = Math.ceil(remaining / (COUNTIN / 3));
    if (digit < 1 || digit > 3) return;
    // 0..1 through this digit's own beat, so it pops in and eases out.
    const within = 1 - ((remaining / (COUNTIN / 3)) % 1);
    const scale = 0.7 + Math.pow(1 - within, 2) * 0.5;
    const alpha = Math.sin(Math.min(1, within * 1.6) * Math.PI * 0.9);

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(this.#w / 2, this.#hitY - this.#h * 0.22);
    ctx.scale(scale, scale);
    ctx.font = `900 ${Math.round(Math.min(this.#w, this.#h) * 0.26)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = this.#dark ? '#04121c' : '#ffffff';
    ctx.strokeText(String(digit), 0, 0);
    ctx.fillStyle = this.#dark ? mix(this.#palette.accent, '#ffffff', 0.5) : this.#palette.deep;
    ctx.fillText(String(digit), 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  #drawHud(ctx: CanvasRenderingContext2D, state: PlayState, time: number): void {
    const palette = this.#palette;
    const ink = this.#dark ? '#e6f4ff' : palette.deep;
    const halo = this.#dark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.92)';

    // Combo — big, above the hit line, pops on hit, flourishes every 10.
    if (state.combo >= 2) {
      const pop = this.#comboPop;
      const flourish = this.#comboFlourish;
      const size = 30 + pop * 8 + flourish * 16;
      ctx.save();
      ctx.font = `800 ${size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = halo;
      ctx.shadowBlur = 12;
      ctx.fillStyle = flourish > 0.05 ? mix(ink, palette.warm, flourish) : ink;
      ctx.fillText(String(state.combo), this.#w * 0.5, this.#hitY - 56);
      ctx.restore();
    }

    // Score — top right.
    ctx.save();
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.shadowColor = halo;
    ctx.shadowBlur = 8;
    ctx.fillStyle = ink;
    ctx.fillText(String(state.score), this.#w - 16, 14);
    ctx.restore();

    // Song title — present for the first seconds, then out of the way.
    if (this.#title && time > -COUNTIN && time < 4) {
      const fade = time < 3 ? 1 : 1 - (time - 3);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade)) * 0.9;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.shadowColor = halo;
      ctx.shadowBlur = 10;
      ctx.fillStyle = ink;
      ctx.fillText(this.#title, this.#w / 2, 18);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // Progress bar — a slim line under the hit line.
    const frac = state.chart.duration > 0 ? Math.min(1, Math.max(0, time / state.chart.duration)) : 0;
    ctx.fillStyle = withAlpha('#ffffff', 0.6);
    ctx.fillRect(0, this.#hitY + 8, this.#w, 4);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, this.#hitY + 8, this.#w * frac, 4);
  }

  #drawEffects(ctx: CanvasRenderingContext2D, time: number): void {
    // Lane flashes decay.
    for (let i = 0; i < LANES; i++) {
      this.#laneFlash[i] = (this.#laneFlash[i] ?? 0) * 0.86;
    }
    this.#comboPop *= 0.8;
    this.#comboFlourish *= 0.92;

    this.#drawJudgements(ctx, time);

    if (this.#reducedMotion) {
      // Soft glow instead of particles (design doc §D).
      ctx.save();
      for (const r of this.#ripples) {
        const age = (time - r.born) / r.life;
        if (age > 1) continue;
        const x = this.#laneX(r.lane);
        const radius = 20 + age * 90;
        ctx.globalAlpha = (1 - age) * 0.35;
        ctx.strokeStyle = this.#palette.warm;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, this.#hitY, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      this.#ripples = this.#ripples.filter((r) => time - r.born < r.life);
      return;
    }

    // Ripples.
    ctx.save();
    for (const r of this.#ripples) {
      const age = (time - r.born) / r.life;
      if (age > 1) continue;
      const x = this.#laneX(r.lane);
      const radius = 12 + age * 110;
      ctx.globalAlpha = (1 - age) * 0.4;
      ctx.strokeStyle = r.strong ? this.#palette.warm : '#ffffff';
      ctx.lineWidth = r.strong ? 5 : 4;
      ctx.beginPath();
      ctx.arc(x, this.#hitY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    this.#ripples = this.#ripples.filter((r) => time - r.born < r.life);

    // Missed-note ghosts: they keep falling past the line and fade out, so a miss
    // leaves a mark where the note actually was, not just a lane flash.
    ctx.save();
    for (const g of this.#ghosts) {
      const age = (time - g.born) / 0.5;
      if (age > 1) continue;
      const x = this.#laneX(g.lane);
      const y = g.y + age * 70;
      const r = Math.min(26, this.#laneWidth() * 0.32) * (1 - age * 0.35);
      ctx.globalAlpha = (1 - age) * 0.5;
      ctx.strokeStyle = this.#dark ? '#9fb4c4' : '#7d95a6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    this.#ghosts = this.#ghosts.filter((g) => time - g.born < 0.5);

    // Sparkles.
    ctx.save();
    for (const s of this.#sparkles) {
      const age = (time - s.born) / s.life;
      if (age > 1) continue;
      const x = s.x + s.vx * age;
      const y = s.y + s.vy * age + 90 * age * age;
      ctx.globalAlpha = (1 - age) * 0.9;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y, s.size * (1 - age * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    this.#sparkles = this.#sparkles.filter((s) => time - s.born < s.life);
  }

  /**
   * The judgement word. Early hits rise ABOVE the hit line, late ones sink BELOW it
   * (design doc §7a) — that placement is the whole point: a kid reads "I was early"
   * from where the word appeared, without anyone explaining it.
   */
  #drawJudgements(ctx: CanvasRenderingContext2D, time: number): void {
    const LIFE = 0.6;
    const p = this.#palette;
    ctx.save();
    for (const j of this.#judgements) {
      const age = (time - j.born) / LIFE;
      if (age > 1) continue;
      const early = j.delta < 0;
      const x = this.#laneX(j.lane);
      // Start off the line on the side that tells the truth, then drift further.
      const offset = (early ? -1 : 1) * (30 + age * 26);
      const y = this.#hitY + offset;
      const colour =
        j.tone === 'perfect' ? p.warm : j.tone === 'good' ? mix(p.accent, '#ffffff', 0.25) : '#8fa3b3';
      ctx.globalAlpha = (1 - age) * 0.95;
      ctx.font = `900 ${j.tone === 'perfect' ? 22 : 19}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = this.#dark ? 'rgba(4,18,28,0.85)' : 'rgba(255,255,255,0.95)';
      ctx.strokeText(j.text, x, y);
      ctx.fillStyle = colour;
      ctx.fillText(j.text, x, y);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    this.#judgements = this.#judgements.filter((j) => time - j.born < LIFE);
  }

  /** Called by the controller each frame so the combo milestone can flourish. */
  noteCombo(combo: number): void {
    if (combo > this.#lastCombo && combo % 10 === 0) this.#comboFlourish = 1;
    this.#lastCombo = combo;
  }

  #laneX(lane: number): number {
    return this.#laneWidth() * (lane + 0.5);
  }

  #laneWidth(): number {
    return this.#w / LANES;
  }

  #yFor(noteTime: number, now: number): number {
    return this.#hitY - (noteTime - now) * this.#pxPerSec;
  }
}

export { shade };
