import { Bot, ChevronRight } from 'lucide-react';
import { assemblyPath } from '@core/assembly';
import { useApp } from '@/state/store';

/** Where you are in the robot: "Robot › Leg 1 › Foot". Click a level to go there. */
export function Breadcrumb() {
  const project = useApp((s) => s.project)!;
  const focus = useApp((s) => s.focusAssembly);
  const setFocus = useApp((s) => s.setFocusAssembly);
  if (!project.assemblies.length) return null;
  const path = assemblyPath(project, focus);
  return (
    <nav className="crumbs">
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
    </nav>
  );
}
