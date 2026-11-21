import { Check, ChevronRight, Circle, CircleAlert, Hammer, Info, Loader, Lock, Upload } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { programSteps, type ProgramStep, type StepAction, type StepId, type StepState } from '@core/programFlow';
import type { ModuleDef, PartInstance } from '@core/types';
import { TextField } from '@/ui/TextField';
import { dispatch, request, useApp } from '@/state/store';
import { BuildProgramPanel } from './buildProgram/BuildProgramPanel';

const ICON: Record<StepState, typeof Check> = { ok: Check, todo: Circle, blocked: Lock, running: Loader, error: CircleAlert, info: Info };

const RPC: Record<StepAction, string> = {
  installToolchain: 'firmware.installToolchain',
  installCore: 'firmware.installCore',
  build: 'firmware.build',
  upload: 'firmware.upload',
  refresh: 'firmware.refresh',
};

/** The step the person should look at: the first one that is not simply done. */
const attention = (steps: ProgramStep[]): StepId | null => (steps.find((s) => s.state === 'running' || s.state === 'error' || s.state === 'todo') ?? steps[steps.length - 1])?.id ?? null;

/**
 * The guided path from source code to a running board for one controller: what is
 * ready, what is missing, and the one button that moves it forward.
 */
export function ProgramPanel({ part, def, variant }: { part: PartInstance; def: ModuleDef; variant?: 'build' }) {
  const firmware = useApp((s) => s.firmware);
  const steps = useMemo(() => (firmware ? programSteps(part, def, firmware) : []), [part, def, firmware]);
  const [focus, setFocus] = useState<StepId | null>(null);
  const current = attention(steps);

  // Follow the flow as it advances, unless the person clicked a step to read it.
  useEffect(() => setFocus(null), [current, part.id]);

  if (!firmware || !steps.length) return null;
  const shown = steps.find((s) => s.id === (focus ?? current)) ?? steps[0];
  const busy = firmware.job !== null;
  const state = (id: StepId) => steps.find((s) => s.id === id)?.state;
  const canBuild = !busy && state('compile') !== undefined && state('compile') !== 'blocked';
  const canProgram = !busy && state('upload') !== undefined && state('upload') !== 'blocked';
  const run = (action: StepAction) => void request(RPC[action], { partId: part.id });

  if (variant === 'build') {
    return <BuildProgramPanel
      partId={part.id}
      steps={steps}
      current={current}
      busy={busy}
      canProgram={canProgram}
      connectionNote={def.programmable?.upload?.note}
      target={<Target part={part} def={def} variant={variant} />}
      run={run}
    />;
  }

  return (
    <div className="program">
      <div className="program-row">
        <div className="flow">
          {steps.map((s, i) => {
            const Icon = ICON[s.state];
            return (
              <span key={s.id} style={{ display: 'contents' }}>
                {i > 0 && <ChevronRight size={13} className="flow-arrow" />}
                <button className={`flow-step ${s.state} ${shown.id === s.id ? 'focus' : ''}`} title={s.detail} onClick={() => setFocus(s.id)}>
                  <Icon size={13} className={s.state === 'running' ? 'spin' : ''} />
                  {s.title}
                </button>
              </span>
            );
          })}
        </div>
      </div>

      <div className={`program-detail ${shown.state}`}>
        <b>{shown.title}</b>
        <span className="grow" title={shown.detail}>
          {shown.detail}
        </span>
        {shown.action && (shown.state === 'todo' || shown.state === 'error') && (
          <button className="btn sm" disabled={busy} onClick={() => run(shown.action!.run)}>
            {shown.action.label}
          </button>
        )}
      </div>

      {steps.length > 1 && (
        <div className="program-target">
          <Target part={part} def={def} />
          <button className="btn sm" disabled={!canBuild} title="Compile only — nothing is sent to the board" onClick={() => run('build')}>
            <Hammer size={13} /> Build
          </button>
          <button className="btn sm primary" disabled={!canProgram} title={canProgram ? 'Compile and write the program to the board' : 'Finish the steps above first'} onClick={() => run('upload')}>
            <Upload size={13} /> Program
          </button>
        </div>
      )}
    </div>
  );
}

/** Board variant and port of this controller; empty means "module default" / "find it for me". */
function Target({ part, def, variant }: { part: PartInstance; def: ModuleDef; variant?: 'build' }) {
  const ports = useApp((s) => s.firmware?.toolchain.ports ?? []);
  const chosen = part.build?.port ?? '';
  const board = <TextField allowEmpty className="input mono" value={part.build?.fqbn ?? ''} placeholder={def.programmable?.fqbn ?? 'package:arch:board'} onCommit={(fqbn) => void dispatch({ type: 'firmware.config', partId: part.id, fqbn: fqbn || null })} />;
  const port = (
    <select className="input" value={chosen} onChange={(e) => void dispatch({ type: 'firmware.config', partId: part.id, port: e.target.value || null })}>
      <option value="">Find the board automatically</option>
      {chosen && !ports.some((p) => p.address === chosen) && <option value={chosen}>{chosen} (not connected)</option>}
      {ports.map((p) => (
        <option key={p.address} value={p.address}>
          {p.address}
          {p.board ? ` — ${p.board}` : p.label !== p.address ? ` — ${p.label}` : ''}
        </option>
      ))}
    </select>
  );
  return variant === 'build'
    ? <><label><span>Board</span>{board}</label><label><span>Port</span>{port}</label></>
    : <><label>Board</label>{board}<label>Port</label>{port}</>;
}
