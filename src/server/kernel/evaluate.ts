import type { EdgeSelector, Feature, Mode, PlaneName, Sketch } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { Replicad } from './occt';

type Body = import('replicad').Shape3D;
type Finder = import('replicad').EdgeFinder;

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

function draw(r: Replicad, s: Sketch) {
  let d: import('replicad').Drawing;
  if (s.type === 'rect') d = r.drawRoundedRectangle(s.width, s.height, s.radius ?? 0);
  else if (s.type === 'circle') d = r.drawCircle(s.radius);
  else {
    let pen = r.draw(s.points[0]);
    for (const p of s.points.slice(1)) pen = pen.lineTo(p);
    d = pen.close();
  }
  return s.at ? d.translate(s.at[0], s.at[1]) : d;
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

function combine(body: Body | null, shape: Body, mode: Mode | undefined): Body {
  if (!body) return shape;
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
  return r.makeCylinder(f.diameter / 2, f.depth ?? THROUGH, base, a) as Body;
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

async function apply(r: Replicad, body: Body | null, f: Feature, assets: Record<string, Uint8Array>): Promise<Body> {
  switch (f.op) {
    case 'box': {
      const c = f.center ?? [0, 0, 0];
      const h = [f.size[0] / 2, f.size[1] / 2, f.size[2] / 2];
      return combine(body, r.makeBox([c[0] - h[0], c[1] - h[1], c[2] - h[2]], [c[0] + h[0], c[1] + h[1], c[2] + h[2]]), f.mode);
    }
    case 'cylinder':
      return combine(body, r.makeCylinder(f.radius, f.height, f.base ?? [0, 0, 0], f.axis ?? [0, 0, 1]), f.mode);
    case 'sphere': {
      const ball = r.makeSphere(f.radius);
      return combine(body, f.center ? ball.translate(f.center) : ball, f.mode);
    }
    case 'body':
      return combine(body, await evaluate(r, f.features, assets), f.mode);
    case 'extrude': {
      const plane = f.plane ?? 'XY';
      const sketch = draw(r, f.sketch).sketchOnPlane(plane, onPlane(plane, f.offset ?? 0)) as import('replicad').Sketch;
      return combine(body, sketch.extrude(pull(plane, f.height)), f.mode);
    }
    case 'revolve': {
      const sketch = draw(r, f.sketch).sketchOnPlane('XZ') as import('replicad').Sketch;
      return combine(body, sketch.revolve([0, 0, 1], { angle: f.angle ?? 360 }), f.mode);
    }
    case 'hole':
      return need(body, f.op).cut(drill(r, f));
    case 'fillet':
      return need(body, f.op).fillet(f.radius, edgeFinder(f.edges));
    case 'chamfer':
      return need(body, f.op).chamfer(f.distance, edgeFinder(f.edges));
    case 'shell':
      return need(body, f.op).shell(f.thickness, (face) => face.inPlane(f.open, onPlane(f.open, f.at)));
    case 'translate':
      return need(body, f.op).translate(f.by);
    case 'rotate':
      return need(body, f.op).rotate(f.angle, f.about ?? [0, 0, 0], f.axis ?? [0, 0, 1]);
    case 'step': {
      const bytes = assets[f.asset];
      if (!bytes) throw new Error(`STEP asset "${f.asset}" is missing from the asset store.`);
      return combine(body, (await r.importSTEP(new Blob([bytes as BlobPart]))) as Body, f.mode);
    }
  }
}

/** Replays a feature list into one solid. Errors say which feature failed. */
export async function evaluate(r: Replicad, features: Feature[], assets: Record<string, Uint8Array>): Promise<Body> {
  let body: Body | null = null;
  // Holes already cut with others of their run.
  const done = new Set<Feature>();
  for (const [i, f] of features.entries()) {
    if (done.has(f)) continue;
    try {
      if (f.op === 'hole' && body) {
        let end = i;
        while (end + 1 < features.length && features[end + 1].op === 'hole') end++;
        const batch = end > i ? together(features.slice(i, end + 1) as Hole[]) : new Set<Hole>();
        if (batch.size) {
          body = body.cut(r.makeCompound([...batch].map((hole) => drill(r, hole))) as Body);
          for (const hole of batch) done.add(hole);
          if (done.has(f)) continue;
        }
      }
      body = await apply(r, body, f, assets);
    } catch (e) {
      // The kernel throws raw C++ exception pointers; only our own errors carry a message.
      const why = e instanceof Error ? e.message : 'the geometry kernel rejected it — check the sizes, and that the selected edges or faces exist';
      throw new Error(why.startsWith('features[') ? `features[${i}] (${f.op}) → ${why}` : `features[${i}] (${f.op}): ${why}`);
    }
  }
  if (!body) throw new Error('The feature list produced no body.');
  return body;
}
