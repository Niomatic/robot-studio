import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { summarizeProject } from '@core/projectSummary';
import { useApp, useLookup } from '@/state/store';
import { enterProject } from './goHome';
import { GroupBar, ProjectStats } from './ProjectFacts';
import { Thumb } from './Thumb';

/** The project that is open now, large: what it is, and the way back into it. */
export function ContinueCard({ thumbnail }: { thumbnail: string | null | undefined }) {
  const project = useApp((s) => s.project)!;
  const filePath = useApp((s) => s.filePath);
  const lookup = useLookup();
  const summary = useMemo(() => summarizeProject(project, lookup), [project, lookup]);
  return (
    <div className="continue-card" role="button" tabIndex={0} title={filePath} onClick={enterProject} onKeyDown={(e) => e.key === 'Enter' && enterProject()}>
      <Thumb src={thumbnail}>
        <span className="thumb-badge now">Open now</span>
      </Thumb>
      <div className="continue-body">
        <h3>{summary.name}</h3>
        <p className="home-clamp">{summary.description || 'No description yet — say what this robot is for in the project menu, so people and agents know.'}</p>
        <GroupBar groups={summary.groups} />
        <div className="continue-foot">
          <ProjectStats summary={summary} />
          <span className="btn primary">
            Continue <ArrowRight size={14} />
          </span>
        </div>
      </div>
    </div>
  );
}
