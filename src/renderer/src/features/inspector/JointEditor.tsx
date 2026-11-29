import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { JointCommand } from '@core/commands/joints';
import { travelPerRev } from '@core/transmission';
import type { JointType } from '@core/types';
import { client } from '@/state/api';
import { historyScope, useApp, useLookup } from '@/state/store';
import './jointEditor.css';

export function JointEditor({ close }: { close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [mateId, setMateId] = useState('');
  const [type, setType] = useState<JointType>('continuous');
  const [actuator, setActuator] = useState('');
  const [transmission, setTransmission] = useState('');
  const [name, setName] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const mates = project.mates.filter((mate) => !mate.joint);
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  const selected = mates.find((mate) => mate.id === mateId);
  const units = type === 'prismatic' ? 'mm' : '°';
  const transmissions = project.parts.filter((part) => travelPerRev(lookup(part.moduleId)));

  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    return () => current?.close();
  }, []);

  function select(id: string): void {
    setMateId(id);
    const mate = mates.find((candidate) => candidate.id === id);
    const parent = mate && parts.get(mate.a.partId);
    const child = mate && parts.get(mate.b.partId);
    setType(child && lookup(child.moduleId)?.category === 'wheel' ? 'continuous' : 'revolute');
    setActuator(parent && lookup(parent.moduleId)?.category === 'motor' ? parent.id : '');
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selected || pending) return;
    const limits = type === 'continuous' ? {} : { min: Number(min), max: Number(max) };
    setPending(true);
    const cmd: JointCommand = {
      type: 'joint.define',
      mateId,
      requireRigid: true,
      joint: { name, type, actuator: actuator || null, transmission: type === 'prismatic' && transmission ? transmission : null, ...limits },
    };
    try {
      await client.call('dispatch', { cmd, scope: historyScope() });
      close();
    } catch (cause) {
      setError((cause as Error).message);
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} className="dialog joint-editor" aria-labelledby={title}
      onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}
      onKeyDown={(event) => event.stopPropagation()}>
      <form onSubmit={(event) => void submit(event)} onChange={() => setError('')}>
        <header className="dialog-head">
          <h2 id={title}>Add joint</h2>
          <span className="grow" />
          <button className="icon-btn" type="button" aria-label="Close joint editor" disabled={pending} onClick={close}><X size={16} /></button>
        </header>
        <div className="dialog-body joint-editor-fields">
          <label>
            Mate
            <select required className="input" value={mateId} onChange={(event) => select(event.target.value)}>
              <option value="">Choose a fixed mate</option>
              {mates.map((mate) => <option key={mate.id} value={mate.id}>{mate.id} · {parts.get(mate.a.partId)?.name} → {parts.get(mate.b.partId)?.name}</option>)}
            </select>
          </label>
          <label>
            Joint type
            <select className="input" value={type} onChange={(event) => setType(event.target.value as JointType)}>
              <option value="continuous">Continuous rotation</option>
              <option value="revolute">Limited rotation</option>
              <option value="prismatic">Linear slide</option>
            </select>
          </label>
          {type !== 'continuous' && <div className="joint-editor-limits">
            <label>Minimum ({units}) <input required className="input num" type="number" step="any" value={min} onChange={(event) => setMin(event.target.value)} /></label>
            <label>Maximum ({units}) <input required className="input num" type="number" step="any" value={max} onChange={(event) => setMax(event.target.value)} /></label>
          </div>}
          <label>
            Actuator
            <select className="input" value={actuator} onChange={(event) => setActuator(event.target.value)}>
              <option value="">None (passive)</option>
              {project.parts.filter((part) => !part.route).map((part) => <option key={part.id} value={part.id}>{part.name} · {part.id}</option>)}
            </select>
          </label>
          {type === 'prismatic' && <label>
            Transmission
            <select className="input" value={transmission} onChange={(event) => setTransmission(event.target.value)}>
              <option value="">None</option>
              {transmissions.map((part) => <option key={part.id} value={part.id}>{part.name} · {part.id} · {travelPerRev(lookup(part.moduleId))} mm per turn</option>)}
            </select>
          </label>}
          <label>Name (optional) <input className="input" value={name} onChange={(event) => setName(event.target.value)} /></label>
          {error && <p className="joint-editor-error" role="alert">{error}</p>}
        </div>
        <footer className="joint-editor-footer">
          <button className="btn" type="button" onClick={close} disabled={pending}>Cancel</button>
          <button className="btn primary" type="submit" disabled={!selected || pending}>Add joint</button>
        </footer>
      </form>
    </dialog>
  );
}
