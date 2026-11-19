import { useMemo } from 'react';
import { partIdsInside, partsIn } from '@core/assembly';
import type { WrittenStep } from '@core/build';
import { groupOf } from '@core/groups';
import type { ModuleLookup, Project } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { hash, useScenePicture, type ScenePart } from '@/three/partPictures';

/**
 * Parts drawn where they stand in the robot (brief 214): a sub-assembly as it is built, or a step of putting the robot
 * together — its parts in their colours and where they go faded round them — so that a person sees what they
 * are building before they read about it.
 */

/** The parts of a scene, by designator; those in `ghosts` are drawn faded. Wires and a board's test pads are left out. */
export function sceneParts(project: Project, lookup: ModuleLookup, ids: string[], ghosts: string[] = []): ScenePart[] {
  const byId = new Map(project.parts.map((p) => [p.id, p]));
  const out: ScenePart[] = [];
  const add = (id: string, ghost: boolean) => {
    const part = byId.get(id);
    const def = part && lookup(part.moduleId);
    if (!part || !def || def.boardLand || groupOf(part, def) === 'wiring') return;
    out.push({ def, position: part.position, rotation: part.rotation, ...(ghost ? { ghost } : {}) });
  };
  for (const id of ids) add(id, false);
  const own = out.length;
  for (const id of ghosts) if (!ids.includes(id)) add(id, true);
  // Nothing of its own to show (a step that lays wires): what is round it, in its colours.
  return own ? out : out.map(({ ghost: _, ...part }) => part);
}

/**
 * What the picture of an assembly step shows: its parts in colour and where they go, faded round them — the sub-assembly
 * it works on, else the robot. A step that does the same in several alike sub-assemblies (a bearing into each of six
 * legs) is shown in the first of them, and says so.
 */
export function stepScene(project: Project, step: WrittenStep): { ids: string[]; ghosts: string[]; where?: string } {
  const assemblies = new Map(project.assemblies.map((a) => [a.id, a]));
  const top = (id: string): string | null => {
    let at = project.parts.find((p) => p.id === id)?.assemblyId;
    let last: string | null = null;
    while (at) {
      last = at;
      at = assemblies.get(at)?.parentId;
    }
    return last;
  };
  let ids = step.parts;
  let scope = step.assemblyId ?? null;
  let where: string | undefined;
  if (!scope) {
    const tops = [...new Set(ids.map(top))];
    if (tops.length >= 3 && tops[0]) {
      scope = tops[0];
      ids = ids.filter((id) => top(id) === scope);
      where = `Shown in ${assemblies.get(scope)?.name ?? scope}: the same in the ${tops.length - 1} others`;
    }
  }
  const inside = scope ? partIdsInside(project, scope) : null;
  const ghosts = project.parts.filter((p) => (!inside || inside.has(p.id)) && !ids.includes(p.id)).map((p) => p.id);
  return { ids, ghosts, ...(where ? { where } : {}) };
}

/** Everything inside a sub-assembly — or the whole robot for "robot" — as one scene. */
export const stageIds = (project: Project, stageId: string): string[] => (stageId === 'robot' ? project.parts : partsIn(project, stageId)).map((p) => p.id);

/** A short name for where a scene's parts stand: a picture is drawn again when they move. */
export const sceneKey = (parts: ScenePart[]): string => `${parts.length}:${hash(parts.map((p) => `${p.def.id}${p.ghost ? '~' : ''}${p.position.join(',')}${p.rotation.join(',')}`).join('|'))}`;

/** A picture of parts in place; it shimmers while it is drawn. `width` and `height` are its size on screen. */
export function ScenePicture({ ids, ghosts, width, height, className, title }: { ids: string[]; ghosts?: string[]; width: number; height: number; className?: string; title?: string }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const parts = useMemo(() => sceneParts(project, lookup, ids, ghosts), [project, lookup, ids, ghosts]);
  const key = useMemo(() => sceneKey(parts), [parts]);
  const url = useScenePicture(key, parts, [width * 2, height * 2]);
  return (
    <span className={`bd-scene ${url ? '' : url === null ? 'busy' : 'none'} ${className ?? ''}`} style={{ width, height }} title={title}>
      {url ? <img src={url} alt="" draggable={false} /> : null}
    </span>
  );
}
