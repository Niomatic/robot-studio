import { useId } from 'react';
import { useApp } from '@/state/store';
import { VersionHistory } from '../VersionHistory';
import '../project.css';

/**
 * Source Control in a window of its own (brief 271), opened from the top bar's Git button: the Project place's Git
 * tab — changes by area, the commit graph, the remote — beside the design it records.
 */
export function SourceControlWindow() {
  const projectId = useApp((s) => s.project!.id);
  const filePath = useApp((s) => s.filePath);
  const id = useId();
  return (
    <div className="project-place workspace-dock-area source-control-window">
      <div className="project-layout">
        <section className="project-panel project-git" aria-label="Source control">
          <VersionHistory key={`${projectId}:${filePath}`} id={`${id}-source-control`} projectId={projectId} filePath={filePath} active />
        </section>
      </div>
    </div>
  );
}
