import { Compass, Footprints, Pencil, Plus, Ruler, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { sensorAttachmentIssue, type SimulationSensor } from '@core/sensors';
import { SensorEditor } from '@/features/simulation/SensorEditor';
import { SENSOR_LABEL } from '@/features/simulation/sensorText';
import { dispatch, useApp } from '@/state/store';
import { Block } from './blocks';

const icon = { imu: Compass, joint_encoder: Ruler, foot_contact: Footprints };

export function SimulationSensors() {
  const project = useApp((s) => s.project)!;
  const [edit, setEdit] = useState<SimulationSensor | 'new' | null>(null);
  const sensors = project.sensors ?? [];
  return (
    <Block title="Simulation sensors" aside={<button className="btn sm" onClick={() => setEdit('new')}><Plus size={13} /> Add sensor</button>}>
      {sensors.length === 0 && <p className="pv-none">Add an IMU, joint encoder or foot contact sensor to the simulation model.</p>}
      {sensors.map((sensor) => {
        const Icon = icon[sensor.kind];
        const target = sensor.kind === 'joint_encoder'
          ? project.mates.find((mate) => mate.id === sensor.jointId)?.joint?.name
          : project.parts.find((part) => part.id === sensor.partId)?.name;
        const issue = sensorAttachmentIssue(project, sensor);
        return (
          <div className="pv-row" key={sensor.id}>
            <span className="pv-icon tone-motion"><Icon size={15} /></span>
            <div className="pv-row-main">
              <b>{sensor.name}</b>
              <span>{SENSOR_LABEL[sensor.kind]} · {target ?? issue}</span>
            </div>
            <button className="icon-btn" type="button" title={`Edit ${sensor.name}`} aria-label={`Edit ${sensor.name}`} onClick={() => setEdit(sensor)}><Pencil size={14} /></button>
            <button className="icon-btn" type="button" title={`Remove ${sensor.name}`} aria-label={`Remove ${sensor.name}`}
              onClick={() => void dispatch({ type: 'sensor.remove', id: sensor.id })}><Trash2 size={14} /></button>
          </div>
        );
      })}
      {edit && <SensorEditor key={edit === 'new' ? project.id : edit.id} sensor={edit === 'new' ? undefined : edit} close={() => setEdit(null)} />}
    </Block>
  );
}
