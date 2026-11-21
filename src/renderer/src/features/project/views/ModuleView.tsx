import { Crosshair, MousePointer2 } from 'lucide-react';
import { GROUP_INFO, moduleGroup } from '@core/groups';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef } from '@core/types';
import { HowMade } from '@/features/inspector/sections/HowMade';
import { Specs } from '@/features/inspector/sections/Specs';
import { PartPreview } from '@/features/parts/PartPreview';
import { useApp } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import '@/features/inspector/inspector.css';

const SHOWN = 24;

/** Where the robot has this part: how many, under which designators, in which sub-assemblies — each one a way into the 3D view. */
function InTheRobot({ def }: { def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const parts = project.parts.filter((p) => p.moduleId === def.id);
  // Six legs each with a "Femur" are six places, not one.
  const places = new Set(parts.map((p) => p.assemblyId ?? ''));
  const names = [...new Set([...places].map((id) => project.assemblies.find((a) => a.id === id)?.name ?? 'the robot itself'))];
  const show = (ids: string[]) => {
    select(ids);
    setWorkspace('assembly');
  };
  return (
    <div className="section">
      <div className="section-title">
        In the robot
        {parts.length > 0 && (
          <a className="link right" onClick={() => show(parts.map((p) => p.id))}>
            <Crosshair size={12} /> Show all
          </a>
        )}
      </div>
      {parts.length ? (
        <>
          <p className="desc" style={{ margin: '0 0 8px' }}>
            {parts.length} {parts.length === 1 ? 'is' : 'are'} used, in {places.size === 1 ? names[0] : `${places.size} places${names.length <= 3 ? ` (${names.join(', ')})` : ''}`}.
          </p>
          <div className="pv-tags">
            {parts.slice(0, SHOWN).map((p) => (
              <button key={p.id} className="pv-tag link mono" title={`${p.name} — show it in the robot`} onClick={() => show([p.id])}>
                {p.id}
              </button>
            ))}
            {parts.length > SHOWN && <span className="pv-tag">+{parts.length - SHOWN}</span>}
          </div>
        </>
      ) : (
        <p className="desc" style={{ margin: 0 }}>
          Not used in the robot: kept in the project for later.
        </p>
      )}
    </div>
  );
}

/** A part of the project's library or one of its own designs: the part in 3D to turn and look at, beside what it is, how it is made and where it sits. */
export function ModuleView({ def }: { def: ModuleDef }) {
  const group = moduleGroup(def);
  const made = def.manufacturing;
  return (
    <div className="pv-part">
      <div className="pv-stage">
        <PartPreview key={def.id} module={def} sectionTool />
        <div className="pv-stage-hint">
          <MousePointer2 size={12} /> Drag to turn · wheel to zoom
        </div>
      </div>
      <aside className="pv-sheet workspace-dock-scroll">
        <div className="section">
          <div className="facts" style={{ marginTop: 0 }}>
            <span className="fact" title={`${GROUP_INFO[group].what} — ${GROUP_INFO[group].holds}.`}>
              <GroupIcon group={group} size={12} />
              {GROUP_INFO[group].label}
            </span>
            {made ? <span className="fact make">Made here · {[PROCESS_LABEL[made.process], made.material].filter(Boolean).join(' · ')}</span> : <span className="fact buy">Bought</span>}
            <span className="fact">{CATEGORY_LABEL[def.category]}</span>
            {def.pins?.length ? <span className="fact">{def.pins.length} pins</span> : null}
            {def.ports?.length ? <span className="fact">{def.ports.length} mounting points</span> : null}
          </div>
          {def.description && <p className="desc pv-desc">{def.description}</p>}
          {!made && def.standard && <p className="desc pv-desc">Made to {def.standard}.</p>}
        </div>
        {made && <HowMade def={def} />}
        <InTheRobot def={def} />
        <Specs def={def} />
        {def.ports?.length ? (
          <div className="section">
            <div className="section-title">Mounting points</div>
            <div className="kv">
              {def.ports.map((port) => (
                <div key={port.id} style={{ display: 'contents' }}>
                  <span className="k" title={port.note}>
                    {port.id}
                  </span>
                  <span className="v">{[port.kind, port.diameter !== undefined ? `Ø${port.diameter}` : null].filter(Boolean).join(' · ')}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {def.pins?.length ? (
          <div className="section">
            <div className="section-title">Pins</div>
            <div className="pv-tags">
              {def.pins.map((pin) => (
                <span key={pin.id} className={`pv-tag mono pin-${pin.kind}`} title={[pin.name, ...(pin.functions ?? [])].join(' · ')}>
                  {pin.id}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
