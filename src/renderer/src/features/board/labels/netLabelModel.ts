import type { PcbPad } from '@core/pcb';
import type { Vec2 } from '@core/types';

/**
 * Net names written on the copper itself (brief 165), as KiCad and Altium write them when the board is zoomed in: inside a pad,
 * inside a via, along a track. Pure: how large a name fits, and whether it can be read at this zoom.
 */

/** Below this many screen pixels a name is not written: it could not be read. */
export const READABLE_PX = 7;
/** A character of the label font is about this much of its size wide. */
const CHAR = .62;

/** The size of a name that fits a box `width` × `height` (mm), filling at most `share` of its height. */
export const fitText = (text: string, width: number, height: number, share = .42): number => Math.min(height * share, width * .84 / Math.max(1, text.length * CHAR));

/** A pad's box as it lies on the board — turned by its rotation, as wide and high as the screen shows it. */
export function padBox(pad: Pick<PcbPad, 'size' | 'rotation' | 'shape'>): [number, number] {
  if (pad.shape === 'circle') return [pad.size[0], pad.size[0]];
  const a = pad.rotation * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return [pad.size[0] * c + pad.size[1] * s, pad.size[0] * s + pad.size[1] * c];
}

/** A name along a straight piece of track: where it stands, its turn (kept upright), its size — or null if it would not fit or not be read. */
export function segmentLabel(from: Vec2, to: Vec2, width: number, text: string, scale: number, readable = READABLE_PX): { at: Vec2; angle: number; size: number } | null {
  const dx = to[0] - from[0], dy = to[1] - from[1], length = Math.hypot(dx, dy), size = width * .62;
  if (size * scale < readable || length < text.length * size * CHAR + 2 * size) return null;
  let angle = Math.atan2(dy, dx) * 180 / Math.PI;
  // Upright: never upside down; an upright track reads from bottom to top.
  if (angle >= 90) angle -= 180;
  else if (angle < -90) angle += 180;
  return { at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], angle, size };
}
