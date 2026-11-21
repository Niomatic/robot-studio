import { PackageX } from 'lucide-react';
import { useApp, useLookup } from '@/state/store';
import { PartDetails } from '@/features/details/PartDetails';
import { Assembly3D } from '@/features/robot/Assembly3D';
import '@/features/details/details.css';
import './editor.css';

/** What a window says when the thing it was opened on is gone: deleted, or another project was opened. */
export function Gone({ what }: { what: string }) {
  return (
    <div className="empty">
      <div className="box">
        <div className="ico">
          <PackageX size={26} />
        </div>
        <h3>This {what} is no longer in the project</h3>
        <p>It was removed, or another project was opened. Undo brings it back if it was removed just now.</p>
        <button className="btn" onClick={() => window.close()}>
          Close this window
        </button>
      </div>
    </div>
  );
}

/**
 * A window that edits one piece of the robot by itself (brief 175), opened from the hierarchy in a part's
 * right-click menu or in its Details. A sub-assembly: the 3D view of it and what is in it — nothing else is
 * drawn —, with its own outline beside it (App puts that there). A part: the part alone in its own frame, its
 * faces to pick, and its details pinned beside it, with its shape to edit when it is made here.
 * It is the same project: what is changed here changes in every window.
 */
export function EditorWindow({ view }: { view: { assembly: string } | { part: string } }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  if ('assembly' in view) return project.assemblies.some((a) => a.id === view.assembly) ? <Assembly3D scope={view} /> : <Gone what="sub-assembly" />;
  const part = project.parts.find((p) => p.id === view.part);
  const def = part && lookup(part.moduleId);
  if (!part || !def || part.route) return <Gone what="part" />;
  return (
    <div className="part-editor">
      <div className="part-editor-view">
        <Assembly3D scope={view} />
      </div>
      <aside className="details pinned" aria-label="This part">
        <PartDetails part={part} def={def} pinned />
      </aside>
    </div>
  );
}
