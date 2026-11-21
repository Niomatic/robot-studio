import { Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { MAX_DRIVE_WHEELS, normalizeDriveBase, resolveDriveBase, type DriveBase } from '@core/drivebase';
import { joints } from '@core/joints';
import { dispatch, useApp, useLookup } from '@/state/store';
import { BASE_NAME } from './driveBaseControls';

interface WheelDraft {
  id: number;
  joint: string;
  radius: string;
  steering: string;
  roller: 1 | -1;
}

export function DriveBaseSetup({ close }: { close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const original = useRef(JSON.stringify(project.driveBase));
  const nextId = useRef(project.driveBase?.wheels.length ?? 0);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [kind, setKind] = useState<DriveBase['kind']>(project.driveBase?.kind ?? 'differential');
  const [wheels, setWheels] = useState<WheelDraft[]>(() => project.driveBase?.wheels.map((wheel, id) => ({
    id, joint: wheel.joint, radius: String(wheel.radius_mm), steering: wheel.steering ?? '', roller: wheel.roller ?? 1,
  })) ?? []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const all = joints(project);
  const wheelParts = new Map(project.parts.flatMap((part) => {
    const module = lookup(part.moduleId);
    return module?.category === 'wheel' && part.visible !== false ? [[part.id, module] as const] : [];
  }));
  const spin = all.filter((mate) => mate.joint.type === 'continuous' && wheelParts.has(mate.b.partId));
  const steer = all.filter((mate) => mate.joint.type === 'revolute');
  const unused = spin.find((mate) => !wheels.some((wheel) => wheel.joint === mate.id));
  const canAdd = !!unused && wheels.length < (kind === 'mecanum' ? 4 : MAX_DRIVE_WHEELS);
  const changed = original.current !== JSON.stringify(project.driveBase);

  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    return () => current?.close();
  }, []);

  function radiusOf(joint: string): string {
    const mate = spin.find((candidate) => candidate.id === joint);
    const diameter = mate && wheelParts.get(mate.b.partId)?.specs?.diameter_mm;
    return typeof diameter === 'number' ? String(diameter / 2) : '';
  }

  function update(id: number, patch: Partial<WheelDraft>): void {
    setError('');
    setWheels((before) => before.map((wheel) => wheel.id === id ? { ...wheel, ...patch } : wheel));
  }

  function addWheel(): void {
    if (!unused || !canAdd) return;
    const joint = unused.id;
    const wheel: WheelDraft = { id: nextId.current++, joint, radius: radiusOf(joint), steering: '', roller: 1 };
    setError('');
    setWheels((before) => [...before, wheel]);
  }

  async function save(base: DriveBase | null): Promise<void> {
    if (pending || changed) return;
    setPending(true);
    const result = await dispatch({ type: 'driveBase.set', base });
    if (result) close();
    else setPending(false);
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const base: DriveBase = { kind, wheels: wheels.map(({ joint, radius, roller, steering }) => ({
      joint,
      radius_mm: Number(radius),
      ...(kind === 'mecanum' ? { roller } : {}),
      ...(kind === 'steered' && steering ? { steering } : {}),
    })) };
    try {
      resolveDriveBase({ ...project, driveBase: normalizeDriveBase(base) }, lookup);
    } catch (issue) {
      setError((issue as Error).message);
      return;
    }
    void save(base);
  }

  return (
    <dialog ref={dialog} className="dialog drive-base-dialog" aria-labelledby={title}
      onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (!pending) close();
      }}>
      <form onSubmit={submit}>
        <header className="dialog-head">
          <h2 id={title}>Configure drive base</h2>
          <button className="icon-btn" type="button" aria-label="Close drive base setup" onClick={close} disabled={pending}><X size={16} /></button>
        </header>
        <div className="dialog-body drive-base-setup">
          <label>
            Drive type
            <select autoFocus className="input" value={kind} onChange={(event) => { setKind(event.target.value as DriveBase['kind']); setError(''); }}>
              {Object.entries(BASE_NAME).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <p>{spin.length ? 'Assign the continuous joints that spin the wheels. Wheel positions and axes come from the assembly.' : 'In the assembly, give each moving wheel a continuous joint first.'}</p>
          {wheels.map((wheel, index) => (
            <div className="drive-wheel" key={wheel.id}>
              <label>
                {`Wheel joint ${index + 1}`}
                <select required className="input" value={wheel.joint} onChange={(event) => update(wheel.id, { joint: event.target.value, radius: radiusOf(event.target.value) })}>
                  {!spin.some((mate) => mate.id === wheel.joint) && <option value={wheel.joint}>Unavailable · {wheel.joint}</option>}
                  {spin.map((mate) => <option key={mate.id} value={mate.id} disabled={wheels.some((other) => other.id !== wheel.id && other.joint === mate.id)}>{mate.joint.name}</option>)}
                </select>
              </label>
              <label>
                Radius (mm)
                <input required className="input num" type="number" step="any" min="0" value={wheel.radius} onChange={(event) => update(wheel.id, { radius: event.target.value })} />
              </label>
              {kind === 'steered' && <label>
                Steering joint
                <select className="input" value={wheel.steering} onChange={(event) => update(wheel.id, { steering: event.target.value })}>
                  <option value="">Fixed</option>
                  {!!wheel.steering && !steer.some((mate) => mate.id === wheel.steering) && <option value={wheel.steering}>Missing · {wheel.steering}</option>}
                  {steer.map((mate) => <option key={mate.id} value={mate.id}>{mate.joint.name}</option>)}
                </select>
              </label>}
              {kind === 'mecanum' && <label>
                Roller angle
                <select className="input" value={wheel.roller} onChange={(event) => update(wheel.id, { roller: event.target.value === '1' ? 1 : -1 })}>
                  <option value={1}>+45°</option>
                  <option value={-1}>−45°</option>
                </select>
              </label>}
              <button className="icon-btn" type="button" aria-label={`Remove wheel ${index + 1}`} onClick={() => { setWheels((before) => before.filter((row) => row.id !== wheel.id)); setError(''); }}><X size={15} /></button>
            </div>
          ))}
          <div>
            <button className="btn" type="button" onClick={addWheel} disabled={!canAdd}><Plus size={14} /> Add wheel</button>
          </div>
          {(error || changed) && <p role="alert" className="drive-base-error">{changed ? 'The saved base changed. Close setup and reopen it to edit the latest version.' : error}</p>}
        </div>
        <footer className="drive-base-footer">
          {project.driveBase && <button type="button" className="btn ghost danger" disabled={pending || changed} onClick={() => void save(null)}>Remove base</button>}
          <span className="grow" />
          <button type="button" className="btn" onClick={close} disabled={pending}>Cancel</button>
          <button type="submit" className="btn primary" disabled={pending || changed || wheels.length < 2}>Save base</button>
        </footer>
      </form>
    </dialog>
  );
}
