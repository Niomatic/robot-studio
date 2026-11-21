import { ArrowUpRight, ChevronRight, PackageCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AssemblyStage } from '@core/build';
import { useApp } from '@/state/store';
import { ScenePicture, stageIds } from '../ScenePicture';
import { KitParts } from './StepParts';

/**
 * A sub-assembly to build — or several built alike — as a card (brief 214): a picture of it built, what it takes that
 * was built before, and its kit; it opens by itself in a window of its own to be looked at.
 */
function StageCard({ stage }: { stage: AssemblyStage }) {
  const project = useApp((s) => s.project)!;
  const openWindow = useApp((s) => s.openWindow);
  const [open, setOpen] = useState(false);
  const ids = useMemo(() => stageIds(project, stage.id), [project, stage.id]);
  return (
    <details className="as-kit-stage" id={`bd-stage-${stage.id}`} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="as-kit-summary">
        <ScenePicture ids={ids} width={70} height={48} />
        <span className="as-kit-stage-identity">
          <strong>{stage.title}</strong>
          <span className="as-parts-meta">{stage.path}</span>
        </span>
        <span className="as-kit-stage-counts as-parts-meta">
          {stage.count > 1 && <span className="as-kit-copies">{stage.count} built alike</span>}
          <span>{stage.pieces} {stage.pieces === 1 ? 'piece' : 'pieces'}</span>
          {stage.joints > 0 && <span>{stage.joints} {stage.joints === 1 ? 'joint' : 'joints'}</span>}
        </span>
        <ChevronRight size={15} className="as-parts-chevron" aria-hidden="true" />
      </summary>
      {open && (
        <div className="as-kit-stage-body">
          {stage.takes.length > 0 && (
            <div className="as-kit-takes">
              <PackageCheck size={15} aria-hidden="true" />
              <span><strong>Uses earlier kits</strong> {stage.takes.join(', ')}</span>
            </div>
          )}
          {stage.kit.length > 0 && <KitParts kit={stage.kit} />}
          {stage.id !== 'robot' && (
            <button type="button" className="btn sm ghost as-kit-open" onClick={() => openWindow({ assembly: stage.id })}>
              Open sub-assembly <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </details>
  );
}

/** The kits, in the order they are built: every sub-assembly before the one it goes into. */
export function Kits({ stages }: { stages: AssemblyStage[] }) {
  return (
    <div className="as-kit-stages">
      {stages.map((stage) => (
        <StageCard key={stage.id} stage={stage} />
      ))}
    </div>
  );
}
