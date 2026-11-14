import { GROUP_INFO, moduleGroup } from '@core/groups';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef } from '@core/types';
import { Specs } from '@/features/inspector/sections/Specs';
import { PartPreview } from '@/features/parts/PartPreview';
import { GroupIcon } from '@/ui/GroupIcon';

/** A part of the project's library or one of its own designs: what it looks like, and what it is. */
export function ModuleView({ def }: { def: ModuleDef }) {
  const group = moduleGroup(def);
  const made = def.manufacturing;
  return (
    <div className="project-module">
      <div className="project-3d">
        <PartPreview module={def} />
      </div>
      <div className="project-module-about">
        <div className="section">
          <div className="facts">
            <span className="fact" title={`${GROUP_INFO[group].what} — ${GROUP_INFO[group].holds}.`}>
              <GroupIcon group={group} size={12} />
              {GROUP_INFO[group].label}
            </span>
            {made ? <span className="fact make">Made here · {[PROCESS_LABEL[made.process], made.material].filter(Boolean).join(' · ')}</span> : <span className="fact buy">Bought</span>}
            <span className="fact">{CATEGORY_LABEL[def.category]}</span>
            {def.pins?.length ? <span className="fact">{def.pins.length} pins</span> : null}
            {def.ports?.length ? <span className="fact">{def.ports.length} mounting points</span> : null}
          </div>
          {def.description && <p className="desc">{def.description}</p>}
          {made?.note && <p className="desc">{made.note}</p>}
        </div>
        <Specs def={def} />
      </div>
    </div>
  );
}
