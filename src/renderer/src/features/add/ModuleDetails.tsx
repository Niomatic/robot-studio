import { Plus } from 'lucide-react';
import { GROUP_INFO, moduleGroup } from '@core/groups';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef } from '@core/types';
import { assemblyLabel } from '@/ui/assemblyLabel';
import { Specs } from '@/features/inspector/sections/Specs';
import { PartPreview } from '@/features/parts/PartPreview';
import { useApp } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import '@/features/inspector/inspector.css';

interface ModuleDetailsProps {
  def: ModuleDef;
  /** Sub-assembly the part will go into; '' = directly under the robot. */
  into: string;
  onInto(assemblyId: string): void;
  onAdd(): void;
}

/** The part that is picked in the catalogue: what it looks like, what it is, and the button that adds it. */
export function ModuleDetails({ def, into, onInto, onAdd }: ModuleDetailsProps) {
  const project = useApp((s) => s.project)!;
  const group = moduleGroup(def);
  const made = def.manufacturing;
  return (
    <div className="add-details">
      <PartPreview module={def} />
      <div className="add-details-body">
        <div className="insp-title">{def.name}</div>
        <div className="facts">
          <span className="fact" title={`${GROUP_INFO[group].what} — ${GROUP_INFO[group].holds}.`}>
            <GroupIcon group={group} size={12} />
            {GROUP_INFO[group].label}
          </span>
          {made ? <span className="fact make">Made here · {PROCESS_LABEL[made.process]}</span> : <span className="fact buy">Bought</span>}
          <span className="fact">{CATEGORY_LABEL[def.category]}</span>
        </div>
        {def.description && <p className="desc">{def.description}</p>}
        <Specs def={def} />
      </div>
      <div className="add-details-foot">
        {project.assemblies.length > 0 && (
          <div className="field">
            <label>Goes into</label>
            <select className="input" value={into} onChange={(e) => onInto(e.target.value)}>
              <option value="">Robot (top level)</option>
              {project.assemblies.map((a) => (
                <option key={a.id} value={a.id}>
                  {assemblyLabel(project, a.id)}
                </option>
              ))}
            </select>
          </div>
        )}
        <button className="btn primary block" onClick={onAdd}>
          <Plus size={14} /> Add to the robot
        </button>
      </div>
    </div>
  );
}
