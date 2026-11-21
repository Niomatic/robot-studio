import { useRef, useState, type FormEvent } from 'react';
import { joints } from '@core/joints';
import { MIN_CONTACT_RADIUS_MM, SENSOR_NAME_MAX, normalizeSimulationSensor, type SimulationSensor } from '@core/sensors';
import type { Vec3 } from '@core/types';
import { client } from '@/state/api';
import { historyScope, useApp } from '@/state/store';
import { ModelEditor } from './ModelEditor';
import { SENSOR_LABEL } from './sensorText';

type VectorDraft = [string, string, string];
const axes = ['X', 'Y', 'Z'] as const;
const textVector = (vector?: Vec3): VectorDraft => vector ? [String(vector[0]), String(vector[1]), String(vector[2])] : ['0', '0', '0'];

function VectorField({ label, value, onChange }: { label: string; value: VectorDraft; onChange(next: VectorDraft): void }) {
  return (
    <fieldset className="sim-model-vector">
      <legend>{label}</legend>
      {axes.map((axis, index) => <label key={axis}>{axis}
        <input className="input num" required type="number" step="any" value={value[index]}
          onChange={(event) => onChange(value.map((coordinate, i) => i === index ? event.target.value : coordinate) as VectorDraft)} />
      </label>)}
    </fieldset>
  );
}

export function SensorEditor({ sensor, close }: { sensor?: SimulationSensor; close(): void }) {
  const project = useApp((s) => s.project)!;
  const [id] = useState(() => sensor?.id ?? `SN-${crypto.randomUUID()}`);
  const original = useRef(JSON.stringify(sensor));
  const changed = original.current !== JSON.stringify(project.sensors?.find((candidate) => candidate.id === id));
  const [name, setName] = useState(sensor?.name ?? '');
  const [kind, setKind] = useState<SimulationSensor['kind']>(sensor?.kind ?? 'imu');
  const [partId, setPartId] = useState(sensor && sensor.kind !== 'joint_encoder' ? sensor.partId : '');
  const [jointId, setJointId] = useState(sensor?.kind === 'joint_encoder' ? sensor.jointId : '');
  const [position, setPosition] = useState(() => textVector(sensor && sensor.kind !== 'joint_encoder' ? sensor.position_mm : undefined));
  const [rotation, setRotation] = useState(() => textVector(sensor?.kind === 'imu' ? sensor.rotation_deg : undefined));
  const [radius, setRadius] = useState(sensor?.kind === 'foot_contact' ? String(sensor.radius_mm) : '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const targets = project.parts.filter((part) => !part.route);
  const mates = joints(project);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (pending || changed) return;
    const base = { id, name, kind };
    const site = { ...base, partId, position_mm: position.map(Number) };
    const payload = kind === 'joint_encoder' ? { ...base, jointId }
      : kind === 'imu' ? { ...site, rotation_deg: rotation.map(Number) }
      : { ...site, radius_mm: Number(radius) };
    setPending(true);
    setError('');
    try {
      const next = normalizeSimulationSensor(payload);
      await client.call('dispatch', { cmd: { type: 'sensor.set', sensor: next }, scope: historyScope() });
      close();
    } catch (cause) {
      setError((cause as Error).message);
      setPending(false);
    }
  }

  return (
    <ModelEditor title={sensor ? 'Edit simulation sensor' : 'Add simulation sensor'} close={close} pending={pending} onSubmit={(event) => void submit(event)}
      actions={<>
        <span className="grow" />
        <button type="button" className="btn" disabled={pending} onClick={close}>Cancel</button>
        <button type="submit" className="btn primary" disabled={pending || changed}>Save sensor</button>
      </>}>
      <label>Name<input autoFocus className="input" required maxLength={SENSOR_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Kind<select className="input" value={kind} onChange={(event) => setKind(event.target.value as SimulationSensor['kind'])}>
        {Object.entries(SENSOR_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {kind === 'joint_encoder' ? <label>Joint
        <select required className="input" value={jointId} onChange={(event) => setJointId(event.target.value)}>
          <option value="">Choose a joint</option>
          {jointId && !mates.some((mate) => mate.id === jointId) && <option value={jointId}>Unavailable · {jointId}</option>}
          {mates.map((mate) => <option value={mate.id} key={mate.id}>{mate.joint.name} · {mate.id}</option>)}
        </select>
      </label> : <>
        <label>Mounted on part
          <select required className="input" value={partId} onChange={(event) => setPartId(event.target.value)}>
            <option value="">Choose a part</option>
            {partId && !targets.some((part) => part.id === partId) && <option value={partId}>Unavailable · {partId}</option>}
            {targets.map((part) => <option value={part.id} key={part.id}>{part.name} · {part.id}</option>)}
          </select>
        </label>
        <VectorField label="Local position (mm)" value={position} onChange={setPosition} />
        {kind === 'imu' ? <VectorField label="Local rotation (°)" value={rotation} onChange={setRotation} /> :
          <label>Contact radius (mm)<input className="input num" type="number" required min={MIN_CONTACT_RADIUS_MM} step="any" value={radius} onChange={(event) => setRadius(event.target.value)} /></label>}
      </>}
      {(error || changed) && <p role="alert" className="sim-model-error">{changed ? 'The saved sensor changed. Reopen the editor to use the latest version.' : error}</p>}
    </ModelEditor>
  );
}
