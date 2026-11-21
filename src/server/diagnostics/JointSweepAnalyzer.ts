import type { Interference } from '@core/interference';
import { jointUnit, joints, movingParts, poseAt, posedBetween, travelSamples, type JointMate, type PosedJoint } from '@core/joints';
import type { Issue, ModuleLookup, Project } from '@core/types';
import { mechanicalInputs, type Analyzer } from './Analyzer';
import type { InterferenceAnalyzer, PlacedPart } from './InterferenceAnalyzer';

/** Revolute joints are tested every this many degrees. */
const STEP_DEG = 15;
/** Prismatic joints are tested at this many points of their travel. */
const SLIDE_POINTS = 8;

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
    const step = joint.type === 'prismatic' ? Math.max((joint.max - joint.min) / SLIDE_POINTS, 0.5) : STEP_DEG;
    const samples = travelSamples(joint, step);
    const collisions: TravelReport['collisions'] = [];
    for (const value of samples) {
      if (isStale()) break;
      const poses = poseAt(project, lookup, { [mate.id]: value });
      const placed: PlacedPart[] = [];
      for (const part of project.parts) {
        const def = lookup(part.moduleId);
        // shortcut: screws and nuts ride inside the parts they hold and are only tested in the pose the robot stands in; test them here too if a design ever lets a fastener stick out into a neighbour's path.
        if (def && part.visible !== false && !part.route && def.category !== 'fastener') placed.push({ id: part.id, def, pose: poses.get(part.id)! });
      }
      const { hits } = await this.interference.check(placed, isStale, crosses);
      if (!hits.length) continue;
      const hit = hits.reduce((worst, h) => (h.volume_mm3 > worst.volume_mm3 ? h : worst));
      const posed = posedBetween(project, mate.id, hit.a, hit.b);
      collisions.push({ value, hit, ...(posed.length ? { posed } : {}) });
    }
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
