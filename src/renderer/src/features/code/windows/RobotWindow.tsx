import { Cpu, Gamepad2, Radio } from 'lucide-react';
import { useMemo } from 'react';
import { codeModel, generatedNames } from '@core/codegen';
import { fileLinks } from '@core/codeLinks';
import { CONNECTION_KINDS, inputName } from '@core/controls';
import { pinAssignments } from '@core/pinmap';
import { useApp, useLookup } from '@/state/store';
import { textOf } from '../editor/sources';
import { useCode } from '../ide/codeStore';
import type { Controller } from '../ide/controllers';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/**
 * Robot: what the open file is to the robot (brief 116 — the robot in the code). The board it
 * runs on, the pins it names and what each is wired to, the steps of motions that point into
 * it, and the controls and connections that reach its board. A click goes there.
 */
export function RobotWindow({ controller }: { controller: Controller | null }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const active = useCode((s) => s.active);
  const open = useCode((s) => s.openFile);
  const text = active ? textOf(project, active) : null;
  const links = useMemo(() => (active && text !== null ? fileLinks(project, lookup, active.partId, active.path, text) : null), [project, lookup, active, text]);
  const wired = controller ? pinAssignments(project, lookup, controller.part.id).length : 0;
  // The robot as this board drives it (core/codegen): worked out when the design changes, not while the window is closed.
  const model = useMemo(() => (controller ? codeModel(project, lookup, controller.part.id) : null), [project, lookup, controller]);
  const through = model ? [...new Set(model.joints.flatMap((j) => (j.drive.via === 'channel' ? [j.drive.device] : j.drive.via === 'pin' ? ['its own pins'] : [])))] : [];
  const modelFile = controller ? generatedNames(controller.def).find((g) => g.id === 'robot')!.path : '';
  const listens = (project.connections ?? []).filter((c) => c.controller === controller?.part.id);
  const go = (line: number) => active && open(active, { line });
  const schematic = () => useApp.getState().setWorkspace('schematic');
  const motion = (id: string) => {
    const s = useApp.getState();
    s.setWorkspace('motion');
    s.setPlayingMotion(id);
  };

  return (
    <ToolWindowFrame id="robot">
      {!controller || !active || !links ? (
        <div className="ide-empty">Open a controller's file: this window says what it moves.</div>
      ) : (
        <div className="ide-robot">
          <div className="ide-card">
            <h4>
              <Cpu size={14} className="chip" /> {controller.part.id} · {controller.def.name}
            </h4>
            <p>
              {controller.def.programmable?.platform === 'linux' ? 'A Linux computer: its files are copied onto it.' : `${controller.def.programmable?.logicVoltage ?? '?'} V logic · ${wired} pins wired in the schematic.`}
            </p>
            {model && model.driven > 0 && (
              <p title="Read from the wiring: a joint is commanded when the signal of what drives it reaches a pin of this board, or a driver this board is wired to">
                Commands {model.commanded} of {model.driven} driven joint{model.driven === 1 ? '' : 's'}
                {through.length > 0 && <> through {through.join(', ')}</>} ·{' '}
                <button className="link-btn" title="The robot as this board drives it, generated from the design" onClick={() => open({ partId: controller.part.id, path: modelFile })}>
                  {modelFile}
                </button>
              </p>
            )}
          </div>

          <div className="ide-sec">Pins in {active.path}</div>
          {links.pins.map((p) => (
            <div key={p.define} className="ide-pin" onClick={() => go(p.line)} title="Show where the file uses it">
              <span className="nm">{p.define}</span>
              <span className="gp">
                GPIO {p.gpio} · {active.partId}.{p.pinId}
              </span>
              <span className="to">
                → <b>{p.peers.join(', ')}</b> · net {p.net}
              </span>
            </div>
          ))}
          {!links.pins.length && <div className="ide-note">This file names no pin of the schematic.</div>}
          {!!links.pins.length && (
            <button className="link-btn ide-more" onClick={schematic}>
              Open the Schematic
            </button>
          )}

          <div className="ide-sec">Motions that point here</div>
          {/* One row per step and line: several motions often share the same code (a gait's four directions). */}
          {[...new Map(links.motions.map((m) => [`${m.line}:${m.step}`, links.motions.filter((x) => x.line === m.line && x.step === m.step)])).values()].map((same) => (
            <div key={`${same[0].line}:${same[0].step}`} className="ide-step" onClick={() => go(same[0].line)}>
              <i className="mo" />
              <div>
                {same[0].step}
                <small>
                  line {same[0].line} ·{' '}
                  {same.map((m, i) => (
                    <span key={m.motionId}>
                      {i > 0 && ' · '}
                      <button className="link-btn" title="Open it in Motion" onClick={(e) => { e.stopPropagation(); motion(m.motionId); }}>
                        {m.motion}
                      </button>
                    </span>
                  ))}
                </small>
              </div>
            </div>
          ))}
          {!links.motions.length && <div className="ide-note">No step of a motion's flow points into this file.</div>}

          <div className="ide-sec">Controls that reach {controller.part.id}</div>
          {links.controls.map((c) => (
            <div key={c.controlId} className="ide-step" onClick={() => c.line && go(c.line)}>
              <Gamepad2 size={13} className="ct" />
              <div>
                {c.name}
                <small>
                  {[c.input ? inputName(c.input) : null, c.via ? `by ${c.via}` : null, c.line ? `handled at line ${c.line}` : null].filter(Boolean).join(' · ')}
                </small>
              </div>
            </div>
          ))}
          {!links.controls.length && <div className="ide-note">No control reaches this board.</div>}
          {listens.map((c) => (
            <div key={c.id} className="ide-step">
              <Radio size={13} className="ct" />
              <div>
                {c.name}
                <small>
                  {CONNECTION_KINDS[c.kind]}
                  {c.note ? ` · ${c.note}` : ''}
                </small>
              </div>
            </div>
          ))}
        </div>
      )}
    </ToolWindowFrame>
  );
}
