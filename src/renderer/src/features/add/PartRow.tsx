import { Plus } from 'lucide-react';
import type { ModuleDef } from '@core/types';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { moduleSummary } from '@/ui/moduleText';

/** One part in a list of the Add dialog. A click shows it on the right; a double-click or + adds it. */
export function PartRow({ def, picked, onPick, onAdd }: { def: ModuleDef; picked: boolean; onPick(id: string): void; onAdd(id: string): void }) {
  return (
    <div className={`lib-item ${picked ? 'picked' : ''}`} title="Click to look at it · double-click to add it" onClick={() => onPick(def.id)} onDoubleClick={() => onAdd(def.id)}>
      <div className="ico">
        <CategoryIcon category={def.category} />
      </div>
      <div className="txt">
        <div className="name">{def.name}</div>
        <div className="sub">{moduleSummary(def)}</div>
      </div>
      {def.manufacturing && <span className="badge make">Made here</span>}
      <button
        className="icon-btn sm add"
        title="Add to the robot"
        onClick={(e) => {
          e.stopPropagation();
          onAdd(def.id);
        }}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
