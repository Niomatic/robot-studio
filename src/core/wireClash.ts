import { Matrix4, Vector3 } from 'three';
import { poseMatrix, round } from './math';
import { probe, type MeshField } from './meshField';
import { routeLine, type RouteLine } from './routes';
import type { Issue, RoutePoint, Vec3 } from './types';

/**
 * Where a wire runs into the solids around it (brief 55), and how a roughly laid wire
 * is moved clear of them (brief 57). A wire is a line with a thickness; a solid is its
 * mesh where it stands. The two ends of a wire are **connections**: there it overlaps the
 * part it joins — a plug on its pins, a lead coming out of a servo — on purpose, and that
 * is never a clash.
 */

/** A solid a wire may run past: its mesh in its own frame, and where it stands. */
export interface Obstacle {
  partId: string;
  name: string;
  field: MeshField;
  position: Vec3;
  rotation: Vec3;
}

/** One stretch of a wire inside, or pressed into, one solid. */
export interface WireHit {
  part: string;
  name: string;
  /** How far along the wire the stretch starts, and how long it is. */
  from_mm: number;
  length_mm: number;
  /** How deep the skin of the wire goes into the solid at the worst place. */
  depth_mm: number;
  /** Its centre line is inside the solid there: it runs through it, not just against it. */
  through: boolean;
  /** The worst place, on the centre line, in world coordinates. */
  at: Vec3;
  /** The shortest way out from there: moved by this (world, mm) the wire is clear of this solid at that place. */
  clear_by: Vec3;
}

/** The overlap an end of the wire has with the part it joins: expected, reported only as a fact. */
export interface WireConnection {
  end: 'start' | 'end';
  part: string;
  overlap_mm: number;
}

export interface WireClash {
  hits: WireHit[];
  connections: WireConnection[];
}

/** The line is tested at points this far apart. */
const STEP_MM = 1.5;
/** A mesh is a solid in flat pieces and a wire may lie against a part: this much is touching, not clashing. */
const SKIN_MM = 0.5;
/** The air a suggested move leaves between the wire and the solid. */
const AIR_MM = 1;
/** An end overlaps the part it joins at most this far in; deeper than that it is running through it. */
const CONNECTION_MM = 45;

interface Sample {
  p: Vector3;
  s: number;
}

function resample(line: RouteLine): Sample[] {
  const out: Sample[] = [];
  let s = 0;
  for (let i = 0; i + 1 < line.samples.length; i++) {
    const a = new Vector3(...line.samples[i]);
    const b = new Vector3(...line.samples[i + 1]);
    const length = a.distanceTo(b);
    const steps = Math.max(1, Math.ceil(length / STEP_MM));
    for (let k = 0; k < steps; k++) out.push({ p: a.clone().lerp(b, k / steps), s: s + (length * k) / steps });
    s += length;
  }
  const last = line.samples[line.samples.length - 1];
  if (last) out.push({ p: new Vector3(...last), s });
  return out;
}

