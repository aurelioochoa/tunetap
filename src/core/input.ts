// Input (design doc §10): touch and keyboard are both complete from the first commit.
// Lanes are tapped with a finger/thumb (multi-touch tracked per pointer) or with the
// D F J K home-row keys / arrow keys. Pause, mute and the shelf are one key away.

import type { Lane } from '../sim/types';

export const KEY_TO_LANE: Record<string, Lane> = {
  d: 0,
  f: 1,
  j: 2,
  k: 3,
  arrowleft: 0,
  arrowdown: 1,
  arrowup: 2,
  arrowright: 3,
};

export interface InputHandlers {
  onTap(lane: Lane): void;
  onRelease(lane: Lane): void;
  onPause(): void;
  onMute(): void;
  /** ESC on a menu screen. The controller decides where "back" goes from there —
   *  input has no idea which screen is showing (design doc §10: ESC is back). */
  onBack(): void;
}

const PAUSE_KEYS = new Set(['p']);
const BACK_KEYS = new Set(['escape']);
const MUTE_KEYS = new Set(['m']);

export class InputManager {
  #handlers: InputHandlers;
  #canvas: HTMLCanvasElement | null = null;
  /** pointerId → lane, so two thumbs on two lanes don't fight. */
  #pointers = new Map<number, Lane>();
  #onPointerDown = (e: PointerEvent) => this.pointerDown(e);
  #onPointerUp = (e: PointerEvent) => this.pointerUp(e);
  #onPointerCancel = (e: PointerEvent) => this.pointerUp(e);
  #onKeyDown = (e: KeyboardEvent) => this.keyDown(e);
  #onKeyUp = (e: KeyboardEvent) => this.keyUp(e);

  constructor(handlers: InputHandlers) {
    this.#handlers = handlers;
  }

  attach(canvas: HTMLCanvasElement): void {
    this.#canvas = canvas;
    canvas.addEventListener('pointerdown', this.#onPointerDown);
    canvas.addEventListener('pointerup', this.#onPointerUp);
    canvas.addEventListener('pointercancel', this.#onPointerCancel);
    window.addEventListener('keydown', this.#onKeyDown);
    window.addEventListener('keyup', this.#onKeyUp);
  }

  detach(): void {
    const canvas = this.#canvas;
    if (canvas) {
      canvas.removeEventListener('pointerdown', this.#onPointerDown);
      canvas.removeEventListener('pointerup', this.#onPointerUp);
      canvas.removeEventListener('pointercancel', this.#onPointerCancel);
    }
    window.removeEventListener('keydown', this.#onKeyDown);
    window.removeEventListener('keyup', this.#onKeyUp);
    this.#pointers.clear();
  }

  private pointerDown(e: PointerEvent): void {
    const lane = this.laneAt(e.clientX);
    if (lane === null) return;
    e.preventDefault();
    this.#pointers.set(e.pointerId, lane);
    this.#handlers.onTap(lane);
  }

  private pointerUp(e: PointerEvent): void {
    const lane = this.#pointers.get(e.pointerId);
    if (lane === undefined) return;
    this.#pointers.delete(e.pointerId);
    this.#handlers.onRelease(lane);
  }

  private keyDown(e: KeyboardEvent): void {
    const key = e.key.toLowerCase();
    if (e.repeat) return;
    if (key in KEY_TO_LANE) {
      e.preventDefault();
      this.#handlers.onTap(KEY_TO_LANE[key]!);
      return;
    }
    if (PAUSE_KEYS.has(key)) {
      e.preventDefault();
      this.#handlers.onPause();
      return;
    }
    if (BACK_KEYS.has(key)) {
      e.preventDefault();
      this.#handlers.onBack();
      return;
    }
    if (MUTE_KEYS.has(key)) {
      e.preventDefault();
      this.#handlers.onMute();
    }
  }

  private keyUp(e: KeyboardEvent): void {
    const key = e.key.toLowerCase();
    if (key in KEY_TO_LANE) {
      e.preventDefault();
      this.#handlers.onRelease(KEY_TO_LANE[key]!);
    }
  }

  private laneAt(clientX: number): Lane | null {
    const canvas = this.#canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right) return null;
    const rel = (clientX - rect.left) / rect.width;
    const lane = Math.floor(rel * 4);
    return (lane >= 0 && lane <= 3 ? lane : null) as Lane | null;
  }
}