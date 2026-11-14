import { GROUP_INFO, PART_GROUPS, groupOf, moduleGroup } from '@core/groups';
import type { ModuleDef, PartGroup, PartInstance } from '@core/types';
import { dispatch } from '@/state/store';

/** Which of the five standard groups a part is in, with the rule that puts a part there; it can be moved to another. */
export function Group({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const group = groupOf(part, def);
  const usual = moduleGroup(def);
  return (
    <>
      <div className="field" style={{ marginTop: 10, marginBottom: 0 }}>
        <label>Group</label>
        <select className="input" value={group} onChange={(e) => void dispatch({ type: 'part.group', ids: [part.id], group: e.target.value as PartGroup })}>
          {PART_GROUPS.map((g) => (
            <option key={g} value={g}>
              {GROUP_INFO[g].label}
              {g === usual && g !== group ? ' (its usual group)' : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="insp-sub" style={{ marginTop: 6 }}>
        {GROUP_INFO[group].rule}
      </div>
    </>
  );
}
