import { ArrowUpRight, ChevronDown, PackageCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { refRanges, type AssemblyStage, type KitLine } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { ScenePicture, stageIds } from '../ScenePicture';

/** One kind of part in a kit, as a small picture with how many. */
function KitChip({ line }: { line: KitLine }) {
  const lookup = useLookup();
  return (
    <span className={`as-kit-line ${line.fastener ? 'fastener' : ''}`} title={`${refRanges(line.refs, 60)}${line.made ? ' — made for this robot' : ''}`}>
      {!line.fastener && <PartThumb def={lookup(line.moduleId)} size={22} />}
      <b>{line.quantity} ×</b>
      {line.name}
      {line.made && <i>made</i>}
    </span>
  );
}

/**
 * A sub-assembly to build — or several built alike — as a card (brief 214): a picture of it built, what it takes that
 * was built before, and its kit; it opens by itself in a window of its own to be looked at.
 */
function StageCard({ stage, letter }: { stage: AssemblyStage; letter: string }) {
  const project = useApp((s) => s.project)!;
  const openWindow = useApp((s) => s.openWindow);
  const [open, setOpen] = useState(false);
  const ids = useMemo(() => stageIds(project, stage.id), [project, stage.id]);
  const parts = stage.kit.filter((k) => !k.fastener);
  const fasteners = stage.kit.filter((k) => k.fastener);
  return (
    <article className={`as-stage ${open ? 'open' : ''}`} id={`bd-stage-${stage.id}`}>
      <button className="as-stage-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ScenePicture ids={ids} width={112} height={84} />
        <span className="as-stage-text">
          <span className="as-stage-top">
            <span className="as-stage-n">{letter}</span>
            <b>{stage.title}</b>
            {stage.count > 1 && <span className="as-count">{stage.count} built alike</span>}
          </span>
          <span className="as-stage-sub">
            {stage.path} · {stage.pieces} {stage.pieces === 1 ? 'piece' : 'pieces'}
            {stage.joints ? ` · ${stage.joints} ${stage.joints === 1 ? 'joint' : 'joints'}` : ''}
          </span>
          {stage.takes.length > 0 && (
            <span className="as-takes">
              <PackageCheck size={12} />
              Takes {stage.takes.join(', ')}
            </span>
          )}
        </span>
        <ChevronDown size={15} className="as-chev" />
      </button>
      {open && (
        <div className="as-stage-body">
          {parts.length > 0 && (
            <div className="as-kit">
              {parts.map((k) => (
                <KitChip key={k.moduleId} line={k} />
              ))}
            </div>
          )}
          {fasteners.length > 0 && (
            <>
              <div className="as-label">Held by</div>
              <div className="as-kit">
                {fasteners.map((k) => (
                  <KitChip key={k.moduleId} line={k} />
                ))}
              </div>
            </>
          )}
          {stage.id !== 'robot' && (
            <button className="btn sm ghost as-open" onClick={() => openWindow({ assembly: stage.id })}>
              Open it by itself <ArrowUpRight size={12} />
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/** The kits, in the order they are built: every sub-assembly before the one it goes into. */
export function Kits({ stages }: { stages: AssemblyStage[] }) {
  return (
    <div className="as-stages">
      {stages.map((stage, i) => (
        <StageCard key={stage.id} stage={stage} letter={String.fromCharCode(65 + (i % 26))} />
      ))}
    </div>
  );
}
