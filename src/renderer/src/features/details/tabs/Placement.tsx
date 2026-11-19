import { Bot, ChevronRight } from 'lucide-react';
import { assemblyPath } from '@core/assembly';
import type { ModuleDef, PartInstance } from '@core/types';
import { BelongsTo } from '@/features/inspector/sections/BelongsTo';
import { Group } from '@/features/inspector/sections/Group';
import { Mating } from '@/features/inspector/sections/Mating';
import { Transform } from '@/features/inspector/sections/Transform';
import { useApp } from '@/state/store';
import { Block } from '../blocks';
import { Hierarchy } from '../Hierarchy';

/**
 * Where a part is: in the 3D places its hierarchy — the robot, each sub-assembly it is inside and itself, each level with
 * its Edit (briefs 175, 201) —, elsewhere its way down the sub-assemblies as a path; then the sub-assembly and group it
 * counts in, its place as numbers, and what it is mounted on — with the form that mounts it on another part.
 * `hierarchy`: the tab is the part's Hierarchy (not on a schematic sheet, brief 182); `pinned`: in the window that edits it.
 */
export function Placement({ part, def, hierarchy = false, pinned = false }: { part: PartInstance; def: ModuleDef; hierarchy?: boolean; pinned?: boolean }) {
  const project = useApp((s) => s.project)!;
  const setFocus = useApp((s) => s.setFocusAssembly);
  const path = assemblyPath(project, part.assemblyId);
  return (
    <>
      {hierarchy ? (
        <Block title="Where it sits" right="Edit opens it in a window of its own">
          <Hierarchy of={{ part: part.id }} pinned={pinned} />
        </Block>
      ) : null}
      <Block title={hierarchy ? 'Organise' : 'Where it is'}>
        {!hierarchy && (
          <div className="dt-path">
            <button title="Show the whole robot" onClick={() => setFocus(null)}>
              <Bot size={13} /> {project.name}
            </button>
            {path.map((a) => (
              <span key={a.id} style={{ display: 'contents' }}>
                <ChevronRight size={12} />
                <button title="Open this sub-assembly in the 3D view" onClick={() => setFocus(a.id)}>
                  {a.name}
                </button>
              </span>
            ))}
          </div>
        )}
        <BelongsTo part={part} />
        <Group part={part} def={def} />
      </Block>
      <Transform part={part} />
      {def.ports?.length ? <Mating part={part} def={def} /> : null}
    </>
  );
}
