import type { Interference } from '@core/interference';
import { jointUnit, joints, movingParts, poseAt, posedBetween, travelSamples, type JointMate, type PosedJoint } from '@core/joints';
import { portWorld } from '@core/mate';
import { crossingSamples, meetingWindows } from '@core/travelWindows';
import type { Issue, ModuleLookup, Project } from '@core/types';
import { mechanicalInputs, type Analyzer } from './Analyzer';
import type { InterferenceAnalyzer, PlacedPart } from './InterferenceAnalyzer';

/** Revolute joints are tested every this many degrees. */
const STEP_DEG = 15;
/** Prismatic joints are tested at this many points of their travel. */
const SLIDE_POINTS = 8;
/** Where a collision starts and ends is found to within this fraction of a step. */
const EDGE_STEPS = 8;

/** What testing one joint across its travel found. */
export interface TravelReport {
  joint: string;
  name: string;
  min?: number;
  max?: number;
  value: number;
  /**
   * Tested values at which the moving parts hit something, with the worst hit at each — and, when there are any,
   * the other joints away from rest that move one of the two parts: the hit happens in the pose they give.
   */
  collisions: { value: number; hit: Interference; posed?: PosedJoint[] }[];
  /** The stretch of collision-free tested values around where the joint stands now; null when it collides right now. */
  free: { from: number; to: number } | null;
}

/**
 * Moves every joint through its travel, one at a time with the others standing still,
 * and tests the parts it carries against the rest of the robot. This is what finds
 * "the leg jams against the frame at 60°" before anything is built.
 */
export class JointSweepAnalyzer implements Analyzer {
  readonly id = 'joint-travel';
  readonly label = 'Joint travel';
  readonly depends = mechanicalInputs;

  constructor(private interference: InterferenceAnalyzer) {}

  private async sweepOne(project: Project, lookup: ModuleLookup, mate: JointMate, isStale: () => boolean): Promise<TravelReport> {
    const { joint } = mate;
    const moving = new Set(movingParts(project, mate));
    const crosses = (a: string, b: string) => moving.has(a) !== moving.has(b);
    const parts: PlacedPart[] = [];
    for (const part of project.parts) {
      const def = lookup(part.moduleId);
      // shortcut: screws and nuts ride inside the parts they hold and are only tested in the pose the robot stands in; test them here too if a design ever lets a fastener stick out into a neighbour's path.
      if (def && part.visible !== false && !part.route && def.category !== 'fastener') parts.push({ id: part.id, def, pose: part });
    }
    const step = joint.type === 'prismatic' ? Math.max((joint.max - joint.min) / SLIDE_POINTS, 0.5) : STEP_DEG;
    const samples = travelSamples(joint, step);
    // A thin part crossing a thin part between two steps is never seen at a step: test where their boxes meet too.
    // shortcut: judged by whole-part boxes, so a thin tab of a part with a long box can still cross a thin part between steps; split by primitives if a design shows it.
    const base = project.parts.find((p) => p.id === mate.a.partId);
    const port = base && lookup(base.moduleId)?.ports?.find((p) => p.id === mate.a.portId);
    if (port) {
      const windows = meetingWindows(joint, portWorld(base, port), parts.filter((p) => moving.has(p.id)), parts.filter((p) => !moving.has(p.id)), samples[0], samples[samples.length - 1]);
      samples.push(...crossingSamples(samples, windows));
    }
    const collisions: TravelReport['collisions'] = [];
    const test = async (value: number) => {
      const poses = poseAt(project, lookup, { [mate.id]: value });
      const { hits } = await this.interference.check(parts.map((p) => ({ ...p, pose: poses.get(p.id)! })), isStale, crosses);
      if (!hits.length) return;
      const hit = hits.reduce((worst, h) => (h.volume_mm3 > worst.volume_mm3 ? h : worst));
      const posed = posedBetween(project, mate.id, hit.a, hit.b);
      collisions.push({ value, hit, ...(posed.length ? { posed } : {}) });
    };
    for (const value of samples) {
      if (isStale()) break;
      await test(value);
    }
    // Close in on where each collision starts and ends: halve every gap between a value that collides and one that does not.
    for (let gaps = true; gaps && !isStale(); ) {
      samples.sort((a, b) => a - b);
      const hit = new Set(collisions.map((c) => c.value));
      const halves = samples.slice(1).flatMap((v, i) => (hit.has(v) !== hit.has(samples[i]) && v - samples[i] > step / EDGE_STEPS ? [Math.round(((v + samples[i]) / 2) * 100) / 100] : []));
      gaps = halves.length > 0;
      for (const value of halves) {
        if (isStale()) break;
        samples.push(value);
        await test(value);
      }
    }
    samples.sort((a, b) => a - b);
    collisions.sort((a, b) => a.value - b.value);
    const blocked = new Set(collisions.map((c) => c.value));
    let free: TravelReport['free'] = null;
    if (!blocked.has(joint.value)) {
      const at = samples.indexOf(joint.value);
      let [lo, hi] = [at, at];
      while (lo > 0 && !blocked.has(samples[lo - 1])) lo--;
      while (hi < samples.length - 1 && !blocked.has(samples[hi + 1])) hi++;
      free = { from: samples[lo], to: samples[hi] };
    }
    const limits = joint.type === 'continuous' ? {} : { min: joint.min, max: joint.max };
    return { joint: mate.id, name: joint.name, ...limits, value: joint.value, collisions, free };
  }

