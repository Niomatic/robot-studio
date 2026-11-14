import { ChevronDown, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { GROUP_INFO } from '@core/groups';
import type { GroupView, PartGroup } from '@core/types';
import { useApp } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import type { TreeDrop } from './useTreeDrop';

/** One click on the eye goes to the next way of drawing the group. */
const NEXT: Record<GroupView, GroupView> = { shown: 'faded', faded: 'hidden', hidden: 'shown' };
const SAYS: Record<GroupView, string> = {
  shown: 'Shown · click to make it see-through',
  faded: 'See-through · click to hide it',
  hidden: 'Hidden · click to show it',
};

/**
 * One of the five standard groups, the top level of the outline: its icon, how many parts
 * it holds, and the eye that shows it, makes it see-through or hides it in the 3D view.
 * A click opens it; a part dropped on it becomes part of the group.
 */
export function GroupRow({ group, count, open, drop, onToggle }: { group: PartGroup; count: number; open: boolean; drop: TreeDrop; onToggle: () => void }) {
  const view = useApp((s) => s.groupView[group]) ?? 'shown';
  const setView = useApp((s) => s.setGroupView);
  const info = GROUP_INFO[group];
  return (
    <div
      className={`tree-item group-row view-${view} ${count ? '' : 'no-parts'} ${drop.isOver({ group }) ? 'drop-target' : ''}`}
      title={`${info.what} — ${info.holds}.`}
      onClick={onToggle}
      onDragOver={(e) => drop.allow(e, { group })}
      onDrop={(e) => drop.drop(e, { group })}
    >
      <span className="fold">{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</span>
      <GroupIcon group={group} size={15} />
      <span className="name">{info.label}</span>
      <span className="count">{count || '—'}</span>
      <button
        className="icon-btn sm eye"
        title={SAYS[view]}
        aria-label={`${info.label}: ${SAYS[view]}`}
        onClick={(e) => {
          e.stopPropagation();
          setView(group, NEXT[view]);
        }}
      >
        {view === 'hidden' ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
}
