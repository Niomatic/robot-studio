import { DEG2RAD, toVec3, v3 } from '../math';
import { HOLE_STANDARDS } from '../holeStandards';
import { holeSeatDepth, individualHoles, type Feature } from '../solid';
import type { FeatureTolerance, ModuleDef, Vec3 } from '../types';
import { boresOf, type Bore } from './bores';
import { parseThread } from './thread';
import type { CylinderFace } from './types';

interface Datum {
  ref: FeatureTolerance & { near: Vec3 };
  axis: Vec3;
  pilot?: number;
  seat?: { depth: number; counterbore?: number };
}

function datumsOf(feature: Feature): Datum[] {
  if (feature.op === 'externalThread') return [{
    axis: feature.axis, ref: { feature: 'shaft', diameter: parseThread(feature.thread).nominal, near: feature.at, thread: feature.thread, thread_depth: feature.length },
  }];
  if (feature.op !== 'hole' || (!feature.profile && !feature.preset)) return [];
  const { profile, preset, diameter } = feature;
  const seat = profile?.type === 'counterbore' || profile?.type === 'countersink' ? { depth: holeSeatDepth(diameter, profile), ...(profile.type === 'counterbore' ? { counterbore: profile.diameter } : {}) } : undefined;
  const detail = profile?.type === 'counterbore' ? `counterbore Ø${profile.diameter} × ${profile.depth} deep`
    : profile?.type === 'countersink' ? `countersink Ø${profile.diameter} × ${profile.angle}°` : preset?.kind === 'clearance' ? `${preset.fit ?? 'medium'} clearance` : '';
  const note = detail && preset ? `${HOLE_STANDARDS[preset.kind].standard} ${preset.size} · ${detail}` : detail;
  const thread = profile?.type === 'tapped' ? { thread: profile.thread, ...(profile.depth === undefined ? {} : { thread_depth: profile.depth }) } : {};
  const pilot = profile?.type === 'tapped' && profile.representation ? parseThread(profile.thread).tap_drill : undefined;
  return individualHoles(feature).map(h => ({ ref: { feature: 'hole', diameter, near: h.at, ...thread, ...(note ? {note} : {}) }, axis: h.axis ?? [0, 0, -1], pilot, seat }));
}

/** Feature callouts follow the ordered features and any later rigid transforms. */
function datums(features: readonly Feature[] | undefined): Datum[] {
  const out: Datum[] = [];
  for (const f of features ?? []) {
    if (f.op === 'body' && f.mode !== 'cut') out.push(...datums(f.features));
    else out.push(...datumsOf(f));
    if (f.op !== 'translate' && f.op !== 'rotate') continue;
    const offset = v3(f.op === 'translate' ? f.by : f.about ?? [0, 0, 0]);
    for (const d of out) {
      const p = v3(d.ref.near);
      if (f.op === 'rotate') {
        const axis = v3(f.axis ?? [0, 0, 1]).normalize();
        const angle = f.angle * DEG2RAD;
        p.sub(offset).applyAxisAngle(axis, angle);
        d.axis = toVec3(v3(d.axis).applyAxisAngle(axis, angle), 8);
      }
      d.ref.near = toVec3(p.add(offset), 6);
    }
  }
  return out;
}

export const featureThreads = (features: readonly Feature[] | undefined): FeatureTolerance[] => datums(features).map(d => d.ref).filter(ref => ref.thread);

/** Workshop drawings show threads conventionally. The manufacturing solid keeps its actual helices. */
export function conventionalThreads(features: Feature[]): Feature[] {
  const result = features.map((f): Feature => {
    if (f.op === 'body') {
      const nested = conventionalThreads(f.features);
      if (nested !== f.features) return { ...f, features: nested };
    }
    if (f.op === 'externalThread' && f.representation === 'modeled') return { ...f, representation: 'cosmetic' };
    if (f.op === 'hole' && f.profile?.type === 'tapped' && f.profile.representation === 'modeled') return { ...f, profile: { ...f.profile, representation: 'tap-drill' } };
    return f;
  });
  return result.some((f, i) => f !== features[i]) ? result : features;
}

function startsAt(bore: Bore, datum: Datum, offset = 0): boolean {
  const axis = v3(datum.axis).normalize();
  if (Math.abs(axis.dot(v3(bore.axis))) < .99999) return false;
  const center = v3(datum.ref.near).addScaledVector(axis, offset + bore.length / 2);
  return center.distanceTo(v3(bore.center)) < .05;
}

/** A pilot is named by screw size. A counterbore's upper wall is a seat on the smaller bore.
 * Group only the geometry surviving subsequent feature edits at the expected position. */
export function drawingBores(cylinders: CylinderFace[], features: Feature[] | undefined): Bore[] {
  const bores = boresOf(cylinders);
  const holes = datums(features).filter(d => d.ref.feature === 'hole');
  const corrected = new Map<Bore, Bore>();
  const seats = new Set<Bore>();
  for (const d of holes) {
    if (d.pilot) {
      const pilot = bores.find(b => b.kind === 'hole' && Math.abs(b.diameter - d.pilot!) < .001 && startsAt(b, d));
      if (pilot) corrected.set(pilot, { ...pilot, diameter: d.ref.diameter });
    }
    const seat = d.seat;
    if (!seat) continue;
    const inner = bores.find(b => b.kind === 'hole' && Math.abs(b.diameter - d.ref.diameter) < .001 && startsAt(b, d, seat.depth));
    if (!inner) continue;
    const length = Math.round((inner.length + seat.depth) * 1000) / 1000;
    const center = toVec3(v3(d.ref.near).addScaledVector(v3(d.axis).normalize(), length / 2));
    corrected.set(inner, { ...inner, length, center });
    if (seat.counterbore) {
      const upper = bores.find(b => b.kind === 'hole' && Math.abs(b.diameter - seat.counterbore!) < .001 && Math.abs(b.length - seat.depth) < .001 && startsAt(b, d));
      if (upper) seats.add(upper);
    }
  }
  return bores.filter(b => !seats.has(b)).map(b => corrected.get(b) ?? b);
}

const near = (a: Vec3 | undefined, b: Vec3 | undefined): boolean => !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.05;

/** Explicit tolerances and modelled tap callouts share the ordinary drawing references. */
export function designTolerances(def: Pick<ModuleDef, 'manufacturing' | 'solid'>): FeatureTolerance[] {
  const explicit = def.manufacturing?.tolerances ?? [];
  const threads = datums(def.solid?.features).map(d => d.ref);
  if (!threads.length) return explicit;
  const replaced = new Set<FeatureTolerance>();
  const annotated = threads.map((thread) => {
    const manual = explicit.find((t) => t.feature === thread.feature && t.diameter === thread.diameter && near(t.near, thread.near));
    if (!manual) return thread;
    replaced.add(manual);
    return { ...thread, ...manual };
  });
  return [...explicit.filter((t) => !replaced.has(t)), ...annotated];
}