/** Where the wire is inside or pressed into the solids, and what its two ends overlap of the parts they join. `skin`: how deep still counts as touching. */
export function wireClash(line: RouteLine, radius: number, ends: [start: string, end: string], obstacles: Obstacle[], skin = SKIN_MM): WireClash {
  const samples = resample(line);
  const hits: WireHit[] = [];
  const connections: WireConnection[] = [];
  if (samples.length < 2) return { hits, connections };
  const reach = radius + AIR_MM;
  const lo = new Vector3(Infinity, Infinity, Infinity);
  const hi = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const { p } of samples) {
    lo.min(p);
    hi.max(p);
  }

  for (const solid of obstacles) {
    const toWorld = poseMatrix(solid.position, solid.rotation);
    // The solid's box in the world, from the corners of its own: a wire nowhere near it is not looked at.
    const boxLo = new Vector3(Infinity, Infinity, Infinity);
    const boxHi = new Vector3(-Infinity, -Infinity, -Infinity);
    for (let corner = 0; corner < 8; corner++) {
      const c = new Vector3(corner & 1 ? solid.field.max[0] : solid.field.min[0], corner & 2 ? solid.field.max[1] : solid.field.min[1], corner & 4 ? solid.field.max[2] : solid.field.min[2]).applyMatrix4(toWorld);
      boxLo.min(c);
      boxHi.max(c);
    }
    if (boxLo.x > hi.x + reach || boxHi.x < lo.x - reach || boxLo.y > hi.y + reach || boxHi.y < lo.y - reach || boxLo.z > hi.z + reach || boxHi.z < lo.z - reach) continue;

    const toLocal = toWorld.clone().invert();
    /** Per sample: how deep the wire's skin is in this solid (≤ 0: clear), and the answer of the mesh. */
    const depth = new Float32Array(samples.length);
    const found: (ReturnType<typeof probe> | null)[] = new Array(samples.length).fill(null);
    let any = false;
    samples.forEach(({ p }, i) => {
      if (p.x < boxLo.x - reach || p.x > boxHi.x + reach || p.y < boxLo.y - reach || p.y > boxHi.y + reach || p.z < boxLo.z - reach || p.z > boxHi.z + reach) return;
      const local = p.clone().applyMatrix4(toLocal);
      const answer = probe(solid.field, [local.x, local.y, local.z], reach);
      if (!answer) return;
      found[i] = answer;
      depth[i] = radius - answer.distance;
      if (depth[i] > Math.min(skin, SKIN_MM)) any = true;
    });
    if (!any) continue;
    const inSolid = (i: number) => depth[i] > skin;
    // A connection is told by touch, however deep a clash has to be to count.
    const joined = (i: number) => depth[i] > SKIN_MM;

    // The ends: where the wire joins this very part, its overlap is its connection.
    const free = new Uint8Array(samples.length);
    const total = samples[samples.length - 1].s;
    if (solid.partId === ends[0]) {
      let i = 0;
      while (i < samples.length && joined(i) && samples[i].s <= CONNECTION_MM) free[i++] = 1;
      if (i > 0) connections.push({ end: 'start', part: solid.partId, overlap_mm: round(samples[i - 1].s, 1) });
    }
    if (solid.partId === ends[1]) {
      let i = samples.length - 1;
      while (i >= 0 && joined(i) && total - samples[i].s <= CONNECTION_MM) free[i--] = 1;
      if (i < samples.length - 1) connections.push({ end: 'end', part: solid.partId, overlap_mm: round(total - samples[i + 1].s, 1) });
    }

    // Every other stretch in the solid is a hit.
    for (let i = 0; i < samples.length; i++) {
      if (!inSolid(i) || free[i]) continue;
      let last = i;
      let worst = i;
      // Two stretches a hair apart are one.
      for (let j = i + 1; j < samples.length && !free[j] && (inSolid(j) || (j + 1 < samples.length && inSolid(j + 1) && !free[j + 1])); j++) {
        if (!inSolid(j)) continue;
        last = j;
        if (depth[j] > depth[worst]) worst = j;
      }
      const answer = found[worst]!;
      const nearest = new Vector3(...answer.nearest).applyMatrix4(toWorld);
      const at = samples[worst].p;
      // Out of the solid: from inside towards the nearest surface, from outside away from it.
      const out = answer.distance < 0 ? nearest.clone().sub(at) : at.clone().sub(nearest);
      if (out.lengthSq() < 1e-9) out.set(0, 0, 1);
      out.normalize().multiplyScalar(radius + AIR_MM - answer.distance);
      hits.push({
        part: solid.partId,
        name: solid.name,
        from_mm: round(samples[i].s, 1),
        length_mm: round(samples[last].s - samples[i].s + STEP_MM, 1),
        depth_mm: round(depth[worst], 1),
        through: answer.distance < 0,
        at: [round(at.x, 1), round(at.y, 1), round(at.z, 1)],
        clear_by: [round(out.x, 1), round(out.y, 1), round(out.z, 1)],
      });
      i = last;
    }
  }
  hits.sort((a, b) => a.from_mm - b.from_mm);
  return { hits, connections };
}

/** A hit as an issue: the wire and the solid, where, how deep, and the shortest way out. */
export function clashIssue(wire: { id: string; name: string }, hit: WireHit): Issue {
  const move = Math.hypot(...hit.clear_by);
  const way = hit.clear_by.map((n) => round(n / (move || 1), 2)).join(', ');
  const what = hit.through
    ? `runs through ${hit.name} (${hit.part}) for ${hit.length_mm} mm, up to ${hit.depth_mm} mm deep`
    : `is pressed ${hit.depth_mm} mm into ${hit.name} (${hit.part}) over ${hit.length_mm} mm`;
  return {
    severity: hit.through ? 'error' : 'warning',
    code: 'wire.through',
    message: `${wire.name} (${wire.id}) ${what}, at [${hit.at.join(', ')}]. A wire cannot pass through a solid: lay it round. The shortest way out there is ${round(move, 1)} mm towards [${way}].`,
    parts: [wire.id, hit.part],
    at: hit.at,
  };
}

export interface Settled {
  route: RoutePoint[];
  /** Places the wire was tied down anew, and places that were moved. */
  added: number;
  moved: number;
  /** What it still runs into after that. */
  left: WireHit[];
}

/**
 * Moves a roughly laid wire clear of the solids it runs into (brief 57). Where a stretch
 * of it is in a solid, the nearest free space beside the middle of that stretch is looked
 * for — sideways from the wire, all the way round — and the wire is tied down there, on
 * the solid it ran through, so it stays clear of it when that part moves. That is repeated:
 * a long stretch takes a few ties to go round a part. A step may make things worse for a
 * moment (out of one part, into its neighbour), so the best route seen is the one returned.
 * `worldOf` gives the route's points in the world; the ends are never moved. It mends a
 * route — it does not look for a better one.
 */
