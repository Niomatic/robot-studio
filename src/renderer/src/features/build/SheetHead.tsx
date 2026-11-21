import { Download, Loader, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BUILD_STEPS, type BuildPlan, type BuildStepId, type StepStatus } from '@core/build';
import type { BuildFolder } from './useBuild';

/** A sheet of the Build place: one of its five steps. */
export type BuildSheet = BuildStepId;

/** What every step's sheet is given. */
export interface SheetProps {
  plan: BuildPlan;
  status: StepStatus;
  folder: BuildFolder;
  /** Shows another sheet, at one of its blocks when one is named. */
  show(sheet: BuildSheet, block?: string): void;
}

/** The top of a step's sheet: which step it is, what it is, where it stands in one sentence, and its actions. */
export function SheetHead({ step, icon: Icon, title, lead, status, children }: { step: BuildStepId; icon: LucideIcon; title: string; lead: string; status: StepStatus; children?: ReactNode }) {
  return (
    <header className="bd-head">
      <div className="bd-head-icon">
        <Icon size={18} />
      </div>
      <div className="bd-head-text">
        <div className="bd-head-step">
          Step {BUILD_STEPS.indexOf(step) + 1} of {BUILD_STEPS.length}
        </div>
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
export function ExportButton({ folder, steps, label, className = 'btn' }: { folder: BuildFolder; steps: BuildStepId[]; label: string; className?: string }) {
  const busy = folder.busy !== null;
  const mine = busy && steps.every((s) => folder.busy!.includes(s));
  return (
    <button type="button" className={className} disabled={busy} title={folder.state ? `Writes into ${folder.state.folder}` : undefined} onClick={() => void folder.write(steps)}>
      {mine ? <Loader size={14} className="spin" /> : <Download size={14} />}
      {mine ? 'Writing…' : label}
    </button>
  );
}

/** A titled part of a sheet; the step list scrolls to it by its id. */
export function Block({ id, title, sub, right, children }: { id: string; title: ReactNode; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="bd-block" id={`bd-${id}`}>
      <div className="bd-block-head">
        <h3>{title}</h3>
        {sub && <span>{sub}</span>}
        {right && <div className="bd-block-right">{right}</div>}
      </div>
      {children}
    </div>
  );
}

/** A number with what it counts: the tiles at the top of a board or a shop. */
export function Fact({ value, label, good, warn }: { value: ReactNode; label: string; good?: boolean; warn?: boolean }) {
  return (
    <div className={`bd-fact ${good ? 'good' : ''} ${warn ? 'warn' : ''}`}>
      <div className="bd-fact-v">{value}</div>
      <div className="bd-fact-k">{label}</div>
    </div>
  );
}

/** A small label on a row: a tolerance class, a thread, "made". */
export const Tag = ({ children, tone, title }: { children: ReactNode; tone?: 'ok' | 'warn' | 'accent'; title?: string }) => (
  <span className={`bd-tag ${tone ?? ''}`} title={title}>
    {children}
  </span>
);

/** Scrolls a sheet to one of its blocks. */
export function scrollToBlock(id: string): void {
  // A block body: scrollIntoView returns a promise in current Chromium (AGENTS.md, "Things that bit us").
  requestAnimationFrame(() => {
    const block = document.getElementById(`bd-${id}`);
    if (block instanceof HTMLDetailsElement) block.open = true;
    block?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
