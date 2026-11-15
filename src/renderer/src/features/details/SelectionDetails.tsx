import { Boxes, Shapes, Trash2, Weight } from 'lucide-react';
import { groupOf } from '@core/groups';
import { dispatch, useApp, useLookup } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import { Block, GroupBar, Stat } from './blocks';
import { DetailsBody, DetailsHead } from './DetailsFrame';
import { groupCounts, massText } from './detailsModel';

/** Several parts selected together: how many, how heavy, of which groups — and each one, a click away. */
export function SelectionDetails({ ids }: { ids: string[] }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const lookup = useLookup();
  const parts = project.parts.filter((p) => ids.includes(p.id));
  const mass = parts.reduce((g, p) => g + (lookup(p.moduleId)?.mass_g ?? 0), 0);
  const kinds = new Set(parts.map((p) => p.moduleId)).size;
  return (
    <>
      <DetailsHead icon={<Boxes size={19} />} tint="var(--accent)" name={`${parts.length} parts selected`} sub={<span className="path">Click one below to look at it alone</span>} />
      <DetailsBody of={ids.join(',')}>
        <div className="dt-stats">
          <Stat icon={<Boxes size={12} />} label="Parts" value={parts.length} sub="selected" />
          <Stat icon={<Shapes size={12} />} label="Kinds" value={kinds} sub={kinds === 1 ? 'all identical' : 'different parts'} />
          <Stat icon={<Weight size={12} />} label="Mass" value={massText(mass)} sub="together" />
        </div>
        <Block title="What they are">
          <GroupBar counts={groupCounts(parts, (p) => groupOf(p, lookup(p.moduleId)))} />
        </Block>
        <Block title="The parts" right={parts.length}>
          <div className="dt-list">
            {parts.map((p) => (
              <button key={p.id} title="Select only this part" onClick={() => select([p.id])}>
                <GroupIcon group={groupOf(p, lookup(p.moduleId))} size={13} />
                <span className="grow">{p.name}</span>
                <span className="mono">{p.id}</span>
              </button>
            ))}
          </div>
        </Block>
        <button className="btn danger block" title="Del" onClick={() => void dispatch({ type: 'part.remove', ids })}>
          <Trash2 size={14} /> Delete these {parts.length} parts
        </button>
      </DetailsBody>
    </>
  );
}
