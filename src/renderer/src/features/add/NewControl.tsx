import { Gamepad2, Link2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CONNECTION_KINDS, inputName } from '@core/controls';
import { joints } from '@core/joints';
import type { ConnectionKind } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';

type Does = 'motion' | 'joint' | 'stop' | 'command';

/**
 * Making a control (briefs 79, 80): something the robot can be told to do. It is more
 * general than a motion — it plays one, moves one motor, stops the robot, or is a command
 * a board handles by itself (a lamp, a sound, an algorithm). And, beside it, a connection:
 * a way commands reach the robot.
 */
export function NewControl({ onDone }: { onDone: () => void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const [what, setWhat] = useState<'control' | 'connection'>('control');
  const boards = project.parts.filter((p) => lookup(p.moduleId)?.programmable);
  const connections = project.connections ?? [];

  // ── a control
  const [name, setName] = useState('');
  const [does, setDoes] = useState<Does>(project.motions.length ? 'motion' : 'command');
  const [motion, setMotion] = useState(project.motions[0]?.id ?? '');
  const [mode, setMode] = useState<'hold' | 'once'>('hold');
  const [joint, setJoint] = useState(joints(project)[0]?.id ?? '');
  const [step, setStep] = useState(10);
  const [board, setBoard] = useState(boards[0]?.id ?? '');
  const [send, setSend] = useState('');
  const [input, setInput] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [via, setVia] = useState('');

  // The next key pressed becomes the control's key; Escape leaves it without one.
  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setInput(e.code === 'Escape' ? null : `key:${e.code}`);
      setListening(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listening]);

  const taken = input ? project.controls.find((c) => c.input === input) : undefined;
  const createControl = async () => {
    const action = does === 'motion' ? ({ kind: 'motion', motion, mode } as const) : does === 'joint' ? ({ kind: 'joint', joint, step } as const) : does === 'stop' ? ({ kind: 'stop' } as const) : ({ kind: 'command', controller: board, send } as const);
    // A key that gives another control already would change that one: here a new control is made.
    const made = await dispatch({ type: 'control.set', action, ...(name.trim() ? { label: name.trim() } : {}), ...(input && !taken ? { input } : {}), ...(via ? { via } : {}) });
    if (made) onDone();
  };

  // ── a connection
  const [linkName, setLinkName] = useState('');
  const [kind, setKind] = useState<ConnectionKind>('wifi');
  const [listener, setListener] = useState(boards[0]?.id ?? '');
  const [note, setNote] = useState('');
  const createConnection = async () => {
    const made = await dispatch({ type: 'connection.set', name: linkName.trim() || CONNECTION_KINDS[kind], kind, ...(listener ? { controller: listener } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
    if (made) onDone();
  };

  return (
    <div className="add-form">
      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={what === 'control' ? 'on' : ''} onClick={() => setWhat('control')}>
          <Gamepad2 size={14} /> A control
        </button>
        <button className={what === 'connection' ? 'on' : ''} onClick={() => setWhat('connection')}>
          <Link2 size={14} /> A connection
        </button>
      </div>

      {what === 'control' ? (
        <>
          <p className="add-lead">A control is something the robot can be told to do: walk forward, turn, switch a lamp on. It may play a motion designed here — or be a command one of its boards handles by itself.</p>
          <div className="field">
            <label>Name</label>
            <input className="input" autoFocus value={name} placeholder="Forward, lamp on…" spellCheck={false} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>It</label>
            <select className="input" value={does} onChange={(e) => setDoes(e.target.value as Does)}>
              <option value="motion" disabled={!project.motions.length}>
                plays a motion
              </option>
              <option value="joint" disabled={!joints(project).length}>
                moves one motor
              </option>
              <option value="stop">stops the robot</option>
              <option value="command" disabled={!boards.length}>
                is a command a board handles
              </option>
            </select>
          </div>
          {does === 'motion' && (
            <div className="field">
              <label>Motion</label>
              <span className="row" style={{ gap: 8 }}>
                <select className="input" value={motion} onChange={(e) => setMotion(e.target.value)}>
                  {project.motions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <select className="input" value={mode} onChange={(e) => setMode(e.target.value as 'hold' | 'once')}>
                  <option value="hold">while held</option>
                  <option value="once">once</option>
                </select>
              </span>
            </div>
          )}
          {does === 'joint' && (
            <div className="field">
              <label>Motor</label>
              <span className="row" style={{ gap: 8 }}>
                <select className="input" value={joint} onChange={(e) => setJoint(e.target.value)}>
                  {joints(project).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.joint.name}
                    </option>
                  ))}
                </select>
                <input className="input" type="number" style={{ width: 90 }} value={step} title="How far one press moves it, degrees or mm" onChange={(e) => setStep(Number(e.target.value))} />
              </span>
            </div>
          )}
          {does === 'command' && (
            <>
              <div className="field">
                <label>Board</label>
                <select className="input" value={board} onChange={(e) => setBoard(e.target.value)}>
                  {boards.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Command</label>
                <input className="input" value={send} placeholder="What the board is sent, in its own words: lamp on" spellCheck={false} maxLength={120} onChange={(e) => setSend(e.target.value)} />
              </div>
            </>
          )}
          <div className="field">
            <label>Key</label>
            <span className="row" style={{ gap: 8 }}>
              <button className={`btn sm ${listening ? 'primary' : ''}`} onClick={() => setListening(true)}>
                {listening ? 'Press a key…' : input ? inputName(input) : 'None — press to choose'}
              </button>
              {taken && <span className="insp-sub">already gives another control: this one is made without a key</span>}
            </span>
          </div>
          {connections.length > 0 && (
            <div className="field">
              <label>Arrives by</label>
              <select className="input" value={via} onChange={(e) => setVia(e.target.value)}>
                <option value="">not said</option>
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="add-form-foot">
            <button className="btn primary" disabled={does === 'command' && (!board || !send.trim())} onClick={() => void createControl()}>
              <Gamepad2 size={14} /> Add control
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="add-lead">A connection is a way commands reach the robot: Wi-Fi, Bluetooth, a cable — or a server on the Internet that is connected to it.</p>
          <div className="field">
            <label>Kind</label>
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ConnectionKind)}>
              {(Object.keys(CONNECTION_KINDS) as ConnectionKind[]).map((k) => (
                <option key={k} value={k}>
                  {CONNECTION_KINDS[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Name</label>
            <input className="input" value={linkName} placeholder={CONNECTION_KINDS[kind]} spellCheck={false} maxLength={40} onChange={(e) => setLinkName(e.target.value)} />
          </div>
          <div className="field">
            <label>Board</label>
            <select className="input" value={listener} onChange={(e) => setListener(e.target.value)}>
              <option value="">not said</option>
              {boards.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Note</label>
            <input className="input" value={note} placeholder="An address, a port, who is on the other end…" spellCheck={false} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="add-form-foot">
            <button className="btn primary" onClick={() => void createConnection()}>
              <Link2 size={14} /> Add connection
            </button>
          </div>
        </>
      )}
    </div>
  );
}
