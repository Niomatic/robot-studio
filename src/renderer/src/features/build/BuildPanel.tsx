import { FolderOpen, FolderPen } from 'lucide-react';
import { useState } from 'react';
import { BUILD_STEPS, STEP_TITLE, type BuildPlan, type BuildStepId, type StepStatus } from '@core/build';
import { useApp } from '@/state/store';
import type { AssemblyPlayback } from './assemble/useAssemblyPlayback';
import { FileTree } from './FileTree';
import { PictureStrip } from './PictureStrip';
import { StepTree } from './StepTree';
import { stepTree } from './stepTreeModel';
import type { BuildSheet } from './SheetHead';
import type { BuildFolder } from './useBuild';

interface PanelProps {
  plan: BuildPlan;
  status: Record<BuildStepId, StepStatus>;
  sheet: BuildSheet;
  onSheet(sheet: BuildSheet, block?: string): void;
  folder: BuildFolder;
  playback: AssemblyPlayback;
}

/**
 * The five steps of building the robot, each with a few of its things as small pictures in its header and, while it is the
 * step shown, its sections as a tree under it (brief 214) — or the build as the folder of files it writes; where that
 * goes.
 */
export function BuildPanel({ plan, status, sheet, onSheet, folder, playback }: PanelProps) {
  const [view, setView] = useState<'steps' | 'files'>('steps');
  return (
    <aside className="float bd-side">
      <div className="bd-side-head">
        <div className="section-title">Build</div>
        <div className="bd-side-title">What it takes to build {plan.robot}</div>
        <div className="seg bd-seg">
          <button className={view === 'steps' ? 'on' : ''} aria-pressed={view === 'steps'} onClick={() => setView('steps')}>
            Steps
          </button>
          <button className={view === 'files' ? 'on' : ''} aria-pressed={view === 'files'} onClick={() => setView('files')}>
            Files
          </button>
        </div>
      </div>
      <div className="bd-side-body workspace-dock-scroll">
        {view === 'steps' ? (
          <div className="bd-steps">
            {BUILD_STEPS.map((s, i) => (
              <div key={s} className={`bd-step-wrap ${status[s].state}`}>
                <button className={`bd-step ${status[s].state} ${s === sheet ? 'on' : ''}`} onClick={() => onSheet(s)} title={status[s].verdict}>
                  <span className="bd-n">{i + 1}</span>
                  <span className="bd-step-text">
                    <span className="bd-step-top">
                      <span className="bd-step-title">{STEP_TITLE[s]}</span>
                      <PictureStrip step={s} plan={plan} onPick={(block) => onSheet(s, block)} />
                    </span>
                    <span className="bd-step-sub">{status[s].summary}</span>
                  </span>
                  <span className="bd-dot" />
                </button>
                {s === sheet && (
                  <StepTree key={s} nodes={stepTree(s, plan)} currentAssemblyStep={s === 'assemble' ? playback.index : undefined}
                    onPick={(node) => {
                      if (node.assemblyStep !== undefined) playback.seek(node.assemblyStep);
                      onSheet(s, node.block);
                    }} />
                )}
              </div>
            ))}
          </div>
        ) : (
          <FileTree plan={plan} written={folder.state?.last?.files ?? null} onStep={onSheet} />
        )}
      </div>
      {view === 'files' && <FolderFoot folder={folder} />}
    </aside>
  );
}

function FolderFoot({ folder }: { folder: BuildFolder }) {
  const desktop = useApp((s) => s.info?.desktop);
  const { state } = folder;
  const last = state?.last;
  const needsDesktop = desktop ? undefined : 'Needs the desktop window';
  return (
    <div className="bd-side-foot">
      <div className="section-title">Build folder</div>
      <div className="bd-folder">
        <span className="bd-path" title={state?.folder}>
          {state?.folder ?? '…'}
        </span>
        <button className="btn sm ghost" aria-label="Choose build folder" disabled={!desktop} title={needsDesktop ?? 'Write the build somewhere else'} onClick={() => void folder.choose()}>
          <FolderPen size={13} />
        </button>
        <button className="btn sm ghost" aria-label="Open build folder" disabled={!desktop || !last} title={needsDesktop ?? (last ? 'Open the folder' : 'Nothing written yet')} onClick={folder.reveal}>
          <FolderOpen size={13} />
        </button>
      </div>
      <div className="bd-last">{last ? `Written ${new Date(last.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${last.files.length} files${last.warnings.length ? ` · ${last.warnings.length} note${last.warnings.length > 1 ? 's' : ''}` : ''}` : 'Nothing written yet'}</div>
    </div>
  );
}