export function settleRoute(route: RoutePoint[], worldOf: (route: RoutePoint[]) => Vec3[], bend: number, radius: number, obstacles: Obstacle[], rounds = 40): Settled {
  const ends: [string, string] = [route[0].partId, route[route.length - 1].partId];
  const lineOf = (r: RoutePoint[]) => routeLine(worldOf(r), bend);
  const check = (r: RoutePoint[]) => wireClash(lineOf(r), radius, ends, obstacles).hits;
  /** How bad a route is: how much of the wire is how deep in solids. */
  const badness = (hits: WireHit[]) => hits.reduce((sum, h) => sum + h.depth_mm * h.length_mm, 0);
  const frames = obstacles.map((o) => ({ solid: o, toLocal: poseMatrix(o.position, o.rotation).invert() }));
  /** Free of every solid, with the wire's own thickness and some air. */
  const isFree = (p: Vector3) =>
    frames.every(({ solid, toLocal }) => {
      const local = p.clone().applyMatrix4(toLocal);
      return probe(solid.field, [local.x, local.y, local.z], radius + 2 * AIR_MM) === null;
    });
  /** The point of a line this far along it, and the way the line runs there. */
  const along = (line: RouteLine, s: number): { p: Vector3; tangent: Vector3 } => {
    let walked = 0;
    for (let i = 0; i + 1 < line.samples.length; i++) {
      const a0 = new Vector3(...line.samples[i]);
      const b0 = new Vector3(...line.samples[i + 1]);
      const length = a0.distanceTo(b0);
      if (walked + length >= s || i + 2 === line.samples.length) return { p: a0.clone().lerp(b0, length ? Math.min(1, Math.max(0, (s - walked) / length)) : 0), tangent: b0.sub(a0).normalize() };
      walked += length;
    }
    return { p: new Vector3(...line.samples[0]), tangent: new Vector3(1, 0, 0) };
  };

  let current = route.map((point) => ({ ...point }));
  let hits = check(current);
  let best = { route: current, hits, added: 0, moved: 0 };
  let added = 0;
  let moved = 0;
  let stalled = 0;
  for (let n = 0; n < rounds && hits.length && current.length < 60 && stalled < 8; n++) {
    const hit = hits.reduce((worst, h) => (h.depth_mm * h.length_mm > worst.depth_mm * worst.length_mm ? h : worst));
    const solid = obstacles.find((o) => o.partId === hit.part)!;
    const { p: middle, tangent } = along(lineOf(current), hit.from_mm + hit.length_mm / 2);

    // Sideways from the wire, every 30° round it: the direction in which free space is nearest.
    const side = Math.abs(tangent.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const e1 = side.clone().cross(tangent).normalize();
    const e2 = tangent.clone().cross(e1).normalize();
    let target: Vector3 | null = null;
    let reach = Infinity;
    for (let k = 0; k < 12; k++) {
      const way = e1.clone().multiplyScalar(Math.cos((k * Math.PI) / 6)).addScaledVector(e2, Math.sin((k * Math.PI) / 6));
      for (let t = radius; t <= 60 && t < reach; t += 2) {
        const p = middle.clone().addScaledVector(way, t);
        if (!isFree(p)) continue;
        reach = t;
        target = p.addScaledVector(way, 2);
        break;
      }
    }
    // Shut in on every side: the shortest way out of this one solid is all there is to try.
    if (!target) target = new Vector3(...hit.at).add(new Vector3(...hit.clear_by));
    const local = target.clone().applyMatrix4(poseMatrix(solid.position, solid.rotation).invert());
    const tie: RoutePoint = { partId: solid.partId, at: [round(local.x, 2), round(local.y, 2), round(local.z, 2)] };

    // Which run of the route the place lies on.
    const world = worldOf(current).map((p) => new Vector3(...p));
    let run = 0;
    let nearest = Infinity;
    for (let i = 0; i + 1 < world.length; i++) {
      const ab = world[i + 1].clone().sub(world[i]);
      const t = ab.lengthSq() < 1e-9 ? 0 : Math.min(1, Math.max(0, middle.clone().sub(world[i]).dot(ab) / ab.lengthSq()));
      const d = world[i].clone().addScaledVector(ab, t).distanceTo(middle);
      if (d < nearest) {
        nearest = d;
        run = i;
      }
    }
    // A tie already on this solid, right where the new one would go: it is the one to move. Otherwise a new one goes in.
    const near = [run + 1, run].find((i) => i > 0 && i < current.length - 1 && current[i].partId === solid.partId && current[i].at && world[i].distanceTo(target!) < 8);
    current = current.map((point) => ({ ...point }));
    if (near !== undefined) {
      current[near] = tie;
      moved++;
    } else {
      current.splice(run + 1, 0, tie);
      added++;
    }
    hits = check(current);
    if (badness(hits) < badness(best.hits) - 0.05) {
      best = { route: current, hits, added, moved };
      stalled = 0;
    } else stalled++;
  }
  return { route: best.route, added: best.added, moved: best.moved, left: best.hits };
}
