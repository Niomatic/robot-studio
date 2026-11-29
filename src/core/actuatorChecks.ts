import { resolveActuator } from './actuators';
import { jointTravelPerRev } from './transmission';
import type { Issue, ModuleLookup, Project } from './types';

export function actuatorIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  return project.mates.flatMap((mate): Issue[] => {
    const joint = mate.joint;
    if (!joint?.actuator) return [];
    const part = parts.get(joint.actuator);
    const model = resolveActuator(part, part && lookup(part.moduleId)).profile;
    if (model && joint.type === 'prismatic' && !jointTravelPerRev(project, lookup, joint)) return [{ severity: 'info', code: 'actuator.transmission_missing', joint: mate.id, parts: [joint.actuator], message: `The rotary profile of ${joint.actuator} needs a linear transmission for joint ${joint.name}: name the pulley, lead screw or pinion that drives it as the joint's transmission.` }];
    if (model) return [];
    return [{ severity: 'info', code: 'actuator.model_missing', joint: mate.id, parts: [joint.actuator], message: `Joint ${joint.name} has no actuator model. Give ${joint.actuator} its stall torque and no-load speed.` }];
  });
}
