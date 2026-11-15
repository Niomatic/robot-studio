import { ChevronDown, Cpu, Hammer, Keyboard, Play, Search, Unplug } from 'lucide-react';
import { useMemo } from 'react';
import { programSteps } from '@core/programFlow';
import { useApp } from '@/state/store';
import { runAction } from './actions';
import { useCode } from './codeStore';
import type { Controller } from './controllers';

/**
 * The one row of tools of the Code place, as JetBrains' main toolbar: the controller the code
 * runs on (its run widget), Build and Upload, the serial monitor, and Search Everywhere.
 */
export function MainToolbar({ controller, onPickController }: { controller: Controller | null; onPickController(): void }) {
  const firmware = useApp((s) => s.firmware);
  const serialOpen = useCode((s) => s.open.bottom === 'serial');
  const steps = useMemo(() => (controller && firmware ? programSteps(controller.part, controller.def, firmware) : []), [controller, firmware]);
  const port = steps.find((s) => s.id === 'port');
  const busy = !!firmware?.job;
  const linux = controller?.def.programmable?.platform === 'linux';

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
      {controller && !linux && (
        <span className={`ide-port ${port?.state ?? ''}`} title={port?.detail}>
          <i />
          {port?.state === 'ok' ? port.detail : controller.part.build?.port ? `${controller.part.build.port} — not answering` : 'No board on USB'}
        </span>
      )}
      <span className="ide-vsep" />
      <button className="ide-tb" disabled={!controller || linux || busy} title="Build — compile only, nothing is sent to the board (Ctrl+F9)" onClick={() => runAction('build')}>
        <Hammer size={15} />
        <span className="lbl">Build</span>
      </button>
      <button className="ide-tb run" disabled={!controller || linux || busy} title="Upload — compile and write the program to the board (Shift+F10)" onClick={() => runAction('upload')}>
        <Play size={15} />
        <span className="lbl">Upload</span>
      </button>
      <span className="ide-vsep" />
      <button className={`ide-tb${serialOpen ? ' on' : ''}`} title="Serial monitor — what the board prints over USB (Alt+4)" onClick={() => runAction('tool:serial')}>
        <Unplug size={15} />
        <span className="lbl">Serial monitor</span>
      </button>
      <span className="grow" />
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
