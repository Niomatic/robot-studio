import { CodeXml, Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { generatePinMap, pinAssignments, pinMapFileName } from '@core/pinmap';
import type { BuildDiagnostic } from '@core/protocol';
import { addModule } from '@/features/add/addModule';
import { dispatch, useApp, useLookup } from '@/state/store';
import { BuildOutput } from '@/features/code/BuildOutput';
import { Editor, type Reveal } from '@/features/code/Editor';
import { FilePane, type Controller, type OpenFile } from '@/features/code/FilePane';
import { ProgramPanel } from '@/features/code/ProgramPanel';

const SAVE_DELAY_MS = 450;

/** Local edits are sent to the server a moment after typing stops, and flushed before anything that needs them. */
function createSaver() {
  let pending: { timer: number; file: OpenFile; content: string } | null = null;
  let sent: string | null = null;
  const flush = () => {
    if (!pending) return;
    const { timer, file, content } = pending;
    window.clearTimeout(timer);
    pending = null;
    sent = content;
    void dispatch({ type: 'firmware.write', partId: file.partId, path: file.path, content });
  };
  return {
    flush,
    edit(file: OpenFile, content: string) {
      if (pending) window.clearTimeout(pending.timer);
      pending = { file, content, timer: window.setTimeout(flush, SAVE_DELAY_MS) };
    },
    /** Called when another file is opened: its text is not an echo of ours. */
    forget() {
      sent = null;
    },
    isPending: () => pending !== null,
    lastSent: () => sent,
  };
}

function useDebouncedSave() {
  const [saver] = useState(createSaver);
  useEffect(() => () => saver.flush(), [saver]);
  return saver;
}

function NoControllers() {
  return (
    <div className="view">
      <div className="empty">
        <div className="box">
          <div className="ico">
            <CodeXml size={26} />
          </div>
          <h3>No controller to program</h3>
          <p>Firmware belongs to a programmable board. Add one and its sketch appears here, with a pin map generated from your wiring.</p>
          <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
            <button className="btn" onClick={() => void addModule('controller.arduino-nano')}>
              Arduino Nano
            </button>
            <button className="btn" onClick={() => void addModule('controller.esp32-devkit-v1')}>
              ESP32 DevKit
            </button>
            <button className="btn" onClick={() => void addModule('controller.raspberry-pi-pico')}>
              Pi Pico
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Firmware workspace: the controllers' source files, an editor, and the guided path onto the board. */
export function FirmwareView() {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const result = useApp((s) => s.firmware?.results);
  const lookup = useLookup();
  const save = useDebouncedSave();

  const controllers = useMemo(() => {
    const list: Controller[] = [];
    for (const part of project.parts) {
      const def = lookup(part.moduleId);
      if (def?.programmable) list.push({ part, def });
    }
    return list;
  }, [project.parts, lookup]);

  const [active, setActive] = useState<OpenFile | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);

  const ctrl = active ? controllers.find((c) => c.part.id === active.partId) : undefined;
  const generated = !!ctrl && active!.path === pinMapFileName(ctrl.def);
  const file = active ? project.firmware.find((f) => f.partId === active.partId && f.path === active.path) : undefined;

  // A line asked for from elsewhere (the code behind a step of a flow): open that file there.
  const codeTarget = useApp((s) => s.codeTarget);
  useEffect(() => {
    if (!codeTarget) return;
    save.flush();
    save.forget();
    setActive({ partId: codeTarget.partId, path: codeTarget.path });
    select([codeTarget.partId]);
    setReveal({ line: codeTarget.line, nonce: Date.now() });
    useApp.getState().openCode(null);
  }, [codeTarget, save, select]);

  // Keep a file that still exists open.
  useEffect(() => {
    if (ctrl && (generated || file)) return;
    const first = controllers.find((c) => useApp.getState().selection.includes(c.part.id)) ?? controllers[0];
    if (!first) {
      if (active) setActive(null);
      return;
    }
    setActive({ partId: first.part.id, path: project.firmware.find((f) => f.partId === first.part.id)?.path ?? pinMapFileName(first.def) });
  }, [active, ctrl, generated, file, controllers, project.firmware]);

  if (!controllers.length) return <NoControllers />;

  const text = ctrl ? (generated ? generatePinMap(project, lookup, ctrl.part.id) : (file?.content ?? '')) : '';
  const diagnostics = ctrl && active ? (result?.[ctrl.part.id]?.diagnostics ?? []).filter((d) => d.file === active.path) : [];

  const open = (next: OpenFile) => {
    save.flush();
    save.forget();
    setActive(next);
    select([next.partId]);
  };

  const revealDiagnostic = (d: BuildDiagnostic) => {
    if (!ctrl) return;
    const exists = d.file === pinMapFileName(ctrl.def) || project.firmware.some((f) => f.partId === ctrl.part.id && f.path === d.file);
    if (exists && d.file !== active?.path) open({ partId: ctrl.part.id, path: d.file });
    setReveal({ line: d.line, column: d.column, nonce: Date.now() });
  };

  return (
    <div className="code-layout">
      <FilePane
        controllers={controllers}
        files={project.firmware}
        active={active}
        onOpen={open}
        onCreate={(partId, path) => void dispatch({ type: 'firmware.write', partId, path, content: '' }).then((r) => r && open({ partId, path }))}
        onDelete={(f) => { save.flush(); save.forget(); void dispatch({ type: 'firmware.remove', partId: f.partId, path: f.path }); }}
      />
      <div className="editor-pane">
        {ctrl && active && (
          <>
            <div className="editor-head">
              <span className="badge accent">{ctrl.part.id}</span>
              <span className="path">{active.path}</span>
              {generated && (
                <span className="badge agent">
                  <Lock size={10} />
                  &nbsp;generated from the schematic
                </span>
              )}
              <span className="grow" />
              <span className="small muted">
                {ctrl.def.programmable!.logicVoltage} V logic · {pinAssignments(project, lookup, ctrl.part.id).length} pins wired
              </span>
            </div>
            <Editor
              key={`${project.id}:${active.partId}:${active.path}`}
              sourceFile={active}
              value={text}
              language={active.path.endsWith('.py') ? 'python' : 'cpp'}
              readOnly={generated}
              diagnostics={diagnostics}
              reveal={reveal}
              onEdit={(content) => !generated && save.edit(active, content)}
              isPending={save.isPending}
              lastSent={save.lastSent}
            />
            <ProgramPanel part={ctrl.part} def={ctrl.def} />
            <BuildOutput partId={ctrl.part.id} onReveal={revealDiagnostic} />
          </>
        )}
      </div>
    </div>
  );
}
