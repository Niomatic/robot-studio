import type { Project } from '../types';

/** Commands on the project itself. */
export type ProjectCommand = { type: 'project.meta'; name?: string; description?: string };

export function applyProjectCommand(p: Project, cmd: ProjectCommand): Record<string, unknown> {
  if (cmd.name !== undefined) {
    if (!cmd.name.trim()) throw new Error('Project name cannot be empty.');
    p.name = cmd.name.trim();
  }
  if (cmd.description !== undefined) p.description = cmd.description;
  return { name: p.name };
}
