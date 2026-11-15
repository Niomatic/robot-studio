import { Download, Loader, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BuildPlan, BuildStepId, StepStatus } from '@core/build';
import type { BuildFolder } from './useBuild';

/** A sheet of the Build place: one of the four steps, or the apps and tools made for the robot. */
export type BuildSheet = BuildStepId | 'tools';

/** What every step's sheet is given. */
export interface SheetProps {
  plan: BuildPlan;
  status: StepStatus;
  folder: BuildFolder;
  /** Shows another sheet, at one of its blocks when one is named. */
  show(sheet: BuildSheet, block?: string): void;
}

/** The top of a step's sheet: what the step is, where it stands in one sentence, and its actions. */
export function SheetHead({ icon: Icon, title, lead, status, children }: { icon: LucideIcon; title: string; lead: string; status: StepStatus; children?: ReactNode }) {
  return (
    <header className="bd-head">
      <div className="bd-head-icon">
        <Icon size={18} />
      </div>
      <div className="bd-head-text">
        <h1>{title}</h1>
        <p>{lead}</p>
        <div className={`bd-verdict ${status.state}`}>
          <span className="dot" />
          {status.verdict}
        </div>
      </div>
      <div className="bd-actions">{children}</div>
    </header>
  );
}

/** Writes some steps into the build folder. */
export function ExportButton({ folder, steps, label, primary }: { folder: BuildFolder; steps: BuildStepId[]; label: string; primary?: boolean }) {
  const busy = folder.busy !== null;
  const mine = busy && steps.every((s) => folder.busy!.includes(s));
  return (
    <button className={`btn ${primary ? 'primary' : ''}`} disabled={busy} title={folder.state ? `Writes into ${folder.state.folder}` : undefined} onClick={() => void folder.write(steps)}>
      {mine ? <Loader size={14} className="spin" /> : <Download size={14} />}
      {mine ? 'Writing…' : label}
    </button>
  );
}

/** A titled part of a sheet; the step list scrolls to it by its id. */
export function Block({ id, title, sub, children }: { id: string; title: ReactNode; sub?: string; children: ReactNode }) {
  return (
    <div className="bd-block" id={`bd-${id}`}>
      <div className="bd-block-head">
        <h3>{title}</h3>
        {sub && <span>{sub}</span>}
      </div>
      {children}
    </div>
  );
}

/** Scrolls a sheet to one of its blocks. */
export function scrollToBlock(id: string): void {
  // A block body: scrollIntoView returns a promise in current Chromium (AGENTS.md, "Things that bit us").
  requestAnimationFrame(() => {
    document.getElementById(`bd-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
