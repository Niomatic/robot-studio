import { FolderOpen, FolderPen, Warehouse } from 'lucide-react';
import { useState } from 'react';
import { BUILD_STEPS, STEP_TITLE, makeGroupTitle, type BuildPlan, type BuildStepId, type StepStatus } from '@core/build';
import { PLATFORM_INFO } from '@core/extensions';
import { GROUP_INFO } from '@core/groups';
import { useApp } from '@/state/store';
import { FileTree } from './FileTree';
import { ExportButton, type BuildSheet } from './SheetHead';
import type { BuildFolder } from './useBuild';
import { MachineArt } from './workshop/MachineArt';
import { useWorkshop } from './workshop/useWorkshop';

/** A place inside a step the list can jump to, and what is under it. */
interface Sub {
  id: string;
  label: string;
  count?: number;
  /** A heading of the ones after it, not a place of its own. */
  children?: Sub[];
}

/** The places inside a step: its groups, shops, boards, sub-assemblies, or its apps by where they run. */
function subItems(step: BuildStepId, plan: BuildPlan): Sub[] {
  if (step === 'buy') {
    const groups = [...new Set(plan.buy.map((l) => l.group))];
    return [
      ...groups.map((g) => ({ id: `buy-${g}`, label: GROUP_INFO[g].label, count: plan.buy.filter((l) => l.group === g).reduce((n, l) => n + l.quantity, 0) })),
      ...(plan.wires.length ? [{ id: 'buy-wires', label: 'Wires — cut list', count: plan.wires.reduce((n, w) => n + w.lengths_mm.length, 0) }] : []),
    ];
  }
  if (step === 'make') {
    return [...plan.make.map((g) => ({ id: `make-${g.shop}-${g.material ?? ''}`, label: makeGroupTitle(g.shop, g.material), count: g.pieces })), ...(plan.bench.length ? [{ id: 'make-bench', label: 'After the machines', count: plan.bench.length }] : [])];
  }
  if (step === 'boards') {
    return [...plan.boards.filter((b) => b.facts || b.controllers.length).map((b) => ({ id: `board-${b.id}`, label: b.name, count: b.facts?.placed })), ...(plan.controllers.length ? [{ id: 'board-bought', label: 'Bought boards', count: plan.controllers.length }] : [])];
  }
  if (step === 'assemble') {
    const { steps, stages } = plan.assembly;
    return [...(steps.length ? [{ id: 'assemble-steps', label: 'The steps', count: steps.length }] : []), ...stages.map((s) => ({ id: `stage-${s.id}`, label: s.title, count: s.pieces * s.count }))];
  }
  return plan.apps.map((g) => ({ id: `apps-${g.platform}`, label: PLATFORM_INFO[g.platform].label, count: g.apps.length, children: g.apps.map((e) => ({ id: `tool-${e.id}`, label: e.title })) }));
}

interface PanelProps {
  plan: BuildPlan;
  status: Record<BuildStepId, StepStatus>;
  sheet: BuildSheet;
  onSheet(sheet: BuildSheet, block?: string): void;
  folder: BuildFolder;
}

/** The five steps of building the robot, each opening onto what is in it — or the build as the folder of files it writes; where that goes, and "Export all". */
export function BuildPanel({ plan, status, sheet, onSheet, folder }: PanelProps) {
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
          <div className="bd-steps">
            {BUILD_STEPS.map((s, i) => (
              <div key={s} className={`bd-step-wrap ${status[s].state}`}>
                <button className={`bd-step ${status[s].state} ${s === sheet ? 'on' : ''}`} onClick={() => onSheet(s)} title={status[s].verdict}>
                  <span className="bd-n">{i + 1}</span>
                  <span className="bd-step-text">
                    <span className="bd-step-title">{STEP_TITLE[s]}</span>
                    <span className="bd-step-sub">{status[s].summary}</span>
                  </span>
                  <span className="bd-dot" />
                </button>
                {s === sheet && (
                  <div className="bd-subs">
                    {subItems(s, plan).map((sub) => (
                      <div key={sub.id}>
                        <button className={sub.children ? 'head' : ''} onClick={() => onSheet(s, sub.id)}>
                          <span>{sub.label}</span>
                          {sub.count !== undefined && <span className="bd-count">{sub.count}</span>}
                        </button>
                        {sub.children?.map((child) => (
                          <button key={child.id} className="child" onClick={() => onSheet(s, child.id)}>
                            <span>{child.label}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <FileTree plan={plan} written={folder.state?.last?.files ?? null} onStep={onSheet} />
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
  const machines = useWorkshop().machines;
  const openWorkshop = useApp((s) => s.setWorkshopDialog);
  return (
    <div className="bd-side-foot">
      <button className="wk-side" title="The machines you make parts on: printers, lasers, mills, lathes — and a printer's calibration" onClick={() => openWorkshop({})}>
        {machines.length ? (
          <span className="wk-side-arts">
            {machines.slice(0, 3).map((m) => (
              <MachineArt key={m.id} kind={m.kind} size={18} />
            ))}
          </span>
        ) : (
          <Warehouse size={14} />
        )}
        <span>
          <b>Workshop</b> · {machines.length ? `${machines.length} ${machines.length === 1 ? 'machine' : 'machines'}` : 'no machine yet'}
        </span>
      </button>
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
