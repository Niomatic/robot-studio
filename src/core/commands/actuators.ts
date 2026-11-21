import { normalizeActuator, resolveActuator, type ActuatorProfile } from '../actuators';
import type { ModuleLookup, Project } from '../types';
import { defOf, partOf } from './shared';

export type ActuatorCommand = { type: 'actuator.set'; partId: string; profile: ActuatorProfile | null };

export function setActuator(project: Project, command: ActuatorCommand, lookup: ModuleLookup): Record<string, unknown> {
  const part = partOf(project, command.partId);
  const def = defOf(lookup, part.moduleId);
  if (command.profile === null) delete part.actuator;
  else {
    if (def.category !== 'motor' && !def.actuator && !project.mates.some((mate) => mate.joint?.actuator === part.id)) {
      throw new Error(`${part.name} is neither a motor nor the actuator of a joint.`);
    }
    part.actuator = normalizeActuator(command.profile);
  }
  return { partId: part.id, override: part.actuator ?? null, ...resolveActuator(part, def) };
}
