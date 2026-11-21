import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { resolveActuator } from '@core/actuators';
import type { ModuleDef } from '@core/types';
import { useApp } from '@/state/store';
import { Block, Fact } from '../blocks';
import { ActuatorEditor } from './ActuatorEditor';
import { fieldsForMode, MODE_NAME, SOURCE_NAME } from './actuatorFields';
import './actuator.css';

export function ActuatorBlock({ def, partId }: { def: ModuleDef; partId?: string }) {
  const part = useApp((s) => s.project?.parts.find((candidate) => candidate.id === partId));
  const [editing, setEditing] = useState(false);
  if (!part || (def.category !== 'motor' && !def.actuator && !part.actuator)) return null;
  const { profile } = resolveActuator(part, def);
  const source = profile?.source;
  return (
    <Block title="Actuator model" right={source && <span className={source.kind === 'assumed' ? 'actuator-assumed' : undefined}>{SOURCE_NAME[source.kind]}</span>}>
      {profile ? <>
        <div className="dt-facts"><Fact k="Control mode">{MODE_NAME[profile.mode]}</Fact></div>
        <div className="dt-specs actuator-values">
          {fieldsForMode(profile.mode).map(({ key, label, unit }) => profile[key] === undefined ? null : (
            <div key={key}><span className="k">{label}</span><span className="v">{Number(profile[key].toPrecision(4))}{unit && <i>{unit}</i>}</span></div>
          ))}
        </div>
        <details className="actuator-source">
          <summary>Model source</summary>
          <p className="dt-note">{source?.reference}</p>
          {source?.nominal_reference && <p className="dt-note">Nominal ratings · {source.nominal_reference}</p>}
          <p className="dt-note">{part.actuator ? 'Override for this motor instance.' : def.actuator ? 'Model inherited from the module.' : 'Inferred from catalogue ratings.'}</p>
        </details>
      </> : <p className="dt-note">No actuator model is defined for this motor.</p>}
      <button className="btn actuator-config" onClick={() => setEditing(true)}><SlidersHorizontal size={14} /> Configure…</button>
      {editing && <ActuatorEditor key={part.id} part={part} profile={profile} close={() => setEditing(false)} />}
    </Block>
  );
}
