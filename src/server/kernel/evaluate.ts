import { holeSeatDepth, individualHoles, type EdgeSelector, type Feature, type Mode, type PlaneName, type Sketch } from '@core/solid';
import { parseThread } from '@core/drawing/thread';
import { splineSegments } from '@core/geometry2d/spline';
import type { Vec3 } from '@core/types';
import type { Replicad } from './occt';
import { availableRun, externalThread, placeCutter, tapBore } from './threading';
import { faceEntry } from './faceEntry';
import { importStl } from './stl';
import type { FaceHistory } from './faceHistory';

type Body = import('replicad').Shape3D;
type Finder = import('replicad').EdgeFinder;
type Trace = { history: FaceHistory; path: number[] };

/** Longer than any part: a hole without a depth is cut this long, centred on its point. */
const THROUGH = 4000;

/** A point on the named plane, `at` mm along the plane's own axis (XY → z, XZ → y, YZ → x). */
const onPlane = (plane: PlaneName, at: number): Vec3 => (plane === 'XY' ? [0, 0, at] : plane === 'XZ' ? [0, at, 0] : [at, 0, 0]);

/** replicad's XZ plane faces −Y; ours pulls toward +Y so that every plane grows along its positive axis. */
const pull = (plane: PlaneName, height: number): number => (plane === 'XZ' ? -height : height);

const unit = (v: Vec3): Vec3 => {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};

function sketchOnPlane(r: Replicad, s: Sketch, plane: PlaneName, offset = 0) {
  let d: import('replicad').Drawing;
  if (s.type === 'rect') d = r.drawRoundedRectangle(s.width, s.height, s.radius ?? 0);
  else if (s.type === 'circle') d = r.drawCircle(s.radius);
  else {
    let pen = r.draw(s.points[0]);
    if (s.type === 'spline') {
      for (const { end, c1, c2 } of splineSegments(s.points)) pen.cubicBezierCurveTo(end, c1, c2);
    } else {
      for (const p of s.points.slice(1)) pen.lineTo(p);
    }
    d = pen.close();
  }
  if (s.at) d = d.translate(s.at[0], s.at[1]);
  const sketch = d.sketchOnPlane(plane, onPlane(plane, offset)) as import('replicad').Sketch;
  if (s.type === 'spline') {
    // A very small crossing can fall between the canvas samples. Check the actual face before using it.
    const face = sketch.face();
    const check = new (r.getOC()).BRepCheck_Analyzer(face.wrapped, true);
    try {
      if (!check.IsValid()) throw new Error('The spline must form a simple closed face. Move fit points around the crossing or overlap.');
    } finally { check.delete(); face.delete(); }
  }
  return sketch;
}

function edgeFinder(sel: EdgeSelector | undefined): ((f: Finder) => Finder) | undefined {
  if (!sel) return undefined;
  return (f) => {
    let out = f;
    if (sel.direction) out = out.inDirection(sel.direction);
    if (sel.plane) out = out.inPlane(sel.plane, onPlane(sel.plane, sel.at ?? 0));
    if (sel.near) out = out.containsPoint(sel.near);
    return out;
  };
}

function combine(body: Body | null, shape: Body, mode: Mode | undefined, trace?: Trace): Body {
  if (!body) return trace ? trace.history.tag(shape, trace.path) : shape;
  if (trace) return trace.history.combine(body, shape, mode, trace.path);
  if (mode === 'cut') return body.cut(shape);
  if (mode === 'intersect') return body.intersect(shape);
  return body.fuse(shape);
}

function need(body: Body | null, op: string): Body {
  if (!body) throw new Error(`"${op}" needs a body: start with a box, cylinder, extrude, revolve or step.`);
  return body;
}

type Hole = Extract<Feature, { op: 'hole' }>;

/** The cylinder a hole takes out of the body. */
function drill(r: Replicad, f: Hole): Body {
  const a = unit(f.axis ?? [0, 0, -1]);
  const base: Vec3 = f.depth ? f.at : [f.at[0] - (a[0] * THROUGH) / 2, f.at[1] - (a[1] * THROUGH) / 2, f.at[2] - (a[2] * THROUGH) / 2];
  const diameter = f.profile?.type === 'tapped' && f.profile.representation ? parseThread(f.profile.thread).tap_drill : f.diameter;
  return r.makeCylinder(diameter / 2, f.depth ?? THROUGH, base, a) as Body;
}

