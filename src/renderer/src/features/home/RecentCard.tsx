import { X } from 'lucide-react';
import type { RecentProject } from '@core/protocol';
import { ago } from './ago';
import { GroupBar, ProjectStats } from './ProjectFacts';
import { Thumb } from './Thumb';

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

const PROBLEM: Record<RecentProject['state'], string | null> = { ok: null, missing: 'Not found', unreadable: 'Cannot be read' };

/** One project of the recent list: its picture, name, what it is and how big — a click opens it. */
export function RecentCard({ project, onOpen, onForget }: { project: RecentProject; onOpen: () => void; onForget: () => void }) {
  const { summary } = project;
  const problem = PROBLEM[project.state];
  const open = problem ? undefined : onOpen;
  return (
    <div className={`recent-card ${problem ? 'gone' : ''}`} role="button" tabIndex={problem ? -1 : 0} title={project.path} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open?.()}>
      <Thumb src={project.thumbnail}>
        {problem && <span className="thumb-badge warn">{problem}</span>}
        <button
          className="icon-btn sm forget"
          title="Remove from this list — the project stays where it is"
          onClick={(e) => {
            e.stopPropagation();
            onForget();
          }}
        >
          <X size={13} />
        </button>
      </Thumb>
      <div className="recent-body">
        <div className="recent-head">
          <h4>{summary?.name ?? fileName(project.path)}</h4>
          <time dateTime={project.openedAt} title={`Opened ${new Date(project.openedAt).toLocaleString('en')}`}>
            {ago(project.openedAt)}
          </time>
        </div>
        <p className="home-clamp">{problem ? project.path : summary?.description || fileName(project.path)}</p>
        {summary && (
          <>
            <GroupBar groups={summary.groups} />
            <ProjectStats summary={summary} />
          </>
        )}
      </div>
    </div>
  );
}
