import { ChevronDown, ChevronUp, Copy, Layers, Trash2, X } from 'lucide-react';
import { GROUP_INFO, groupOf } from '@core/groups';
import { isRouted } from '@core/routes';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef, type PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { GroupIcon } from '@/ui/GroupIcon';
import { TextField } from '@/ui/TextField';
import { assemblyLabel } from './AssemblyInspector';
import { BelongsTo } from './sections/BelongsTo';
import { Disclosure } from './sections/Disclosure';
import { Group } from './sections/Group';
import { HowMade } from './sections/HowMade';
import { Mating } from './sections/Mating';
import { Motion } from './sections/Motion';
import { PickedFace } from './sections/PickedFace';
import { Pins } from './sections/Pins';
import { Program, ProgramState } from './sections/Program';
import { Specs } from './sections/Specs';
import { Transform } from './sections/Transform';
import { Wire } from './sections/Wire';
import { WiredTo } from './sections/WiredTo';

const mass = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g * 10) / 10} g`);

/**
 * A part of the robot, in two steps (brief 36). First a summary anyone can read: what it
 * is, whether it is made or bought, and how it moves. "All details" then opens the rest:
 * how it is made, the program on it, what it is wired to, and the numbers.
 */
export function PartCard({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const workspace = useApp((s) => s.workspace);
  const details = useApp((s) => s.partDetails);
  const setDetails = useApp((s) => s.setPartDetails);
  const select = useApp((s) => s.select);
  const made = def.manufacturing;
  const group = groupOf(part, def);
  const count = project.parts.filter((p) => p.moduleId === def.id).length;
  return (
    <>
      <div className="section card-head">
        <div className="card-title">
          <div className={`card-ico ${made ? 'make' : ''}`}>{made ? <Layers size={18} /> : <CategoryIcon category={def.category} size={18} />}</div>
          <div className="grow">
            <div className="insp-title">{part.name}</div>
            <div className="insp-sub">
              {part.assemblyId ? assemblyLabel(project, part.assemblyId) : 'Robot'} · {part.id}
            </div>
          </div>
          <button className="icon-btn sm" title="Close (Esc)" onClick={() => select([])}>
            <X size={14} />
          </button>
        </div>
        {def.description && <p className="desc">{def.description}</p>}
        <div className="facts">
          <span className="fact" title={`${GROUP_INFO[group].what} — ${GROUP_INFO[group].holds}.`}>
            <GroupIcon group={group} size={12} />
            {GROUP_INFO[group].label}
          </span>
          {made ? (
            <>
              <span className="fact make">Made here</span>
              <span className="fact">{PROCESS_LABEL[made.process]}</span>
              {made.material && <span className="fact">{made.material}</span>}
            </>
          ) : (
            <>
              <span className="fact buy">Bought</span>
              <span className="fact">{part.route ? (def.subcategory ?? CATEGORY_LABEL[def.category]) : CATEGORY_LABEL[def.category]}</span>
            </>
          )}
          {def.mass_g !== undefined && <span className="fact">{mass(def.mass_g)}</span>}
          {count > 1 && <span className="fact">{count} in the robot</span>}
        </div>
        {def.programmable && <ProgramState part={part} />}
      </div>
      {isRouted(part) ? <Wire part={part} def={def} /> : workspace !== 'schematic' && <Motion part={part} />}
      <PickedFace part={part} def={def} />
      {details && (
        <>
          {made ? <HowMade def={def} /> : <Specs def={def} />}
          {def.programmable && <Program part={part} def={def} />}
          {def.pins?.length ? <WiredTo part={part} def={def} /> : null}
          <div className="section">
            <div className="section-title">Name</div>
            <TextField value={part.name} onCommit={(name) => void dispatch({ type: 'part.update', id: part.id, patch: { name } })} />
            {def.name !== part.name && (
              <div className="insp-sub" style={{ marginTop: 6 }}>
                {def.name}
              </div>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn sm" title="Ctrl+D" onClick={() => void dispatch({ type: 'part.duplicate', id: part.id })}>
                <Copy size={13} /> Duplicate
              </button>
              <button className="btn sm danger" title="Del" onClick={() => void dispatch({ type: 'part.remove', ids: [part.id] })}>
                <Trash2 size={13} /> Delete
              </button>
            </div>
          </div>
          <Disclosure title="Numbers" hint="place, ports, pins">
            <div className="section">
              {!part.route && <BelongsTo part={part} />}
              <Group part={part} def={def} />
            </div>
            {!part.route && <Transform part={part} />}
            {def.ports?.length && !part.route ? <Mating part={part} def={def} /> : null}
            {def.pins?.length ? <Pins part={part} def={def} /> : null}
            {made && <Specs def={def} />}
          </Disclosure>
        </>
      )}
      <div className="section card-foot">
        <button className="btn block" onClick={() => setDetails(!details)}>
          {details ? 'Less' : 'All details'}
          {details ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>
    </>
  );
}
