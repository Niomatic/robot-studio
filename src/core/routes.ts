import { Vector3 } from 'three';
import { moduleGroup } from './groups';
import { isFiniteVec3, poseMatrix, round, roundVec, toVec3, v3 } from './math';
import type { ModuleDef, ModuleLookup, PartInstance, Project, RoutePoint, Vec3 } from './types';

/**
 * The route of a wire (briefs 54, 58): the places it runs through, in order — its start,
 * where it is tied down on the way, its end — each on another part. From where those parts
 * stand comes the line the wire is laid along: straight from place to place, the corners
 * rounded. What a wire is beyond its route — its kind, its length — is in core/wires.ts.
 */

/** Where a part stands: the project's own pose, or a preview of it (a joint being dragged, a moment of a motion). */
export type PoseOf = (partId: string) => Pick<PartInstance, 'position' | 'rotation'> | undefined;

export type RoutedPart = PartInstance & { route: RoutePoint[] };
export const isRouted = (part: PartInstance): part is RoutedPart => Array.isArray(part.route) && part.route.length >= 2;

/** How far above a board the plug on a pin ends: where the wire leaves it. */
const PLUG_HEIGHT_MM = 8;
/** An arc is drawn as a point every ten degrees. */
const ARC_STEP = Math.PI / 18;

/** A route point in the frame of the part it is on; null when the pin or port it names is not there. */
export function pointLocal(def: ModuleDef, point: RoutePoint): Vec3 | null {
  if (point.at) return point.at;
  if (point.port !== undefined) return def.ports?.find((x) => x.id === point.port)?.position ?? null;
  if (point.pin !== undefined) {
    const pos = def.pins?.find((x) => x.id === point.pin)?.pos;
    return pos ? [pos[0], pos[1], PLUG_HEIGHT_MM] : null;
  }
  return [0, 0, 0];
}

/** A place of a route in the world, and the part it is on. */
export interface Tie {
  at: Vec3;
  partId: string;
}

/**
 * The places of a route in world coordinates, with the parts standing where `poseOf` says (default: where the project has them).
 * `partOf` finds a part by its id for whoever has the parts at hand that way: by itself this looks through the project's list for every place.
 */
export function routeTies(project: Project, lookup: ModuleLookup, part: PartInstance, poseOf?: PoseOf, partOf: (id: string) => PartInstance | undefined = (id) => project.parts.find((p) => p.id === id)): Tie[] {
  const out: Tie[] = [];
  for (const point of part.route ?? []) {
    const on = partOf(point.partId);
    const def = on && lookup(on.moduleId);
    const local = def && pointLocal(def, point);
    if (!on || !local) continue;
    const pose = poseOf?.(on.id) ?? on;
    out.push({ at: toVec3(v3(local).applyMatrix4(poseMatrix(pose.position, pose.rotation))), partId: on.id });
  }
  return out;
}

/** The same as bare points. */
export const routeWorld = (project: Project, lookup: ModuleLookup, part: PartInstance, poseOf?: PoseOf, partOf?: (id: string) => PartInstance | undefined): Vec3[] =>
  routeTies(project, lookup, part, poseOf, partOf).map((tie) => tie.at);

/** The line a wire takes through its points, and what there is to know about it. */
export interface RouteLine {
  /** The line as points a few millimetres apart: straight runs and arcs. */
  samples: Vec3[];
  length_mm: number;
  /** Radius of its tightest corner; null when it has none. */
  tightest_bend_mm: number | null;
}

/**
 * The line of a wire: straight from point to point, with every corner turned into an arc
 * of `radius` — as far as the two runs that meet there leave room (a run between two
 * corners is shared by both). Where there is less room the arc is tighter, and
 * `tightest_bend_mm` says how tight: that is what a wire too stiff for its route shows.
 */
