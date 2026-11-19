import { durationText } from '../slicing';
import { WORK, type Box3, type Toolpath, type ToolpathProcess } from './types';

/** The machine a program is for, as far as it matters here: what it can reach. */
export interface ToolpathMachine {
  name: string;
  kind: string;
  /** A printer's build volume, a mill's travel, a laser's bed, mm: x, y, z. */
  size: number[];
}

export interface ToolpathFinding {
  severity: 'info' | 'warning';
  text: string;
}

/** What a program does, in numbers and words: what agents are given, and what the preview's panel shows. */
export interface ToolpathSummary {
  process: ToolpathProcess;
  lines: number;
  moves: number;
  /** A printer's layers; a mill's depth levels. */
  layers: number;
  layer_height_mm?: number;
  first_layer_mm?: number;
  bounds_mm: Box3 | null;
  size_mm: [number, number, number] | null;
  time_s: number;
  time_source: 'slicer' | 'feed';
  feed_time_s: number;
  slicer_time_s?: number;
  filament_mm?: number;
  work_mm: number;
  travel_mm: number;
  features: { name: string; work: boolean; time_s: number; share: number; length_mm: number }[];
  tools: number[];
  tool_diameters_mm: Record<number, number>;
  findings: ToolpathFinding[];
  notes: string[];
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const mm = (v: number) => `${round(v, 1)} mm`;

/** The layer height most layers have: the step between them that comes most often. */
function commonStep(z: Float32Array): number | undefined {
  const counts = new Map<number, number>();
  for (let i = 1; i < z.length; i++) {
    const step = round(z[i] - z[i - 1], 3);
    if (step > 0) counts.set(step, (counts.get(step) ?? 0) + 1);
  }
  let best: number | undefined;
  for (const [step, n] of counts) if (best === undefined || n > (counts.get(best) ?? 0)) best = step;
  return best;
}

export function summarizeToolpath(tp: Toolpath, machine?: ToolpathMachine): ToolpathSummary {
  const box = tp.bounds.part;
  const size = box ? (box.max.map((v, a) => round(v - box.min[a])) as [number, number, number]) : null;
  const total = tp.totals.time_s || 1;
  const findings: ToolpathFinding[] = [];
  if (tp.bounds.work && machine) findings.push(...reach(tp, tp.bounds.work, machine));
  if (tp.process === 'unknown') findings.push({ severity: 'warning', text: 'Nothing in this program lays down or cuts material: no extrusion and no feed move.' });
  if (tp.timeSource === 'feed' && tp.process !== 'unknown') findings.push({ severity: 'info', text: `The time is worked out at the commanded feeds${tp.process === 'subtractive' ? ', and rapids at 5000 mm/min' : ''}, without acceleration: a machine takes longer. ${durationText(tp.totals.feed_time_s)} at least.` });
  return {
    process: tp.process,
    lines: tp.totals.lines,
    moves: tp.count,
    layers: tp.layerZ.length,
    ...(tp.process === 'additive' && tp.layerZ.length > 1 ? { layer_height_mm: commonStep(tp.layerZ) } : {}),
    ...(tp.process === 'additive' && tp.layerZ.length ? { first_layer_mm: round(tp.layerZ[0], 3) } : {}),
    bounds_mm: box && { min: box.min.map((v) => round(v)) as Box3['min'], max: box.max.map((v) => round(v)) as Box3['max'] },
    size_mm: size,
    time_s: Math.round(tp.totals.time_s),
    time_source: tp.timeSource,
    feed_time_s: Math.round(tp.totals.feed_time_s),
    ...(tp.totals.slicer_time_s ? { slicer_time_s: tp.totals.slicer_time_s } : {}),
    ...(tp.process === 'additive' ? { filament_mm: round(tp.totals.filament_mm, 1) } : {}),
    work_mm: round(tp.totals.work_mm, 1),
    travel_mm: round(tp.totals.travel_mm, 1),
    features: tp.features
      .map((f) => ({ name: f.name, work: f.work, time_s: Math.round(f.time_s), share: round(f.time_s / total, 3), length_mm: round(f.length_mm, 1) }))
      .sort((a, b) => b.time_s - a.time_s),
    tools: tp.tools,
    tool_diameters_mm: tp.toolDiameters,
    findings,
    notes: tp.notes,
  };
}

/**
 * Whether the work stays where the machine can do it: a printer's beads on its bed and under its height, a mill's cuts
 * within its travel. A printer's start code often lays a purge line just off the bed, where its maker means it to: said,
 * not called wrong.
 */
function reach(tp: Toolpath, box: Box3, machine: ToolpathMachine): ToolpathFinding[] {
  const out: ToolpathFinding[] = [];
  const [sx, sy, sz] = machine.size;
  if (tp.process === 'additive') {
    let outside = 0;
    let custom = 0;
    for (let i = 0; i < tp.count; i++) {
      if (tp.kind[i] !== WORK) continue;
      const x = tp.points[3 * i + 3];
      const y = tp.points[3 * i + 4];
      if (x < -0.5 || y < -0.5 || x > sx + 0.5 || y > sy + 0.5) {
        outside++;
        if (/custom|start|purge|prime/i.test(tp.features[tp.feature[i]].name)) custom++;
      }
    }
    if (outside) {
      const where = `x ${mm(box.min[0])} … ${mm(box.max[0])}, y ${mm(box.min[1])} … ${mm(box.max[1])}`;
      out.push(
        custom === outside
          ? { severity: 'info', text: `${outside} moves of the start code lay filament off the ${sx} × ${sy} mm bed (${where}): a purge line, where the printer's maker means it.` }
          : { severity: 'warning', text: `${outside} beads are off the ${sx} × ${sy} mm bed of ${machine.name} (${where}).` },
      );
    }
    if (box.max[2] > sz + 0.01) out.push({ severity: 'warning', text: `The print reaches ${mm(box.max[2])}, higher than ${machine.name}'s ${sz} mm.` });
  } else if (tp.process === 'subtractive') {
    const span = box.max.map((v, a) => v - box.min[a]);
    const axes = ['X', 'Y', 'Z'].filter((_, a) => span[a] > machine.size[a] + 0.01);
    if (axes.length) out.push({ severity: 'warning', text: `The cuts span ${span.map((v) => round(v, 1)).join(' × ')} mm: more than ${machine.name}'s travel of ${machine.size.join(' × ')} mm in ${axes.join(' and ')}.` });
  }
  return out;
}
