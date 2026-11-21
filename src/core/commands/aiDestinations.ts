import {
  MAX_AI_DESTINATIONS, aiDestinationOf, checkedAiDestination, listAiDestinations, selectedAiDestination, type AiDestination,
} from '../ai/destinations';
import { aiModelOf } from '../ai/models';
import type { Project } from '../types';

export type AiDestinationCommand =
  | { type: 'ai.destination.set'; destination: AiDestination }
  | { type: 'ai.destination.select'; model: string; destination: string | null };

export function applyAiDestinationCommand(project: Project, command: AiDestinationCommand): Record<string, unknown> {
  if (command.type === 'ai.destination.select') {
    const model = aiModelOf(project, command.model);
    if (command.destination === null) delete model.destination;
    else model.destination = aiDestinationOf(project, command.destination).id;
    return { model: model.id, destination: selectedAiDestination(project, model) };
  }

  const destination = checkedAiDestination(command.destination);
  const entries = project.aiDestinations ?? [];
  const previous = entries.findIndex((item) => item.id === destination.id);
  if (previous === -1 && entries.length >= MAX_AI_DESTINATIONS) {
    throw new Error(`A project can define up to ${MAX_AI_DESTINATIONS} destinations.`);
  }
  if (listAiDestinations(project).some((item) => item.id !== destination.id && item.name.toLowerCase() === destination.name.toLowerCase())) {
    throw new Error('Another destination already uses that name.');
  }
  project.aiDestinations = previous === -1 ? [...entries, destination] : entries.with(previous, destination);
  return { destination };
}
