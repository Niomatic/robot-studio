import { Bot, ChevronRight } from 'lucide-react';
import { assemblyPath } from '@core/assembly';
import { useApp } from '@/state/store';
import { ViewModes } from '@/features/robot/ViewModes';

/**
 * The bar over the 3D view. Where you are in the robot — "Robot › Leg 1 › Foot", click a
 * level to go there — and, behind a line, how the robot is drawn (brief 135).
 */
export function Breadcrumb() {
  const project = useApp((s) => s.project)!;
  const focus = useApp((s) => s.focusAssembly);
  const setFocus = useApp((s) => s.setFocusAssembly);
  const path = assemblyPath(project, focus);
  return (
    <nav className="crumbs">
      <div className="crumb-path">
        <button className={focus ? '' : 'here'} onClick={() => setFocus(null)} title="The whole robot">
          <Bot size={13} /> {project.name}
        </button>
        {path.map((a) => (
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
