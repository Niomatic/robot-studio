import { joints } from '../joints';
import type { Issue, ModuleLookup, Project } from '../types';
import { controllerReach } from './drive';

/**
 * What the design owes its programs: a joint that something drives but that no controller of the robot can
 * command — its servo's signal reaches neither a controller's pin nor a driver a controller is wired to. One
 * finding for all of them, and only once the robot has a controller: before that nothing can be programmed anyway.
 */
export function codegenIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const controllers = project.parts.filter((p) => lookup(p.moduleId)?.programmable);
  const driven = joints(project).filter((m) => m.joint.actuator);
  if (!controllers.length || !driven.length) return [];
  const reaches = controllers.map((c) => controllerReach(project, lookup, c.id));
  const lost = driven.filter((m) => reaches.every((r) => r.driveOf(m.joint.actuator).via === 'none'));
  if (!lost.length) return [];
  const names = lost.slice(0, 6).map((m) => m.joint.name).join(', ');
  return [
    {
      severity: 'info',
      code: 'code.joint_unreachable',
      message: `${lost.length} driven joint${lost.length === 1 ? '' : 's'} cannot be commanded by any controller yet (${names}${lost.length > 6 ? ', …' : ''}): wire the signal of what drives ${lost.length === 1 ? 'it' : 'each'} to a pin of a controller, or to a driver a controller is wired to.`,
      parts: lost.map((m) => m.joint.actuator!),
    },
  ];
}
