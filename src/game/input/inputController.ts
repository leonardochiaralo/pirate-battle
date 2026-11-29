import type { PlayerInput } from '../sim/types';

export type GameAction = 'thrust' | 'turnLeft' | 'turnRight' | 'fireFront' | 'fireLeft' | 'fireRight';

export const KEY_BINDINGS: Readonly<Record<string, GameAction>> = {
  KeyW: 'thrust',
  ArrowUp: 'thrust',
  KeyA: 'turnLeft',
  ArrowLeft: 'turnLeft',
  KeyD: 'turnRight',
  ArrowRight: 'turnRight',
  Space: 'fireFront',
  KeyQ: 'fireLeft',
  KeyE: 'fireRight',
};

/**
 * Merges keyboard and touch into one input state. A press is latched until the simulation
 * reads it, so a tap shorter than one tick is never lost.
 */
export class InputController {
  private readonly held = new Map<GameAction, Set<string>>();
  private readonly latched = new Set<GameAction>();
  private readonly onPause: () => void;
  private enabled = false;

  constructor(onPause: () => void) {
    this.onPause = onPause;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  /** Keys are only captured while gameplay is active. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.clear();
  }

  clear(): void {
    this.held.clear();
    this.latched.clear();
  }

  press(action: GameAction, source: string): void {
    if (!this.enabled) return;
    const sources = this.held.get(action) ?? new Set<string>();
    sources.add(source);
    this.held.set(action, sources);
    this.latched.add(action);
  }

  release(action: GameAction, source: string): void {
    this.held.get(action)?.delete(source);
  }

  /** Reads the state for one tick and consumes latched taps. */
  read(): PlayerInput {
    const input: PlayerInput = {
      thrust: this.isActive('thrust'),
      turn: Number(this.isActive('turnRight')) - Number(this.isActive('turnLeft')),
      fireFront: this.isActive('fireFront'),
      fireLeft: this.isActive('fireLeft'),
      fireRight: this.isActive('fireRight'),
    };
    this.latched.clear();
    return input;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.clear();
  }

  private isActive(action: GameAction): boolean {
    return this.latched.has(action) || (this.held.get(action)?.size ?? 0) > 0;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) this.onPause();
      return;
    }
    const action = KEY_BINDINGS[event.code];
    if (!action) return;
    event.preventDefault();
    // After a resume, keys still held from before must be pressed again.
    if (!event.repeat) this.press(action, event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    const action = KEY_BINDINGS[event.code];
    if (!action) return;
    if (this.enabled) event.preventDefault();
    this.release(action, event.code);
  };
}
