import { describe, expect, it, vi } from 'vitest';
import { InputManager, KEY_TO_LANE } from './input';

/** A keydown/keyup the manager will accept. */
function key(type: 'keydown' | 'keyup', k: string, repeat = false): KeyboardEvent {
  return { type, key: k, repeat, preventDefault: () => undefined } as unknown as KeyboardEvent;
}

/** Attach a manager to fake window/canvas and hand back its handlers + the spies. */
function harness() {
  const handlers = {
    onTap: vi.fn(),
    onRelease: vi.fn(),
    onPause: vi.fn(),
    onMute: vi.fn(),
    onBack: vi.fn(),
  };
  const manager = new InputManager(handlers);
  // Reach the private keydown/keyup through the listeners attach() registers.
  const listeners: Record<string, (e: KeyboardEvent) => void> = {};
  const fakeWindow = {
    addEventListener: (name: string, fn: (e: KeyboardEvent) => void) => {
      listeners[name] = fn;
    },
    removeEventListener: () => undefined,
  };
  const fakeCanvas = { addEventListener: () => undefined, removeEventListener: () => undefined };
  vi.stubGlobal('window', fakeWindow);
  manager.attach(fakeCanvas as unknown as HTMLCanvasElement);
  return { handlers, listeners };
}

describe('keyboard routing', () => {
  it('maps D F J K and the arrows to the four lanes', () => {
    const { handlers, listeners } = harness();
    for (const [k, lane] of Object.entries(KEY_TO_LANE)) {
      handlers.onTap.mockClear();
      listeners.keydown!(key('keydown', k));
      expect(handlers.onTap, `key ${k}`).toHaveBeenCalledWith(lane);
    }
  });

  it('P pauses and ESC goes back — they are different actions', () => {
    // ESC used to be a second pause key, so there was no way to leave a menu
    // screen from the keyboard at all (design doc §10 says ESC is back).
    const { handlers, listeners } = harness();
    listeners.keydown!(key('keydown', 'p'));
    expect(handlers.onPause).toHaveBeenCalledTimes(1);
    expect(handlers.onBack).not.toHaveBeenCalled();

    listeners.keydown!(key('keydown', 'Escape'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
    expect(handlers.onPause).toHaveBeenCalledTimes(1);
  });

  it('M mutes', () => {
    const { handlers, listeners } = harness();
    listeners.keydown!(key('keydown', 'm'));
    expect(handlers.onMute).toHaveBeenCalledTimes(1);
  });

  it('ignores auto-repeat so a held key is one tap, not a stream', () => {
    const { handlers, listeners } = harness();
    listeners.keydown!(key('keydown', 'd', true));
    expect(handlers.onTap).not.toHaveBeenCalled();
  });

  it('releasing a lane key reports the release', () => {
    const { handlers, listeners } = harness();
    listeners.keydown!(key('keydown', 'j'));
    listeners.keyup!(key('keyup', 'j'));
    expect(handlers.onRelease).toHaveBeenCalledWith(2);
  });
});
