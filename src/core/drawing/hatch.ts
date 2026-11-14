import type { Vec2 } from '../types';
import type { Curve2 } from './types';

/** The cut face of a section: its outline as closed loops of points, and the lines it is hatched with. */

const near = (a: Vec2, b: Vec2): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;

/** A curve as points along it; an arc gets a point every ten degrees at most. */
export function pointsOf(curve: Curve2): Vec2[] {
  if (curve.kind === 'line') return [curve.a, curve.b];
  if (curve.kind === 'poly') return curve.points;
  const steps = Math.max(2, Math.ceil((curve.to - curve.from) / 10));
  return Array.from({ length: steps + 1 }, (_, i): Vec2 => {
    const a = ((curve.from + ((curve.to - curve.from) * i) / steps) * Math.PI) / 180;
    return [curve.c[0] + curve.r * Math.cos(a), curve.c[1] + curve.r * Math.sin(a)];
  });
}

/** The curves of one outline — in any order, running either way — joined end to end into one loop. */
export function loopOf(curves: Curve2[]): Vec2[] {
  const pieces = curves.map(pointsOf);
  const loop = [...(pieces.shift() ?? [])];
  while (pieces.length) {
    const end = loop[loop.length - 1];
    const i = pieces.findIndex((p) => near(p[0], end) || near(p[p.length - 1], end));
    if (i < 0) break;
    const [next] = pieces.splice(i, 1);
    loop.push(...(near(next[0], end) ? next : [...next].reverse()).slice(1));
  }
  return loop;
}

/**
 * Lines at 45°, `spacing` apart, wherever a point is inside an odd number of the loops — so
 * a hole in a cut face stays white whichever way round its loop runs.
 */
export function hatchLines(loops: Vec2[][], spacing: number): [Vec2, Vec2][] {
  // Turned by −45° the hatch lines are horizontal: each is one row of crossings, paired off left to right.
  const k = Math.SQRT1_2;
  const turned = loops.map((loop) => loop.map(([x, y]): Vec2 => [(x + y) * k, (y - x) * k]));
  const ys = turned.flatMap((loop) => loop.map((p) => p[1]));
  if (!ys.length) return [];
  const out: [Vec2, Vec2][] = [];
  for (let row = Math.ceil(Math.min(...ys) / spacing); row * spacing < Math.max(...ys); row++) {
    // Half a hair off the grid, so that a row never runs exactly through a corner.
    const y = row * spacing + 1e-7;
    const crossings: number[] = [];
    for (const loop of turned) {
      for (let i = 0; i < loop.length; i++) {
        const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
        if (a[1] > y !== b[1] > y) crossings.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    crossings.sort((p, q) => p - q);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const back = (x: number): Vec2 => [(x - y) * k, (x + y) * k];
      if (crossings[i + 1] - crossings[i] > 1e-6) out.push([back(crossings[i]), back(crossings[i + 1])]);
    }
  }
  return out;
}
