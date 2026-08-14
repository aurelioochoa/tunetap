// The audio engine (design doc §9): every sound is synthesized at runtime — the 20
// songs included — so there is nothing to license. The song plays through scheduled
// oscillator/noise voices routed through a song bus; game time is the AudioContext
// clock minus the song's start offset, so hit windows are sample-accurate and never
// drift (design doc §12).
//
// Audio is gated on the first user interaction (`ensure()`): browsers block autoplay,
// and the game only ever starts a song because a kid tapped something.

import type { Composition } from '../sim/compose';
import { createSpace, midiToFreq, playNote, type Instrument } from './instruments';

type Voice =
  | { type: 'note'; instrument: Instrument; midi: number; dur: number; gain: number; pan: number }
  | { type: 'drum'; drum: 'kick' | 'hat' | 'clap' };

export interface SongHandle {
  /** AudioContext time at which song time 0 begins — game time = now − this. */
  startCtxTime: number;
  /** Stop the song and free its bus. Safe to call twice. */
  stop(): void;
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  #songBus: GainNode | null = null;
  /** The current song's delay send, or null when the song wants none. */
  #space: GainNode | null = null;
  #spaceAmount = 0;
  #noise: AudioBuffer | null = null;
  #muted = false;

  /** Create the context on the first user gesture. Idempotent. */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.#master = ctx.createGain();
      this.#master.gain.value = this.#muted ? 0 : 1;
      this.#master.connect(ctx.destination);
    } catch {
      this.ctx = null; // no audio is acceptable — the game is playable silent
    }
  }

  /** The game clock: AudioContext time, or 0 before the first gesture. */
  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (this.#master) this.#master.gain.value = muted ? 0 : 1;
  }

  isMuted(): boolean {
    return this.#muted;
  }

  /** Pause = suspend the whole context: currentTime freezes, so timing survives. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /**
   * Schedule a song. `countin` seconds of silence precede song time 0, so the game
   * can show a count-in pulse before the first beat (design doc §3). The returned
   * handle's `startCtxTime` is the AudioContext time of song time 0.
   */
  playComposition(comp: Composition, countin = 0): SongHandle {
    const ctx = this.ctx;
    if (!ctx || !this.#master) return { startCtxTime: 0, stop: () => undefined };

    this.stopSong();
    const bus = ctx.createGain();
    bus.connect(this.#master);
    this.#songBus = bus;

    // One delay line per song, shared by every voice that asks for it — a nocturne
    // gets air around it, a chiptune stays dry. Built here so it dies with the bus.
    const space = comp.voicing.space > 0 ? createSpace(ctx, bus) : null;
    this.#space = space;
    this.#spaceAmount = comp.voicing.space;

    const at = ctx.currentTime + 0.12 + countin;
    const startCtxTime = at;
    const v = comp.voicing;
    const voices: Voice[] = comp.events.map((e) => {
      switch (e.kind) {
        case 'melody':
          // The melody is the part a kid plays, so it sits loudest and centre.
          return { type: 'note', instrument: v.melody, midi: e.midi, dur: e.dur, gain: 1, pan: 0 };
        case 'harmony':
          return {
            type: 'note',
            instrument: e.instrument ?? v.harmony,
            midi: e.midi,
            dur: e.dur,
            gain: e.gain ?? 0.4,
            pan: e.pan ?? -0.2,
          };
        case 'bass':
          return { type: 'note', instrument: v.bass, midi: e.midi, dur: e.dur, gain: 0.9, pan: 0 };
        default:
          return { type: 'drum', drum: e.drum };
      }
    });

    // A tiny ring of scheduled events: no event is more than 1.2 s ahead of the clock,
    // so a mid-song `stop()` never leaves a far-future note ringing on a dead bus.
    //
    // Driven by setInterval, NOT requestAnimationFrame: a hidden tab stops rAF while
    // ctx.currentTime keeps running, so on return the loop would hand Web Audio a pile
    // of `when` values already in the past — and Web Audio fires those immediately,
    // i.e. several seconds of song in one instant. Timers are throttled in a hidden
    // tab but never stop, and the past-due guard below covers whatever they miss.
    let i = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const stopScheduler = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const scheduler = () => {
      if (!this.#songBus || this.#songBus !== bus) {
        stopScheduler();
        return;
      }
      const now = ctx.currentTime;
      const horizon = now + 1.2;
      while (i < voices.length && at + comp.events[i]!.time < horizon) {
        const when = at + comp.events[i]!.time;
        // Past due: the tab was hidden or the main thread stalled. Drop the voice
        // rather than scheduling it behind the clock — a dropped note is silence,
        // a late one is a burst.
        if (when >= now) this.scheduleVoice(bus, voices[i]!, when);
        i++;
      }
      if (i >= voices.length) stopScheduler();
    };
    scheduler();
    if (i < voices.length) timer = setInterval(scheduler, 250);

    return {
      startCtxTime,
      stop: () => {
        stopScheduler();
        if (this.#songBus === bus) this.stopSong();
      },
    };
  }

  /** Cut the current song. Scheduled-but-future voices die with the bus. */
  stopSong(): void {
    if (this.#songBus) {
      try {
        this.#songBus.disconnect();
      } catch {
        /* already gone */
      }
      this.#songBus = null;
    }
    // The delay hangs off the bus, so it is already silent — but drop the reference
    // so the next song's notes can never send into the dead one.
    this.#space = null;
    this.#spaceAmount = 0;
  }

  /**
   * Play an uploaded song (Phase 3): a decoded AudioBuffer through the song bus,
   * with the same count-in and start offset as a composition, so the game clock
   * (audioContext.currentTime − startCtxTime) needs no special-casing.
   */
  playBuffer(buffer: AudioBuffer, countin = 0): SongHandle {
    const ctx = this.ctx;
    if (!ctx || !this.#master) return { startCtxTime: 0, stop: () => undefined };

    this.stopSong();
    const bus = ctx.createGain();
    bus.connect(this.#master);
    this.#songBus = bus;

    const at = ctx.currentTime + 0.12 + countin;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(bus);
    src.start(at);

    return {
      startCtxTime: at,
      stop: () => {
        if (this.#songBus === bus) this.stopSong();
      },
    };
  }

  /** The hit blip: pitch rises with the combo, so playing clean audibly climbs. */
  playHitBlip(combo: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.#master) return;
    const f = 660 * Math.pow(2, Math.min(combo, 24) / 24);
    const t = ctx.currentTime;
    this.tone(this.#master, f, t, 0.14, 0.05, 'square');
    this.tone(this.#master, f * 2, t, 0.1, 0.025, 'sine');
  }

  /** The soft miss tone — an outcome, not a punishment (design doc §8). */
  playMiss(): void {
    const ctx = this.ctx;
    if (!ctx || !this.#master) return;
    this.tone(this.#master, 220, ctx.currentTime, 0.3, 0.05, 'triangle');
  }

  /** Short UI tick for buttons. */
  playUi(): void {
    const ctx = this.ctx;
    if (!ctx || !this.#master) return;
    this.tone(this.#master, 990, ctx.currentTime, 0.07, 0.04, 'sine');
  }

  // ---- voices ----------------------------------------------------------------

  private scheduleVoice(bus: GainNode, voice: Voice, when: number): void {
    if (voice.type === 'note') {
      playNote(this.ctx!, bus, this.#space, voice.instrument, voice.midi, when, voice.dur, {
        gain: voice.gain,
        pan: voice.pan,
        send: this.#spaceAmount,
      });
      return;
    }
    if (voice.drum === 'kick') {
      this.kick(bus, when);
    } else if (voice.drum === 'hat') {
      this.hat(bus, when, 0.05, 0.06);
    } else {
      this.clap(bus, when);
    }
  }

  /** One oscillator with an exponential decay envelope. Used by the UI blips only —
   *  musical notes go through `playNote()` in instruments.ts, which has a real ADSR. */
  private tone(
    bus: GainNode,
    freq: number,
    when: number,
    dur: number,
    peak: number,
    shape: OscillatorType,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shape;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(peak, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private kick(bus: GainNode, when: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);
    gain.gain.setValueAtTime(0.5, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(when);
    osc.stop(when + 0.18);
  }

  private hat(bus: GainNode, when: number, dur: number, peak: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const noise = this.noiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(when);
    src.stop(when + dur + 0.02);
  }

  private clap(bus: GainNode, when: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [offset, peak] of [
      [0, 0.35],
      [0.01, 0.3],
    ] as const) {
      const noise = this.noiseBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1500;
      filter.Q.value = 1.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(peak, when + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + offset + 0.09);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      src.start(when + offset);
      src.stop(when + offset + 0.12);
    }
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.#noise) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.#noise = buffer;
    }
    return this.#noise;
  }
}

/** The instance the game uses. */
export const audio = new AudioEngine();