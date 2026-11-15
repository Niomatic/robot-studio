import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseView } from '@core/windows';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A window of its own as it was last seen: what it shows, where it stood. */
export interface SavedWindow {
  key: string;
  bounds: Bounds;
  maximized: boolean;
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

/** A window of this size at a point of a screen's work area, shrunk and moved until all of it is on that screen. */
export function fitInto(area: Bounds, size: { width: number; height: number }, at: { x: number; y: number }): Bounds {
  const width = Math.min(size.width, area.width);
  const height = Math.min(size.height, area.height);
  return { x: clamp(Math.round(at.x), area.x, area.x + area.width - width), y: clamp(Math.round(at.y), area.y, area.y + area.height - height), width, height };
}

/** True when enough of a window's title bar is on one of the screens to take hold of — a monitor may be gone since it was saved. */
export const reachable = (areas: Bounds[], b: Bounds): boolean => areas.some((a) => b.x + b.width > a.x + 120 && b.x < a.x + a.width - 120 && b.y >= a.y - 10 && b.y < a.y + a.height - 60);

const isBounds = (b: any): b is Bounds => !!b && [b.x, b.y, b.width, b.height].every((n) => Number.isFinite(n)) && b.width > 0 && b.height > 0;

/**
 * Which windows were out, and where (brief 115): written on every change, so a restart —
 * in development the app restarts on every change to its code — brings them back.
 */
export class WindowLayout {
  private windows: SavedWindow[] = [];

  constructor(private readonly file: string) {
    try {
      const saved: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
      // The file is on disk and may hold anything: only views that still mean something, with real bounds, are kept.
      if (Array.isArray(saved)) this.windows = saved.filter((w) => parseView(w?.key) && isBounds(w.bounds)).map((w) => ({ key: w.key, bounds: w.bounds, maximized: !!w.maximized }));
    } catch {
      // An unreadable layout is no layout: the app opens as one window.
    }
  }

  get saved(): SavedWindow[] {
    return [...this.windows];
  }

  set(key: string, bounds: Bounds, maximized: boolean): void {
    this.windows = [...this.windows.filter((w) => w.key !== key), { key, bounds, maximized }];
    this.write();
  }

  remove(key: string): void {
    if (!this.windows.some((w) => w.key === key)) return;
    this.windows = this.windows.filter((w) => w.key !== key);
    this.write();
  }

  private write(): void {
    try {
      writeFileSync(`${this.file}.tmp`, JSON.stringify(this.windows, null, 2));
      renameSync(`${this.file}.tmp`, this.file);
    } catch (e) {
      console.error('[robot-studio] could not save the window layout:', (e as Error).message);
    }
  }
}
