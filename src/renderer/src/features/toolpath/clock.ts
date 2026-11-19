import { useSyncExternalStore } from 'react';

/** How fast the program plays: times as fast as the machine. */
export const SPEEDS = [1, 10, 60, 300, 1500];

/** The speed a program plays at first: the slowest at which it takes no more than a minute and a half. */
export const firstSpeed = (total: number): number => SPEEDS.find((s) => total / s <= 90) ?? SPEEDS[SPEEDS.length - 1];

/**
 * The simulation's clock (brief 211): where in the program it is, whether it plays, and how fast. The 3D view moves it on
 * every frame and reads it as it draws; what the window shows in words is told of it at most a dozen times a second.
 */
export class PlayClock {
  t: number;
  playing = false;
  speed: number;
  private version = 0;
  private told = 0;
  private readonly listeners = new Set<() => void>();

  constructor(readonly total: number, start = total) {
    this.t = start;
    this.speed = firstSpeed(total);
  }

  /** A change the person made: told at once. */
  set(patch: Partial<Pick<PlayClock, 't' | 'playing' | 'speed'>>): void {
    if (patch.t !== undefined) this.t = Math.min(this.total, Math.max(0, patch.t));
    if (patch.playing !== undefined) this.playing = patch.playing;
    if (patch.speed !== undefined) this.speed = patch.speed;
    this.notify();
  }

  /** Plays, from the start when it is at the end. */
  toggle(): void {
    this.set(this.playing ? { playing: false } : { playing: true, ...(this.t >= this.total ? { t: 0 } : {}) });
  }

  /** A frame went by while it plays: moved on, and told now and then. */
  advance(seconds: number, now: number): void {
    if (!this.playing) return;
    this.t = Math.min(this.total, this.t + seconds * this.speed);
    if (this.t >= this.total) this.playing = false;
    if (!this.playing || now - this.told > 80) this.notify(now);
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  snapshot = (): number => this.version;

  private notify(now = performance.now()): void {
    this.told = now;
    this.version++;
    this.listeners.forEach((fn) => fn());
  }
}

/** Re-renders when the clock is told of: what is shown in words beside the view. */
export function useClock(clock: PlayClock): PlayClock {
  useSyncExternalStore(clock.subscribe, clock.snapshot);
  return clock;
}

/** A file's size as people read it. */
export const sizeText = (bytes: number): string => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} kB`);

/** Seconds as a clock reads: 1:20:05, 12:31. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
