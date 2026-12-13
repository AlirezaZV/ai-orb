export type AIOrbState = 'sleeping' | 'idle' | 'listening' | 'thinking' | 'speaking';
export type AIOrbAwakeState = Exclude<AIOrbState, 'sleeping'>;
export type AIOrbPhase = 'sleeping' | 'waking' | 'awake' | 'falling-asleep';
export type AIOrbTheme = 'light' | 'dark' | 'auto';
export type AIOrbQuality = 'auto' | 'high' | 'medium' | 'low';

/** `detail` of the `statechange` event (fires on state and phase changes). */
export interface AIOrbChangeDetail {
  state: AIOrbState;
  phase: AIOrbPhase;
}

export declare class AIOrbElement extends HTMLElement {
  /** Requested state. Leaving 'sleeping' plays the wake animation; entering it plays the sleep animation. */
  state: AIOrbState;
  theme: AIOrbTheme;
  /** Where the orb is in its wake/sleep animation. */
  readonly phase: AIOrbPhase;
  readonly resolvedTheme: 'light' | 'dark';
  /** Current smoothed audio level 0–1 (real via setLevel, otherwise simulated). */
  readonly level: number;
  /** Orb centre and radius in CSS px, relative to the element. */
  readonly orbBounds: { x: number; y: number; r: number };
  /** Slow-motion factor for every animation (1 = normal). */
  timeScale: number;
  /** Play the wake animation if asleep, then settle into `next` (default 'listening'). */
  wake(next?: AIOrbAwakeState): Promise<void>;
  /** Play the sleep animation. */
  sleep(): Promise<void>;
  /** Drive the orb with a real audio level 0–1 (call every frame), or null for the simulated voice. */
  setLevel(level: number | null): void;
}

declare global {
  interface HTMLElementTagNameMap {
    'ai-orb': AIOrbElement;
  }
}
