import { moduleGroup } from './groups';
import type { Matrix4 } from 'three';
import { jointStep, joints, kinematics, poseAt, restValues, rigidGroups, type Kinematics } from './joints';
import { round, v3 } from './math';
import { isRouted, routeLine, routeTies, type PoseOf, type RouteLine, type RoutedPart, type Tie } from './routes';
import type { Issue, MaterialKind, ModuleDef, ModuleLookup, Project, RoutePoint, Vec3 } from './types';

/**
 * A wire is a thing of its own (brief 58): a kind, a route and a length. Its kind is a
 * module of the Wires group — a single wire of a standard size, a pair, a servo lead, a
 * hose — and can be changed for another. Its route says where it starts, where it ends
 * and where it is tied down on the way (core/routes.ts). Its length is its own: the length
 * it was given, or what its route needs — also with the joints it crosses at the ends of
 * their travel — and a little to spare. How it lies in a pose is found from these three by
 * physics (core/wirePhysics.ts).
 */

/** Where the two ties of a stretch are on parts that can move against each other, a wire gets this share of the way to spare. */
export const SLACK = 0.1;

/** A module that is a kind of wire: only such a one can have a route. */
export const isWireKind = (def: ModuleDef | undefined): boolean => moduleGroup(def) === 'wiring';

/**
 * What a wire of this kind looks like: its thickness, the radius its corners are laid
 * with (a little easier than the tightest it allows), and the colour and material of its
 * first shape — the sample piece the catalogue shows.
 */
export function wireLook(def: ModuleDef): { diameter: number; bend: number; color: string; material: MaterialKind } {
  const outer = Number(def.specs.outer_diameter_mm);
  const diameter = outer > 0 ? outer : 3;
  const allowed = Number(def.specs.min_bend_radius_mm);
  const sample = def.geometry.primitives[0];
  return { diameter, bend: allowed > 0 ? allowed * 1.25 : diameter * 2.5, color: sample?.color ?? '#30343b', material: sample?.material ?? 'rubber' };
}

/** What a wire of this kind is to its physics: half its thickness, and the tightest radius it may bend to. */
export function wireBody(def: ModuleDef): { radius: number; bend: number } {
  const look = wireLook(def);
  const allowed = Number(def.specs.min_bend_radius_mm);
  return { radius: look.diameter / 2, bend: allowed > 0 ? allowed : look.diameter * 2 };
}

/** The line a wire was laid along — through its ties where the parts stand (`poseOf`: in another pose), corners with its own bend radius. */
export function wireLine(project: Project, lookup: ModuleLookup, wire: RoutedPart, def: ModuleDef, poseOf?: PoseOf): RouteLine {
  return routeLine(routeTies(project, lookup, wire, poseOf).map((tie) => tie.at), wireLook(def).bend);
}

/**
 * What every wire of a robot is measured against: the pose the robot is built in, which
 * parts move as one, and what each joint does at the two ends of its travel — the parts it
 * carries and the moves that take them there. Worked out once for all wires.
 */
export interface WireFrame {
  built: PoseOf;
  groups: Map<string, string>;
  swings: { carries: Set<string>; ends: Matrix4[] }[];
}

/** `kin`: what each joint carries, when whoever asks has worked that out already (a robot of thousands of parts is not walked once per joint). */
export function wireFrame(project: Project, lookup: ModuleLookup, kin: Kinematics = kinematics(project)): WireFrame {
  const values = restValues(project);
  // Left as it was built: the project's own poses are the built ones.
  const poses = joints(project).every((m) => m.joint.value === values[m.id]) ? null : poseAt(project, lookup, values, kin);
  const built: PoseOf = (id) => poses?.get(id);
  const swings = kin.joints.flatMap((mate, n) => {
    const a = kin.parts.get(mate.a.partId);
    if (!a) return [];
    const angles = mate.joint.type === 'continuous' ? [0, 90, 180, 270] : [mate.joint.min, mate.joint.max];
    const ends = angles.flatMap((end) => jointStep(mate, end - values[mate.id], built(a.id) ?? a, lookup, a.moduleId) ?? []);
    return [{ carries: new Set(kin.carried(n)), ends }];
  });
  return { built, groups: rigidGroups(project), swings };
}

const apart = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How much farther apart two ties get, at most, when one joint after another goes to the ends of its travel. */
function pulledApart(a: Tie, b: Tie, frame: WireFrame): number {
  const way = apart(a.at, b.at);
  let more = 0;
  for (const swing of frame.swings) {
    const moves = swing.carries.has(a.partId) ? a : b;
    // Both carried or neither: this joint does not come between them.
    if (swing.carries.has(a.partId) === swing.carries.has(b.partId)) continue;
    const stays = moves === a ? b : a;
    let far = way;
    for (const end of swing.ends) {
      const there = v3(moves.at).applyMatrix4(end);
      far = Math.max(far, apart([there.x, there.y, there.z], stays.at));
    }
    more += far - way;
  }
  return more;
}

