import { footprintSize } from '@core/geometry';
import type { ModuleLookup, Project } from '@core/types';

const cameras = new Map<string, { x: number; y: number; k: number; fitted: boolean; revision: number }>();
/** Each physical board retains its own 2D camera and 3D preset revision. */
export function boardCamera(projectId: string, boardId: string) {
  const key = JSON.stringify([projectId, boardId]);
  let value = cameras.get(key);
  if (!value) { value = { x: 40, y: 40, k: 5, fitted: false, revision: 0 }; cameras.set(key, value); if (cameras.size > 64) cameras.delete(cameras.keys().next().value!); }
  return value;
}

export function boardDrawingBounds(project: Project, lookup: ModuleLookup) {
  let x0 = 0, y0 = 0, x1 = project.pcb.width, y1 = project.pcb.height;
  for (const part of project.parts) {
    const at = project.pcb.placements[part.id], def = lookup(part.moduleId);
    if (!at || !def) continue;
    const size = footprintSize(def), angle = at.rotation * Math.PI / 180;
    const halfX = (Math.abs(size.width * Math.cos(angle)) + Math.abs(size.height * Math.sin(angle))) / 2;
    const halfY = (Math.abs(size.width * Math.sin(angle)) + Math.abs(size.height * Math.cos(angle))) / 2;
    x0 = Math.min(x0, at.x - halfX); x1 = Math.max(x1, at.x + halfX);
    y0 = Math.min(y0, at.y - halfY - 3); y1 = Math.max(y1, at.y + halfY);
  }
  for (const trace of project.pcb.traces) for (const [x, y] of trace.points) { x0 = Math.min(x0, x - trace.width); x1 = Math.max(x1, x + trace.width); y0 = Math.min(y0, y - trace.width); y1 = Math.max(y1, y + trace.width); }
  return { x0: x0 - 5, y0: y0 - 7, x1: x1 + 5, y1: y1 + 5 };
}
