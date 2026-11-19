import { Bot, Box, ChevronRight, Folder } from 'lucide-react';
import { assemblyPath, subtreeIds } from '@core/assembly';
import { useApp } from '@/state/store';
import type { RobotScope } from '@/features/robot/Assembly3D';
import { ViewModes } from '@/features/robot/ViewModes';

/**
 * The bar over the 3D view. Where you are in the robot — "Robot › Leg 1 › Foot", click a
 * level to go there — and, behind a line, how the robot is drawn (brief 135). In a view of
 * one sub-assembly (`scope`) the way starts at that sub-assembly; a part by itself is named.
 */
export function Breadcrumb({ scope }: { scope?: RobotScope }) {
  const project = useApp((s) => s.project)!;
  const opened = useApp((s) => s.focusAssembly);
  const setFocus = useApp((s) => s.setFocusAssembly);
  const root = scope && 'assembly' in scope ? project.assemblies.find((a) => a.id === scope.assembly) : undefined;
  const part = scope && 'part' in scope ? project.parts.find((p) => p.id === scope.part) : undefined;
  // What is opened outside the sub-assembly this view is of does not count here.
  const focus = root ? (opened && opened !== root.id && subtreeIds(project, root.id).includes(opened) ? opened : null) : opened;
  const whole = assemblyPath(project, focus);
  const path = root ? whole.slice(whole.findIndex((a) => a.id === root.id) + 1) : whole;
  return (
    <nav className="crumbs">
      <div className="crumb-path">
        {part ? (
          <button className="here" title="This part by itself, in its own frame">
            <Box size={13} /> {part.name}
          </button>
        ) : (
          <button className={focus ? '' : 'here'} onClick={() => setFocus(root?.id ?? null)} title={root ? 'This sub-assembly' : 'The whole robot'}>
            {root ? <Folder size={13} /> : <Bot size={13} />} {root?.name ?? project.name}
          </button>
        )}
        {!part &&
          path.map((a) => (
            <span key={a.id} style={{ display: 'contents' }}>
              <ChevronRight size={12} className="muted" />
              <button className={a.id === focus ? 'here' : ''} onClick={() => setFocus(a.id)}>
                {a.name}
              </button>
            </span>
          ))}
      </div>
      <span className="sep" />
      <ViewModes />
    </nav>
  );
}
