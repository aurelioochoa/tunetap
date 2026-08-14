// Instrument voices (design doc §9: every sound synthesized at runtime, zero asset
// files). Each voice is a small oscillator/filter graph with a real ADSR envelope.
//
// Why ADSR rather than the original `setValueAtTime(peak) → exponentialRamp(0)`:
// a gain that jumps straight to full amplitude puts a step discontinuity in the
// waveform, which is a click. Every note used to start with one. A 5–20 ms attack
// removes the click and is also what makes a piano sound struck and a string
// section sound bowed — the attack IS the instrument, far more than the waveform.
//
// The palette is chosen to span the eras the shelf covers: harpsichord (Baroque),
// fortepiano (Classical), a warmer piano and strings (Romantic), plus the music-box
// and chip voices the original songs use.

export type Instrument =
  | 'piano'
  | 'harpsichord'
  | 'strings'
  | 'musicBox'
  | 'pluck'
  | 'bass'
  | 'reed';

export interface VoiceOptions {
  /** Peak gain before the envelope, 0..1. */
  gain?: number;
  /** Stereo placement, -1..1. Spreading parts stops them masking each other. */
  pan?: number;
  /** How much goes to the shared delay send, 0..1. */
  send?: number;
}

interface Adsr {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

interface Spec {
  /** Oscillators stacked per note: waveform, relative pitch, relative level. */
  partials: { type: OscillatorType; ratio: number; level: number; detune?: number }[];
  env: Adsr;
  filter?: { type: BiquadFilterType; from: number; to: number; q: number };
  /** Level trim so instruments sit together without a mixer. */
  trim: number;
  /** Slow pitch wobble, in cents — strings and reeds only. */
  vibrato?: { cents: number; hz: number };
}

/**
 * The instrument table. Every value here was tuned by ear against the others; the
 * one rule is that no voice may peak above `trim` 0.5, because up to four notes can
 * sound at once and Web Audio clips hard above 1.0 on the master bus.
 */
const SPECS: Record<Instrument, Spec> = {
  // Struck string: bright attack, long tail, low partials detuned a touch so the
  // note beats slightly the way three real piano strings do.
  piano: {
    partials: [
      { type: 'triangle', ratio: 1, level: 1 },
      { type: 'sine', ratio: 2, level: 0.34 },
      { type: 'sine', ratio: 3, level: 0.12 },
      { type: 'triangle', ratio: 1, level: 0.5, detune: 6 },
    ],
    env: { attack: 0.006, decay: 0.5, sustain: 0.28, release: 0.5 },
    filter: { type: 'lowpass', from: 5200, to: 900, q: 0.7 },
    trim: 0.36,
  },
  // Plucked quill: no dynamics, fast decay, buzzy upper partials. The give-away
  // Baroque sound, and the reason a harpsichord cannot play loud and soft.
  harpsichord: {
    partials: [
      { type: 'sawtooth', ratio: 1, level: 0.8 },
      { type: 'square', ratio: 2, level: 0.18 },
      { type: 'sawtooth', ratio: 1, level: 0.4, detune: -8 },
    ],
    env: { attack: 0.003, decay: 0.34, sustain: 0.1, release: 0.22 },
    filter: { type: 'bandpass', from: 2400, to: 1500, q: 1.1 },
    trim: 0.3,
  },
  // Bowed: slow in, slow out, a little vibrato. Never use for fast passages —
  // the attack alone eats 90 ms.
  strings: {
    partials: [
      { type: 'sawtooth', ratio: 1, level: 0.7 },
      { type: 'sawtooth', ratio: 1, level: 0.5, detune: 9 },
      { type: 'sine', ratio: 2, level: 0.2 },
    ],
    env: { attack: 0.09, decay: 0.25, sustain: 0.75, release: 0.35 },
    filter: { type: 'lowpass', from: 2600, to: 1700, q: 0.6 },
    trim: 0.26,
    vibrato: { cents: 7, hz: 5.2 },
  },
  // Glassy and pure: a sine with a bell-like octave, fast decay, no sustain.
  musicBox: {
    partials: [
      { type: 'sine', ratio: 1, level: 1 },
      { type: 'sine', ratio: 3.01, level: 0.16 },
      { type: 'sine', ratio: 5.02, level: 0.06 },
    ],
    env: { attack: 0.004, decay: 0.6, sustain: 0.04, release: 0.5 },
    filter: { type: 'lowpass', from: 6000, to: 2200, q: 0.5 },
    trim: 0.4,
  },
  // Short and percussive, for busy passages where piano would smear.
  pluck: {
    partials: [
      { type: 'triangle', ratio: 1, level: 1 },
      { type: 'square', ratio: 2, level: 0.1 },
    ],
    env: { attack: 0.004, decay: 0.22, sustain: 0.06, release: 0.18 },
    filter: { type: 'lowpass', from: 3800, to: 800, q: 0.8 },
    trim: 0.34,
  },
  // Round and dark; carries the bottom without muddying the melody.
  bass: {
    partials: [
      { type: 'triangle', ratio: 1, level: 1 },
      { type: 'sine', ratio: 0.5, level: 0.45 },
    ],
    env: { attack: 0.012, decay: 0.3, sustain: 0.5, release: 0.28 },
    filter: { type: 'lowpass', from: 900, to: 320, q: 0.9 },
    trim: 0.42,
  },
  // Nasal and sustained — the woodwind colour for the Baroque/Classical middle.
  reed: {
    partials: [
      { type: 'square', ratio: 1, level: 0.55 },
      { type: 'sawtooth', ratio: 1, level: 0.3, detune: 5 },
      { type: 'sine', ratio: 2, level: 0.15 },
    ],
    env: { attack: 0.05, decay: 0.2, sustain: 0.68, release: 0.25 },
    filter: { type: 'lowpass', from: 3000, to: 1400, q: 1.4 },
    trim: 0.24,
    vibrato: { cents: 5, hz: 4.6 },
  },
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Schedule one note. Returns nothing — the graph tears itself down when the
 * oscillators stop, so there is no bookkeeping and nothing to leak.
 *
 * `dur` is the *held* time; the release tail plays on past it, which is why a
 * staccato passage still sounds connected rather than chopped.
 */
export function playNote(
  ctx: AudioContext,
  destination: AudioNode,
  delaySend: AudioNode | null,
  instrument: Instrument,
  midi: number,
  when: number,
  dur: number,
  options: VoiceOptions = {},
): void {
  const spec = SPECS[instrument];
  const freq = midiToFreq(midi);
  const peak = (options.gain ?? 1) * spec.trim;
  const held = Math.max(0.05, dur);

  // One gain for the whole note's envelope, one filter, N oscillators into it.
  const amp = ctx.createGain();
  amp.gain.value = 0;

  let node: AudioNode = amp;
  if (spec.filter) {
    const filter = ctx.createBiquadFilter();
    filter.type = spec.filter.type;
    filter.Q.value = spec.filter.q;
    // The filter opens on the attack and closes as the note decays — this is what
    // makes a struck note sound bright at the start and mellow as it rings out.
    // Track the pitch so high notes are not dulled by a fixed cutoff.
    const track = Math.min(2.2, Math.max(0.6, freq / 330));
    filter.frequency.setValueAtTime(spec.filter.from * track, when);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(120, spec.filter.to * track),
      when + spec.env.attack + spec.env.decay,
    );
    amp.connect(filter);
    node = filter;
  }

  const out = ctx.createGain();
  out.gain.value = 1;
  node.connect(out);

  if (options.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, options.pan));
    out.connect(panner);
    panner.connect(destination);
    if (delaySend && options.send) {
      const send = ctx.createGain();
      send.gain.value = options.send;
      panner.connect(send);
      send.connect(delaySend);
    }
  } else {
    out.connect(destination);
    if (delaySend && options.send) {
      const send = ctx.createGain();
      send.gain.value = options.send;
      out.connect(send);
      send.connect(delaySend);
    }
  }

  // ---- ADSR ----
  const { attack, decay, sustain, release } = spec.env;
  const t0 = when;
  const sustainLevel = Math.max(0.0001, peak * sustain);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(peak, t0 + attack);
  amp.gain.exponentialRampToValueAtTime(sustainLevel, t0 + attack + decay);
  // Hold at the sustain level until the note is let go, then release.
  const off = Math.max(t0 + attack + decay, t0 + held);
  amp.gain.setValueAtTime(sustainLevel, off);
  amp.gain.exponentialRampToValueAtTime(0.0001, off + release);

  const stopAt = off + release + 0.03;

  // ---- oscillators ----
  let vibratoOsc: OscillatorNode | null = null;
  let vibratoGain: GainNode | null = null;
  if (spec.vibrato) {
    vibratoOsc = ctx.createOscillator();
    vibratoOsc.frequency.value = spec.vibrato.hz;
    vibratoGain = ctx.createGain();
    vibratoGain.gain.value = spec.vibrato.cents;
    vibratoOsc.connect(vibratoGain);
    vibratoOsc.start(t0);
    vibratoOsc.stop(stopAt);
  }

  for (const partial of spec.partials) {
    const osc = ctx.createOscillator();
    osc.type = partial.type;
    osc.frequency.value = freq * partial.ratio;
    if (partial.detune) osc.detune.value = partial.detune;
    if (vibratoGain) vibratoGain.connect(osc.detune);

    const level = ctx.createGain();
    level.gain.value = partial.level;
    osc.connect(level);
    level.connect(amp);
    osc.start(t0);
    osc.stop(stopAt);
  }
}

/**
 * A shared delay line, built once per song bus. Two short taps with feedback read
 * as room rather than as an echo, and cost three nodes instead of a convolver and
 * an impulse response file (which would be an asset, which we do not ship).
 */
export function createSpace(ctx: AudioContext, destination: AudioNode): GainNode {
  const input = ctx.createGain();
  input.gain.value = 1;

  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.14;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;
  const level = ctx.createGain();
  level.gain.value = 0.5;

  input.connect(delay);
  delay.connect(tone);
  tone.connect(feedback);
  feedback.connect(delay);
  tone.connect(level);
  level.connect(destination);

  return input;
}
