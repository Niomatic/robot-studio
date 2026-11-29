import { validateProjectCoverDataUrl } from '../projectCover';
import type { Project, Projection } from '../types';

/** Commands on the project itself. `projection` is how the views of its drawings are laid out; `fixedBase` fastens the robot to the world. */
export type ProjectCommand =
  | { type: 'project.meta'; name?: string; description?: string; projection?: Projection; fixedBase?: boolean }
  | { type: 'project.cover.set'; imageDataUrl: string | null };

export function applyProjectCommand(p: Project, cmd: ProjectCommand): Record<string, unknown> {
  if (cmd.type === 'project.cover.set') {
    if (cmd.imageDataUrl === null) delete p.coverImageDataUrl;
    else p.coverImageDataUrl = validateProjectCoverDataUrl(cmd.imageDataUrl);
    return { hasCustomCover: p.coverImageDataUrl !== undefined };
  }
  if (cmd.name !== undefined) {
    if (!cmd.name.trim()) throw new Error('Project name cannot be empty.');
    p.name = cmd.name.trim();
  }
  if (cmd.description !== undefined) p.description = cmd.description;
  if (cmd.projection !== undefined) {
    if (cmd.projection !== 'first' && cmd.projection !== 'third') throw new Error('projection must be "first" (ISO) or "third" (ASME).');
    p.projection = cmd.projection;
  }
  if (cmd.fixedBase === true) {
    if (p.driveBase) throw new Error('A robot with a drive base stands free on its wheels. Clear the drive base before fastening the robot to the world.');
    p.fixedBase = true;
  } else if (cmd.fixedBase === false) delete p.fixedBase;
  return { name: p.name, projection: p.projection ?? 'first', fixedBase: p.fixedBase === true };
}
