import { FolderOpen, FolderPen, LayoutGrid } from 'lucide-react';
import { useState } from 'react';
import { BUILD_STEPS, makeGroupTitle, type BuildPlan, type BuildStepId, type StepStatus } from '@core/build';
import { GROUP_INFO } from '@core/groups';
import type { Extension } from '@core/types';
import { useApp } from '@/state/store';
import { FileTree } from './FileTree';
import { ExportButton, scrollToBlock, type BuildSheet } from './SheetHead';
import type { BuildFolder } from './useBuild';

const TITLE: Record<BuildStepId, string> = { make: 'Make', board: 'Circuit board', buy: 'Buy', program: 'Program' };

/** The places inside a step the list can jump to: its groups, kinds or controllers. */
function subItems(step: BuildStepId, plan: BuildPlan): { id: string; label: string; count?: number }[] {
  if (step === 'make') return plan.make.map((g) => ({ id: `make-${g.process}-${g.material ?? ''}`, label: makeGroupTitle(g.process, g.material), count: g.pieces }));
  if (step === 'buy') {
    const groups = [...new Set(plan.buy.map((l) => l.group))];
    return [
      ...groups.map((g) => ({ id: `buy-${g}`, label: GROUP_INFO[g].label, count: plan.buy.filter((l) => l.group === g).reduce((n, l) => n + l.quantity, 0) })),
      ...(plan.wires.length ? [{ id: 'buy-wires', label: 'Wires — cut list', count: plan.wires.reduce((n, w) => n + w.lengths_mm.length, 0) }] : []),
    ];
  }
  if (step === 'program') return plan.program.map((p) => ({ id: `program-${p.partId}`, label: `${p.partId} · ${p.board}` }));
  return [];
}

interface PanelProps {
  plan: BuildPlan;
  status: Record<BuildStepId, StepStatus>;
  /** The apps and tools made for this robot: where that row stands, and what is in it. */
  tools: StepStatus;
  extensions: Extension[];
  sheet: BuildSheet;
  onSheet(sheet: BuildSheet): void;
  folder: BuildFolder;
}

/** The steps of building the robot and, under a line, what was made for it — or the build as the folder of files it writes; where that goes, and "Export all". */
export function BuildPanel({ plan, status, tools, extensions, sheet: step, onSheet: onStep, folder }: PanelProps) {
  const [view, setView] = useState<'steps' | 'files'>('steps');
  return (
    <aside className="float bd-side">
      <div className="bd-side-head">
        <div className="section-title">Build</div>
        <div className="bd-side-title">What it takes to build {plan.robot}</div>
        <div className="seg bd-seg">
          <button className={view === 'steps' ? 'on' : ''} onClick={() => setView('steps')}>
            Steps
          </button>
          <button className={view === 'files' ? 'on' : ''} onClick={() => setView('files')}>
            Files
          </button>
        </div>
      </div>
      <div className="bd-side-body">
        {view === 'steps' ? (
          <>
            {BUILD_STEPS.map((s, i) => (
              <div key={s}>
                <button className={`bd-step ${status[s].state} ${s === step ? 'on' : ''}`} onClick={() => onStep(s)} title={status[s].verdict}>
                  <span className="bd-n">{i + 1}</span>
                  <span className="bd-step-text">
                    <span className="bd-step-title">{TITLE[s]}</span>
                    <span className="bd-step-sub">{status[s].summary}</span>
                  </span>
                  <span className="bd-dot" />
                </button>
                {s === step && (
                  <div className="bd-subs">
                    {subItems(s, plan).map((sub) => (
                      <button key={sub.id} onClick={() => scrollToBlock(sub.id)}>
                        <span>{sub.label}</span>
                        {sub.count !== undefined && <span className="bd-count">{sub.count}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {/* Not a step of the build: what was made for this robot, to run (brief 133). */}
            <div className="bd-rule" />
            <button className={`bd-step tools ${tools.state} ${step === 'tools' ? 'on' : ''}`} onClick={() => onStep('tools')} title={tools.verdict}>
              <span className="bd-n">
                <LayoutGrid size={12} />
              </span>
              <span className="bd-step-text">
                <span className="bd-step-title">Apps &amp; tools</span>
                <span className="bd-step-sub">{tools.summary}</span>
              </span>
            </button>
            {step === 'tools' && extensions.length > 0 && (
              <div className="bd-subs">
                {extensions.map((e) => (
                  <button key={e.id} onClick={() => scrollToBlock(`tool-${e.id}`)}>
                    <span>{e.title}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <FileTree plan={plan} written={folder.state?.last?.files ?? null} onStep={onStep} />
        )}
      </div>
      <FolderFoot folder={folder} />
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
        <button className="btn sm ghost" disabled={!desktop} title={needsDesktop ?? 'Write the build somewhere else'} onClick={() => void folder.choose()}>
          <FolderPen size={13} />
        </button>
        <button className="btn sm ghost" disabled={!desktop || !last} title={needsDesktop ?? (last ? 'Open the folder' : 'Nothing written yet')} onClick={folder.reveal}>
          <FolderOpen size={13} />
        </button>
      </div>
      <ExportButton folder={folder} steps={BUILD_STEPS} label="Export all" primary />
      <div className="bd-last">{last ? `Written ${new Date(last.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${last.files.length} files${last.warnings.length ? ` · ${last.warnings.length} note${last.warnings.length > 1 ? 's' : ''}` : ''}` : 'Nothing written yet'}</div>
    </div>
  );
}
