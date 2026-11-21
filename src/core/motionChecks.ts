import { codeOf } from './flow';
import { clampJointValue, jointUnit, joints } from './joints';
import { motionDuration, motionSpeeds, valuesAt } from './motion';
import type { Issue, ModuleLookup, Project } from './types';

/** How far apart the two ends of a repeating motion may be before it is called a jump (degrees or mm). */
const LOOP_TOLERANCE = 0.5;

/**
 * What can be wrong with a motion without simulating it: a keyframe outside a joint's
 * travel, a joint asked to move faster than its servo can turn, a repeating motion that
 * does not end where it starts. Collisions along a motion need the solids (check_motion).
 */
export function motionIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const issues: Issue[] = [];
  // A flow points at code by quoting it: when the code is rewritten the step must be pointed again.
  for (const motion of project.motions) {
    for (const step of motion.flow?.steps ?? []) {
      if (step.code && !codeOf(project, step)) issues.push({ severity: 'warning', code: 'motion.flow_code', message: `The flow of motion ${motion.name} says step "${step.title}" is done by code in ${step.code.partId}/${step.code.path}, but that text is no longer there. Point the step at the code again (set_motion_flow).` });
    }
  }
  const byId = new Map(joints(project).map((m) => [m.id, m]));

  for (const motion of project.motions) {
    for (const frame of motion.keyframes) {
      for (const [id, value] of Object.entries(frame.joints)) {
        const mate = byId.get(id);
        if (!mate || clampJointValue(mate.joint, value) === value) continue;
        const unit = jointUnit(mate.joint);
        issues.push({ severity: 'error', code: 'motion.limit', message: `Motion ${motion.name} sends joint ${mate.joint.name} to ${value}${unit} at ${frame.at} s, outside its travel of ${mate.joint.min} … ${mate.joint.max}${unit}.`, joint: id });
      }
    }

    for (const fastest of motionSpeeds(motion)) {
      const mate = byId.get(fastest.joint);
      const actuator = mate?.joint.actuator && project.parts.find((p) => p.id === mate.joint.actuator);
      const limit = actuator ? Number(lookup(actuator.moduleId)?.specs.speed_dps) : Number.NaN;
      if (!mate || !actuator || !(limit > 0) || fastest.speed <= limit) continue;
      issues.push({
        severity: 'warning',
        code: 'motion.too_fast',
        message: `Motion ${motion.name} needs joint ${mate.joint.name} to turn at ${Math.round(fastest.speed)}°/s between ${fastest.from} s and ${fastest.to} s; its servo ${actuator.id} turns ${limit}°/s at most, without load. Give that move more time.`,
        joint: mate.id,
        parts: [actuator.id],
      });
    }

    if (motion.loop && motion.keyframes.length > 1) {
      const [start, end] = [valuesAt(motion, 0), valuesAt(motion, motionDuration(motion))];
      const jumping = Object.keys(start).filter((id) => Math.abs(start[id] - end[id]) > LOOP_TOLERANCE);
      if (jumping.length) {
        const names = jumping.slice(0, 3).map((id) => byId.get(id)?.joint.name ?? id);
        issues.push({ severity: 'warning', code: 'motion.loop_jump', message: `Motion ${motion.name} repeats, but it does not end where it starts: ${names.join(', ')}${jumping.length > 3 ? ` and ${jumping.length - 3} more` : ''} would jump. Make the last keyframe equal the first.`, joint: jumping[0] });
      }
    }
  }
  return issues;
}