/** A screw-head seat starts on the entry face and widens only that end of the bore. */
function seat(r: Replicad, f: Hole, profile: Extract<NonNullable<Hole['profile']>, { type: 'counterbore' | 'countersink' }>): Body {
  const axis = unit(f.axis ?? [0, 0, -1]);
  const radius = profile.diameter / 2;
  if (profile.type === 'counterbore') return r.makeCylinder(radius, profile.depth, f.at, axis);
  const depth = holeSeatDepth(f.diameter, profile);
  const section = r.draw([0, 0]).lineTo([radius, 0]).lineTo([f.diameter / 2, depth]).lineTo([0, depth]).close();
  const cutter = section.sketchOnPlane('XZ').revolve([0, 0, 1]);
  return placeCutter(cutter as Body, f.at, axis);
}

const plainHole = (feature: Feature): feature is Hole => feature.op === 'hole' && !feature.profile && !feature.preset && !feature.positions && !feature.entry;

function cutHole(r: Replicad, stock: Body, f: Hole, check: boolean, trace?: Trace): Body {
  const direction = unit(f.axis ?? [0, 0, -1]);
  if (f.entry) f = { ...f, at: faceEntry(r, stock, f.at, direction) };
  let toolHole = f;
  if (check && !f.depth) {
    // A wizard position is a directed entry face. Stop past the furthest stock corner.
    const bounds = stock.boundingBox.bounds;
    const far = direction.reduce((sum, n, k) => sum + n * (bounds[n >= 0 ? 1 : 0][k] - f.at[k]), 0);
    if (far <= 1e-6) throw new Error('The drilling direction points away from the material.');
    toolHole = { ...f, depth: far + 1 };
  }
  const cut = (body: Body, tool: Body) => combine(body, tool, 'cut', trace);
  const drilled = cut(stock, drill(r, toolHole));
  if (check && r.measureVolume(stock) - r.measureVolume(drilled) < 1e-8) throw new Error('The hole removes no material at this position.');
  if (f.profile?.type === 'tapped') return f.profile.representation ? tapBore(r, drilled, f, f.profile, cut) : drilled;
  if (!f.profile) return drilled;
  if (check && availableRun(r, drilled, f.at, direction, f.diameter, true) <= holeSeatDepth(f.diameter, f.profile) + 1e-6) throw new Error('The screw seat must fit inside the actual thickness at the selected entry face.');
  const recessed = cut(drilled, seat(r, f, f.profile));
  if (check && r.measureVolume(drilled) - r.measureVolume(recessed) < 1e-8) throw new Error('The screw seat must enter the material from its selected face.');
  return recessed;
}

/**
 * The holes of a run that can be cut together, as one tool: those along one axis that stand clear of each other.
 * A circuit board has a few hundred drills (brief 181); one boolean with all of them takes a fraction of the time
 * of one boolean each. Holes that overlap, or run another way, are cut one by one as before — a tool that cuts
 * itself is not something the kernel promises an answer for.
 */
function together(run: Hole[]): Set<Hole> {
  const axis = unit(run[0].axis ?? [0, 0, -1]);
  const along = (f: Hole) => { const a = unit(f.axis ?? [0, 0, -1]); return Math.abs(a[0] * axis[0] + a[1] * axis[1] + a[2] * axis[2]) > 0.999999; };
  // Where a hole's axis meets the plane through the origin square to the axis.
  const foot = (f: Hole): Vec3 => { const d = f.at[0] * axis[0] + f.at[1] * axis[1] + f.at[2] * axis[2]; return [f.at[0] - d * axis[0], f.at[1] - d * axis[1], f.at[2] - d * axis[2]]; };
  const picked: { at: Vec3; radius: number; hole: Hole }[] = [];
  for (const hole of run) {
    if (!along(hole)) continue;
    const at = foot(hole), radius = hole.diameter / 2;
    if (picked.every((p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]) > p.radius + radius + 0.01)) picked.push({ at, radius, hole });
  }
  return new Set(picked.length >= 4 ? picked.map((p) => p.hole) : []);
}

