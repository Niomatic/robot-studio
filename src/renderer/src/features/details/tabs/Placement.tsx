import { Bot, ChevronRight } from 'lucide-react';
import { assemblyPath } from '@core/assembly';
import type { ModuleDef, PartInstance } from '@core/types';
import { BelongsTo } from '@/features/inspector/sections/BelongsTo';
import { Group } from '@/features/inspector/sections/Group';
import { Mating } from '@/features/inspector/sections/Mating';
import { Transform } from '@/features/inspector/sections/Transform';
import { useApp } from '@/state/store';
import { Block } from '../blocks';

/**
 * Where a part is: its way down the robot's sub-assemblies, the group it counts as, its place
 * as numbers, and what it is mounted on — with the form that mounts it on another part.
 */
export function Placement({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const setFocus = useApp((s) => s.setFocusAssembly);
  const path = assemblyPath(project, part.assemblyId);
  return (
    <>
      <Block title="Where it is">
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
        <BelongsTo part={part} />
        <Group part={part} def={def} />
      </Block>
      <Transform part={part} />
      {def.ports?.length ? <Mating part={part} def={def} /> : null}
    </>
  );
}
