import { ChevronDown, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GROUP_INFO, PART_GROUPS, groupCounts } from '@core/groups';
import type { GroupView } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import './groups.css';

/** One click on the eye goes to the next way of drawing the group. */
const NEXT: Record<GroupView, GroupView> = { shown: 'faded', faded: 'hidden', hidden: 'shown' };
const SAYS: Record<GroupView, string> = {
  shown: 'Shown · click to make it see-through',
  faded: 'See-through · click to hide it',
  hidden: 'Hidden · click to show it',
};

/**
 * The five standard groups every robot is organised in (brief 48): the chassis, what moves
 * it, its electronics, its wiring and piping, its covers. Each row says how many parts the
 * group holds; its eye shows the group, makes it see-through, or hides it in the 3D view.
 */
export function Groups() {
  const project = useApp((s) => s.project)!;
  const view = useApp((s) => s.groupView);
  const setView = useApp((s) => s.setGroupView);
  const lookup = useLookup();
  const [open, setOpen] = useState(true);
  const counts = useMemo(() => groupCounts(project, lookup), [project, lookup]);
  const changed = PART_GROUPS.filter((g) => view[g] && view[g] !== 'shown');

  return (
    <div className="panel groups">
      <div className="panel-head">
        <button className="groups-fold" onClick={() => setOpen(!open)} title={open ? 'Fold the groups' : 'The five groups every robot is organised in'}>
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Groups
        </button>
        {changed.length > 0 && (
          <button className="groups-reset" onClick={() => changed.forEach((g) => setView(g, 'shown'))}>
            Show all
          </button>
        )}
      </div>
      {open &&
        PART_GROUPS.map((group) => {
          const info = GROUP_INFO[group];
          const now = view[group] ?? 'shown';
          return (
            <div key={group} className={`group-row ${now} ${counts[group] ? '' : 'no-parts'}`} title={`${info.what} — ${info.holds}.`}>
              <GroupIcon group={group} size={15} />
              <span className="name">{info.label}</span>
              <span className="count">{counts[group] || '—'}</span>
              <button className="icon-btn sm eye" title={SAYS[now]} aria-label={`${info.label}: ${SAYS[now]}`} onClick={() => setView(group, NEXT[now])}>
                {now === 'hidden' ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          );
        })}
    </div>
  );
}