/** A wire as it was laid, with the robot as it is built: its length is taken there, and its physics starts from there. */
export interface LaidWire {
  line: RouteLine;
  ties: Tie[];
  /** loose[i]: ties i and i + 1 are on parts that can move against each other. */
  loose: boolean[];
  /** What the laid line needs. */
  route_mm: number;
  /** How long the wire is: the length it was given, else what the line needs, what the joints it crosses pull it by at the ends of their travel, and its slack. */
  length_mm: number;
  radius: number;
  /** The tightest radius it may bend to. */
  bend: number;
}

export function laidWire(project: Project, lookup: ModuleLookup, wire: RoutedPart, def: ModuleDef, frame: WireFrame): LaidWire {
  const look = wireLook(def);
  const ties = routeTies(project, lookup, wire, frame.built);
  const line = routeLine(ties.map((tie) => tie.at), look.bend);
  const loose = ties.slice(1).map((tie, i) => frame.groups.get(tie.partId) !== frame.groups.get(ties[i].partId));
  let spare = 0;
  ties.slice(1).forEach((tie, i) => {
    if (loose[i]) spare += pulledApart(ties[i], tie, frame) + apart(tie.at, ties[i].at) * SLACK;
  });
  return { line, ties, loose, route_mm: line.length_mm, length_mm: wire.length ?? round(line.length_mm + spare, 1), ...wireBody(def) };
}

/** A wire in a few facts, for its card and for agents. Lengths are those of the robot as it is built. */
export interface WireFacts {
  kind: string;
  from: string;
  to: string;
  /** Places it is tied down, its two ends included. */
  ties: number;
  diameter_mm: number;
  length_mm: number;
  /** True when the length was given; false when it follows the route. */
  own_length: boolean;
  /** What its route needs, and how much the wire has beyond that (negative: too short). */
  route_mm: number;
  spare_mm: number;
  tightest_bend_mm: number | null;
  allowed_bend_mm: number | null;
}

const endName = (point: RoutePoint): string => (point.pin !== undefined ? `${point.partId}.${point.pin}` : point.port !== undefined ? `${point.partId}.${point.port}` : point.partId);

/** `known`: the wire as it was laid, when whoever asks has it already. */
export function wireFacts(project: Project, lookup: ModuleLookup, wire: RoutedPart, frame: WireFrame = wireFrame(project, lookup), known?: LaidWire): WireFacts {
  const def = lookup(wire.moduleId);
  const laid = known ?? (def ? laidWire(project, lookup, wire, def, frame) : null);
  return {
    kind: def?.name ?? wire.moduleId,
    from: endName(wire.route[0]),
    to: endName(wire.route[wire.route.length - 1]),
    ties: wire.route.length,
    diameter_mm: def ? wireLook(def).diameter : 0,
    length_mm: laid?.length_mm ?? 0,
    own_length: wire.length !== undefined,
    route_mm: laid?.route_mm ?? 0,
    spare_mm: laid ? round(laid.length_mm - laid.route_mm, 1) : 0,
    tightest_bend_mm: laid?.line.tightest_bend_mm ?? null,
    allowed_bend_mm: Number(def?.specs.min_bend_radius_mm) || null,
  };
}

/** The length a wire is given: millimetres, more than nothing, less than a hundred metres. */
export function checkedLength(raw: unknown): number {
  const length = Number(raw);
  if (!Number.isFinite(length) || length <= 0 || length > 100_000) throw new Error('length must be the length of the wire in mm (more than 0).');
  return round(length, 1);
}

/** What is wrong with the wires as they were laid: a corner tighter than the wire allows, a wire shorter than its own route. */
export function wireIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const wires = project.parts.filter(isRouted);
  if (!wires.length) return [];
  const frame = wireFrame(project, lookup);
  const issues: Issue[] = [];
  for (const wire of wires) {
    const def = lookup(wire.moduleId);
    if (!def) continue;
    const { line, route_mm, length_mm } = laidWire(project, lookup, wire, def, frame);
    const allowed = Number(def.specs.min_bend_radius_mm);
    const tightest = line.tightest_bend_mm;
    if (allowed > 0 && tightest !== null && tightest < allowed - 0.05) {
      issues.push({
        severity: 'warning',
        code: 'wire.bend',
        message: `${wire.name} (${wire.id}) has a corner of ${tightest} mm radius; ${def.name} should not bend tighter than ${allowed} mm. Give that corner more room: move the ties next to it away, or open its angle with another tie.`,
        parts: [wire.id],
      });
    }
    if (length_mm < route_mm - 0.5) {
      issues.push({
        severity: 'error',
        code: 'wire.short',
        message: `${wire.name} (${wire.id}) is ${length_mm} mm long, but its route needs ${route_mm} mm. Give it more length, or a shorter route.`,
        parts: [wire.id],
      });
    }
  }
  return issues;
}
