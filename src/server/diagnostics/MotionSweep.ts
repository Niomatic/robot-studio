import type { Interference } from '@core/interference';
import { joints, movingParts, poseAt } from '@core/joints';
import { motionDuration, motionJoints, motionSamples, valuesAt } from '@core/motion';
import type { ModuleLookup, Motion, Project } from '@core/types';
import type { InterferenceAnalyzer, PlacedPart } from './InterferenceAnalyzer';

/** What playing a motion through the solids found. */
export interface MotionReport {
  motion: string;
  name: string;
  duration_s: number;
  /** Moments tested, and how far any joint moves between two of them at most. */
  tested: number;
  step: number;
  /** Moments at which parts run into each other, with the worst hit at each. */
  collisions: { at: number; hit: Interference }[];
  /** False when the test was cut short because the design changed meanwhile. */
  complete: boolean;
}

/**
 * Plays a motion through the real solids: all of its joints move together, and at every
 * moment the parts that move are tested against everything else. This is what finds two
 * legs swinging into each other — which testing one joint at a time cannot.
 */
export class MotionSweep {
  constructor(private interference: InterferenceAnalyzer) {}

  async check(project: Project, lookup: ModuleLookup, motion: Motion, isStale: () => boolean = () => false, step = 10): Promise<MotionReport> {
    const moved = new Set(motionJoints(motion));
    const moving = new Set(joints(project).filter((m) => moved.has(m.id)).flatMap((m) => movingParts(project, m)));
    const involved = (a: string, b: string) => moving.has(a) || moving.has(b);
    const times = motionSamples(motion, step);
    const collisions: MotionReport['collisions'] = [];
    let tested = 0;
    for (const at of times) {
      if (isStale()) break;
      const poses = poseAt(project, lookup, valuesAt(motion, at));
      const placed: PlacedPart[] = [];
      for (const part of project.parts) {
        const def = lookup(part.moduleId);
        // shortcut: as in the joint travel test, screws and nuts ride inside the parts they hold and are left out.
        if (def && part.visible !== false && !part.route && def.category !== 'fastener') placed.push({ id: part.id, def, pose: poses.get(part.id)! });
      }
      const { hits } = await this.interference.check(placed, isStale, involved);
      if (hits.length) collisions.push({ at, hit: hits.reduce((worst, h) => (h.volume_mm3 > worst.volume_mm3 ? h : worst)) });
      tested++;
    }
    return { motion: motion.id, name: motion.name, duration_s: motionDuration(motion), tested, step, collisions, complete: tested === times.length };
  }
}