export function routeLine(points: Vec3[], radius: number): RouteLine {
  const P = points.map(v3);
  if (P.length < 2) return { samples: points, length_mm: 0, tightest_bend_mm: null };
  const samples: Vector3[] = [P[0]];
  let tightest = Infinity;
  const add = (p: Vector3) => {
    if (samples[samples.length - 1].distanceTo(p) > 0.05) samples.push(p);
  };
  for (let i = 1; i + 1 < P.length; i++) {
    const u = P[i].clone().sub(P[i - 1]);
    const v = P[i + 1].clone().sub(P[i]);
    const room = Math.min(u.length() * (i === 1 ? 1 : 0.5), v.length() * (i + 2 === P.length ? 1 : 0.5));
    u.normalize();
    v.normalize();
    const turn = Math.acos(Math.min(1, Math.max(-1, u.dot(v))));
    // Too slight to be a bend, or two points on top of each other: the line just passes through.
    if (turn < 0.03 || room < 1e-3) {
      add(P[i]);
      continue;
    }
    // A turn right back on itself has no arc: it counts as the tightest bend there can be.
    const half = Math.min(turn / 2, Math.PI / 2 - 0.01);
    const tangent = Math.min(radius * Math.tan(half), room);
    const r = tangent / Math.tan(half);
    tightest = Math.min(tightest, r);
    const centre = P[i].clone().add(v.clone().sub(u).normalize().multiplyScalar(r / Math.cos(half)));
    const from = P[i].clone().addScaledVector(u, -tangent).sub(centre);
    const axis = u.clone().cross(v).normalize();
    const steps = Math.max(2, Math.ceil(turn / ARC_STEP));
    for (let k = 0; k <= steps; k++) add(centre.clone().add(from.clone().applyAxisAngle(axis, (2 * half * k) / steps)));
  }
  add(P[P.length - 1]);
  let length = 0;
  for (let i = 1; i < samples.length; i++) length += samples[i].distanceTo(samples[i - 1]);
  return { samples: samples.map((p): Vec3 => [p.x, p.y, p.z]), length_mm: round(length, 1), tightest_bend_mm: Number.isFinite(tightest) ? round(tightest, 1) : null };
}

/** Validates the route an agent or a file gives for a part of module `def`; throws with what to change. */
export function checkedRoute(p: Project, lookup: ModuleLookup, def: ModuleDef, raw: unknown, selfId?: string): RoutePoint[] {
  if (moduleGroup(def) !== 'wiring') throw new Error(`${def.name} is not a wire: only a module of the wiring group can have a route (pick one from the "wire" category, or give your module group "wiring").`);
  if (!Array.isArray(raw) || raw.length < 2) throw new Error('A route needs at least two points: where the wire starts and where it ends.');
  if (raw.length > 60) throw new Error('A route is limited to 60 points.');
  return raw.map((given: Partial<RoutePoint> | null, i): RoutePoint => {
    const on = p.parts.find((x) => x.id === given?.partId);
    if (!given || !on) throw new Error(`route[${i}]: part "${given?.partId}" does not exist.`);
    if (on.id === selfId || on.route) throw new Error(`route[${i}]: ${on.id} is a wire itself. Tie the route to the solid parts it runs along.`);
    const onDef = lookup(on.moduleId);
    if ([given.pin, given.port, given.at].filter((x) => x !== undefined).length > 1) throw new Error(`route[${i}]: give one of "pin", "port" or "at".`);
    if (given.pin !== undefined) {
      const pin = onDef?.pins?.find((x) => x.id === given.pin);
      if (!pin) throw new Error(`route[${i}]: ${on.id} has no pin "${given.pin}".`);
      if (!pin.pos) throw new Error(`route[${i}]: pin ${on.id}.${pin.id} has no place on the part. Give the point with "at" (mm, in the frame of ${on.id}) instead.`);
      return { partId: on.id, pin: pin.id };
    }
    if (given.port !== undefined) {
      if (!onDef?.ports?.some((x) => x.id === given.port)) throw new Error(`route[${i}]: ${on.id} has no port "${given.port}".`);
      return { partId: on.id, port: given.port };
    }
    if (given.at !== undefined) {
      if (!isFiniteVec3(given.at)) throw new Error(`route[${i}]: "at" must be [x, y, z] in mm, in the frame of ${on.id}.`);
      return { partId: on.id, at: roundVec(given.at, 2) };
    }
    return { partId: on.id };
  });
}

/** A wire joins two things: when the part at either end is gone, so is the wire. A tie on the way whose part is gone is dropped. */
export function pruneRoutes(p: Project): void {
  if (!p.parts.some((part) => part.route)) return;
  const solid = new Set(p.parts.filter((part) => !part.route).map((part) => part.id));
  const gone = new Set<string>();
  for (const part of p.parts) {
    if (!part.route) continue;
    const route = Array.isArray(part.route) ? part.route : [];
    const ends = route.length >= 2 && [route[0], route[route.length - 1]].every((point) => point && solid.has(point.partId));
    part.route = ends ? route.filter((point) => point && solid.has(point.partId)) : [];
    if (part.route.length < 2) gone.add(part.id);
  }
  if (gone.size) p.parts = p.parts.filter((part) => !gone.has(part.id));
}
