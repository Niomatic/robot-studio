import { Cable, Check, ChevronRight, Circle, CircleAlert, Cpu, Hammer, Info, ListChecks, Loader, Lock, Package, Settings2, Terminal, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ProgramStep, StepAction, StepId, StepState } from '@core/programFlow';
import { useApp } from '@/state/store';
import { BuildOutput } from '../BuildOutput';
import './buildProgram.css';

const STEP_ICON: Record<StepId, typeof Check> = { toolchain: Terminal, package: Package, compile: Hammer, programmer: Cpu, port: Cable, upload: Upload };
const STATE_ICON: Record<StepState, typeof Check> = { ok: Check, todo: Circle, blocked: Lock, running: Loader, error: CircleAlert, info: Info };
const STATE_LABEL: Record<StepState, string> = { ok: 'Ready', todo: 'Pending', blocked: 'Blocked', running: 'In progress', error: 'Failed', info: 'Info' };

interface Props {
  partId: string;
  steps: ProgramStep[];
  current: StepId | null;
  busy: boolean;
  canProgram: boolean;
  connectionNote?: string;
  target: ReactNode;
  run(action: StepAction): void;
}

const available = (step: ProgramStep) => step.state !== 'blocked' && step.state !== 'running' ? step.action : undefined;

/** A quiet default for Build, with the complete programming checklist and its controls a click away. */
export function BuildProgramPanel({ partId, steps, current, busy, canProgram, connectionNote, target, run }: Props) {
  const job = useApp((s) => s.firmware?.job);
  const result = useApp((s) => s.firmware?.results[partId]);
  const openCode = useApp((s) => s.openCode);
  const next = steps.find((step) => step.id === current) ?? steps[0];
  const action = available(next);
  const Icon = next.state === 'todo' ? STEP_ICON[next.id] : STATE_ICON[next.state];
  const completed = steps.filter((step) => step.state === 'ok').length;
  const hasOutput = result || (job && (job.partId === undefined || job.partId === partId));

  return (
    <div className="fw-build">
      <div className={`fw-build-next ${next.state}`}>
        <span className="fw-build-mark"><Icon size={18} className={next.state === 'running' ? 'spin' : undefined} aria-hidden="true" /></span>
        <div className="fw-build-context" role="status">
          <span>{next.state === 'todo' ? 'Next step' : STATE_LABEL[next.state]}</span>
          <strong>{next.title}</strong>
          <p>{next.detail}</p>
        </div>
        <div className="fw-build-actions">
          {action && (
            <button type="button" className="btn primary" disabled={busy} onClick={() => run(action.run)}>
              {action.run === 'refresh' ? 'Refresh ports' : action.label}
            </button>
          )}
          {canProgram && action?.run === 'build' && (
            <button type="button" className="btn" title="Compile and write the program to the board" onClick={() => run('upload')}>
              <Upload size={14} /> Program
            </button>
          )}
        </div>
      </div>
      {connectionNote && (next.id === 'port' || next.id === 'upload' || canProgram) && (
        <p className="fw-build-connection"><Info size={15} aria-hidden="true" /><span>{connectionNote}</span></p>
      )}
      {steps.length > 1 && (
        <div className="fw-build-options">
          <details className="fw-build-disclosure">
            <summary><ListChecks size={15} /><span>Programming checklist</span><small>{completed} of {steps.length} ready</small><ChevronRight size={15} className="fw-build-chevron" /></summary>
            <ol className="fw-build-checks">
              {steps.map((step) => {
                const Status = STATE_ICON[step.state];
                const option = available(step);
                return (
                  <li key={step.id} className={step.state} aria-current={step.id === next.id ? 'step' : undefined}>
                    <Status size={15} className={step.state === 'running' ? 'spin' : undefined} aria-hidden="true" />
                    <div><strong>{step.title}</strong><p>{step.detail}</p></div>
                    <span>{STATE_LABEL[step.state]}</span>
                    {option && step.id !== next.id && (
                      <button type="button" className="btn sm" disabled={busy} onClick={() => run(option.run)}>
                        {option.run === 'refresh' ? 'Refresh ports' : option.label}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </details>
          <details className="fw-build-disclosure">
            <summary><Settings2 size={15} /><span>Board &amp; port</span><ChevronRight size={15} className="fw-build-chevron" /></summary>
            <div className="fw-build-target">{target}</div>
          </details>
          {hasOutput && (
            <details className="fw-build-disclosure">
              <summary><Terminal size={15} /><span>Build output</span><ChevronRight size={15} className="fw-build-chevron" /></summary>
              <BuildOutput partId={partId} autoScroll={false} onReveal={(d) => openCode({ partId, path: d.file, line: d.line })} />
            </details>
          )}
        </div>
      )}
    </div>
  );
}
