import { ChevronDown, Cpu, Hammer, Keyboard, Play, Search, Square, Unplug, UploadCloud } from 'lucide-react';
import { useMemo } from 'react';
import { describeTarget } from '@core/deploy';
import { programSteps } from '@core/programFlow';
import { useProjectEnvironmentId, usePythonEnvironments } from '@/state/pythonEnvironments';
import { useApp } from '@/state/store';
import { runAction, runKind } from './actions';
import { useCode } from './codeStore';
import type { Controller } from './controllers';
import { AnnotateButton } from '@/features/annotate/AnnotateButton';

/**
 * The one row of tools of the Code place, as JetBrains' main toolbar — and what it offers follows
 * the open file (brief 126): a sketch is built and uploaded and has a serial monitor; a Python file
 * runs here in the project's Python environment; a Raspberry Pi's files are deployed to it.
 */
export function MainToolbar({ controller, onPickController }: { controller: Controller | null; onPickController(): void }) {
  const firmware = useApp((s) => s.firmware);
  const run = useApp((s) => s.run);
  const active = useCode((s) => s.active);
  const serialOpen = useCode((s) => s.open.bottom === 'serial');
  const kind = runKind(controller, active?.path);
  const { state: environments, failed } = usePythonEnvironments(kind.python);
  const environmentId = useProjectEnvironmentId();
  const environment = environments?.environments.find((item) => item.id === environmentId);
  const unavailable = !!environmentId && !!environments && !environment?.available;
  const environmentLabel = !environmentId ? 'System Python'
    : unavailable ? (environment ? `${environment.name} · unavailable` : 'Environment unavailable')
      : environment?.name ?? (failed ? 'Check environment' : 'Checking environment…');
  const environmentTitle = unavailable ? `${environmentLabel}. Click to choose another environment.`
    : `${environmentLabel}${environment?.version ? ` · Python ${environment.version}` : ''}. Click to choose the project’s environment.`;
  const steps = useMemo(() => (controller && firmware && kind.sketch ? programSteps(controller.part, controller.def, firmware) : []), [controller, firmware, kind.sketch]);
  const port = steps.find((s) => s.id === 'port');
  const busy = !!firmware?.job;
  const running = !!run?.running;
  const target = controller?.part.build?.deploy;

  return (
    <div className="ide-toolbar">
      <button className="ide-target" onClick={onPickController} title="The controller this code runs on — click to choose another">
        <Cpu size={15} />
        {controller ? (
          <>
            <b>{controller.part.id}</b>
            <span className="sub">{controller.def.name}</span>
          </>
        ) : (
          <span className="sub">No controller</span>
        )}
        <ChevronDown size={13} className="muted" />
      </button>

      {kind.sketch && (
        <>
          <span className={`ide-port ${port?.state ?? ''}`} title={port?.detail}>
            <i />
            {port?.state === 'ok' ? port.detail : controller?.part.build?.port ? `${controller.part.build.port} — not answering` : 'No board on USB'}
          </span>
          <span className="ide-vsep" />
          <button className="ide-tb" disabled={busy} title="Build — compile only, nothing is sent to the board (Ctrl+F9)" onClick={() => runAction('build')}>
            <Hammer size={15} />
            <span className="lbl">Build</span>
          </button>
          <button className="ide-tb run" disabled={busy} title="Upload — compile and write the program to the board (Shift+F10)" onClick={() => runAction('upload')}>
            <Play size={15} />
            <span className="lbl">Upload</span>
          </button>
          <span className="ide-vsep" />
          <button className={`ide-tb${serialOpen ? ' on' : ''}`} title="Serial monitor — what the board prints over USB" onClick={() => runAction('tool:serial')}>
            <Unplug size={15} />
            <span className="lbl">Serial monitor</span>
          </button>
        </>
      )}

      {kind.python && (
        <>
          <button className="ide-interp" title={environmentTitle} onClick={() => runAction('interpreter')}>
            <span className="py">py</span>
            <span className="ide-environment-name">{environmentLabel}</span>
            <ChevronDown size={13} className="muted" />
          </button>
          <span className="ide-vsep" />
          <button className="ide-tb run" disabled={running || unavailable} title={unavailable ? environmentTitle : `Run ${active?.path} here (Shift+F10)`} onClick={() => runAction('runPython')}>
            <Play size={15} />
            <span className="lbl">Run</span>
          </button>
          <button className="ide-tb stop" disabled={!running} title="Stop (Ctrl+F2)" onClick={() => runAction('stop')}>
            <Square size={14} />
            <span className="lbl">Stop</span>
          </button>
        </>
      )}

      {kind.linux && (
        <>
          <span className="ide-vsep" />
          <button className="ide-tb" disabled={running} title={target ? `Copy ${controller?.part.id}'s files to ${describeTarget(target)} over SSH` : `Say where ${controller?.part.id}'s files go (a Raspberry Pi over SSH)`} onClick={() => runAction('deploy')}>
            <UploadCloud size={15} />
            <span className="lbl">Deploy</span>
          </button>
          <button className="ide-deploy-to" title="Where the files go — click to change" onClick={() => runAction('deploySettings')}>
            {target ? describeTarget(target) : 'Set up…'}
          </button>
        </>
      )}

      <span className="grow" />
      <AnnotateButton />
      <span className="ide-vsep" />
      <button className="ide-tb" title="Search Everywhere — files, symbols, actions (Shift Shift)" onClick={() => runAction('searchEverywhere')}>
        <Search size={15} />
        <span className="lbl">Search</span>
        <kbd>⇧⇧</kbd>
      </button>
      <button className="ide-tb" title="Every key of the Code place" onClick={() => runAction('keymap')}>
        <Keyboard size={15} />
        <span className="lbl">Keymap</span>
      </button>
    </div>
  );
}