async function apply(r: Replicad, body: Body | null, f: Feature, assets: Record<string, Uint8Array>, trace?: Trace): Promise<Body> {
  const add = (shape: Body, mode?: Mode) => combine(body, shape, mode, trace);
  switch (f.op) {
    case 'box': {
      const c = f.center ?? [0, 0, 0];
      const h = [f.size[0] / 2, f.size[1] / 2, f.size[2] / 2];
      return add(r.makeBox([c[0] - h[0], c[1] - h[1], c[2] - h[2]], [c[0] + h[0], c[1] + h[1], c[2] + h[2]]), f.mode);
    }
    case 'cylinder':
      return add(r.makeCylinder(f.radius, f.height, f.base ?? [0, 0, 0], f.axis ?? [0, 0, 1]), f.mode);
    case 'sphere': {
      const ball = r.makeSphere(f.radius);
      return add(f.center ? ball.translate(f.center) : ball, f.mode);
    }
    case 'body':
      return add(await evaluate(r, f.features, assets, trace?.history, trace?.path), f.mode);
    case 'extrude': {
      const plane = f.plane ?? 'XY';
      const sketch = sketchOnPlane(r, f.sketch, plane, f.offset);
      return add(sketch.extrude(pull(plane, f.height)), f.mode);
    }
    case 'revolve': {
      const sketch = sketchOnPlane(r, f.sketch, 'XZ');
      return add(sketch.revolve([0, 0, 1], { angle: f.angle ?? 360 }), f.mode);
    }
    case 'hole': {
      let stock = need(body, f.op);
      const check = !!(f.entry || f.preset || f.positions?.length || (f.profile?.type === 'tapped' && f.profile.representation));
      for (const [i, hole] of individualHoles(f).entries()) {
        try { stock = cutHole(r, stock, hole, check, trace); }
        catch (error) {
          if (!f.positions?.length || !(error instanceof Error)) throw error;
          throw new Error(`Position ${i + 1}: ${error.message}`);
        }
      }
      return stock;
    }
    case 'externalThread': {
      const stock = need(body, f.op);
      return externalThread(r, stock, f, (left, right) => combine(left, right, 'cut', trace),
        trace ? (faceId) => trace.history.include(stock, faceId, trace.path) : undefined);
    }
    case 'fillet':
    case 'chamfer': {
      const stock = need(body, f.op);
      const select = edgeFinder(f.edges);
      if (trace) return trace.history.finish(stock, f, select ? select(new r.EdgeFinder()).find(stock) : stock.edges, trace.path);
      return f.op === 'fillet' ? stock.fillet(f.radius, select) : stock.chamfer(f.distance, select);
    }
    case 'shell': {
      const stock = need(body, f.op);
      const result = stock.shell(f.thickness, (face) => face.inPlane(f.open, onPlane(f.open, f.at)));
      return trace ? trace.history.shell(stock, result, trace.path) : result;
    }
    case 'translate':
    case 'rotate': {
      const stock = need(body, f.op);
      if (trace) return trace.history.move(stock, f, trace.path);
      return f.op === 'translate' ? stock.translate(f.by) : stock.rotate(f.angle, f.about ?? [0, 0, 0], f.axis ?? [0, 0, 1]);
    }
    case 'step': {
      const bytes = assets[f.asset];
      if (!bytes) throw new Error(`Model asset "${f.asset}" is missing from the asset store.`);
      if (f.asset.endsWith('.stl')) return add(importStl(r, bytes), f.mode);
      return add((await r.importSTEP(new Blob([bytes as BlobPart]))) as Body, f.mode);
    }
  }
}

/** Replays a feature list into one solid. Errors say which feature failed. */
export async function evaluate(r: Replicad, features: Feature[], assets: Record<string, Uint8Array>, history?: FaceHistory, parent: number[] = []): Promise<Body> {
  let body: Body | null = null;
  // Holes already cut with others of their run.
  const done = new Set<Feature>();
  for (const [i, f] of features.entries()) {
    if (done.has(f)) continue;
    try {
      const trace = history && { history, path: [...parent, i] };
      if (plainHole(f) && body) {
        let end = i;
        while (end + 1 < features.length && plainHole(features[end + 1])) end++;
        const batch = end > i ? together(features.slice(i, end + 1) as Hole[]) : new Set<Hole>();
        if (batch.size) {
          const tools = [...batch].map((hole) => {
            const tool = drill(r, hole);
            return history ? history.tag(tool, [...parent, features.indexOf(hole, i)]) : tool;
          });
          const tool = history ? history.compound(tools) : r.makeCompound(tools) as Body;
          body = combine(body, tool, 'cut', trace);
          for (const hole of batch) done.add(hole);
          if (done.has(f)) continue;
        }
      }
      body = await apply(r, body, f, assets, trace);
    } catch (e) {
      // The kernel throws raw C++ exception pointers; only our own errors carry a message.
      const why = e instanceof Error ? e.message : 'the geometry kernel rejected it — check the sizes, and that the selected edges or faces exist';
      throw new Error(why.startsWith('features[') ? `features[${i}] (${f.op}) → ${why}` : `features[${i}] (${f.op}): ${why}`);
    }
  }
  if (!body) throw new Error('The feature list produced no body.');
  return body;
}