  /** Tests the given joints (default: all of them) across their travel. */
  async sweep(project: Project, lookup: ModuleLookup, isStale: () => boolean = () => false, only?: string[]): Promise<TravelReport[]> {
    const reports: TravelReport[] = [];
    for (const mate of joints(project)) {
      if (only && !only.includes(mate.id)) continue;
      if (isStale()) break;
      reports.push(await this.sweepOne(project, lookup, mate, isStale));
    }
    return reports;
  }

  async analyze(project: Project, lookup: ModuleLookup, isStale: () => boolean): Promise<Issue[]> {
    const issues: Issue[] = [];
    const nameOf = (id: string) => lookup(project.parts.find((p) => p.id === id)?.moduleId ?? '')?.name ?? id;
    for (const report of await this.sweep(project, lookup, isStale)) {
      // A clash at the pose the robot stands in is already reported as an interference.
      const elsewhere = report.collisions.filter((c) => c.value !== report.value);
      if (!elsewhere.length) continue;
      const mate = joints(project).find((m) => m.id === report.joint)!;
      const unit = jointUnit(mate.joint);
      const worst = elsewhere.reduce((a, b) => (b.hit.volume_mm3 > a.hit.volume_mm3 ? b : a));
      const values = elsewhere.map((c) => c.value);
      const span = values.length > 1 ? `between ${Math.min(...values)}${unit} and ${Math.max(...values)}${unit}` : `at ${values[0]}${unit}`;
      const free = report.free ? ` It moves freely from ${report.free.from}${unit} to ${report.free.to}${unit}.` : '';
      // Without this a clash with a neighbour turned towards it reads like a fault of the design.
      const pose = worst.posed
        ? ` It depends on the pose: ${worst.posed.map((p) => `${p.part} moves with ${p.name} (${p.joint}), which stands at ${p.value}${p.unit}, not at rest (${p.rest}${p.unit})`).join('; ')}.`
        : '';
      const travel = mate.joint.type === 'continuous' ? 'a full turn' : `its travel of ${report.min} … ${report.max}${unit}`;
      issues.push({
        severity: 'error',
        code: 'joint.collision',
        message: `Joint ${report.name} (${report.joint}) cannot use ${travel}: ${span}, ${worst.hit.a} (${nameOf(worst.hit.a)}) runs into ${worst.hit.b} (${nameOf(worst.hit.b)}) — ${worst.hit.volume_mm3.toFixed(1)} mm³ at ${worst.value}${unit}.${free}${pose}`,
        parts: [worst.hit.a, worst.hit.b],
        joint: report.joint,
        at: worst.hit.at,
        volume_mm3: worst.hit.volume_mm3,
      });
    }
    return issues;
  }
}
