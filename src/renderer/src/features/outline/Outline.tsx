import { Plus } from 'lucide-react';
import { ControlOutline } from '@/features/controls/ControlOutline';
import { useApp } from '@/state/store';
import { AssemblyTree } from './AssemblyTree';

/**
 * The panel on the left of the Robot place: the robot's own outline — the five groups,
 * and inside them its sub-assemblies and parts; under a line, what it can be told to do and
 * how commands reach it (brief 79) — and the one button that adds to it.
 * `root`: the window of one sub-assembly (brief 175) lists that sub-assembly alone, and what is added goes into it.
 */
export function Outline({ root }: { root?: string }) {
  const setAddDialog = useApp((s) => s.setAddDialog);
  // A sub-assembly that is gone has no outline: its window says so.
  const gone = useApp((s) => !!root && !s.project!.assemblies.some((a) => a.id === root));
  if (gone) return null;
  return (
    <aside className="sidebar float">
      <AssemblyTree root={root} />
      {!root && <ControlOutline />}
      <button className="add-part" onClick={() => setAddDialog('part')} title="Add a part, a sub-assembly, a new design or a control (A)">
        <Plus size={15} /> Add
      </button>
    </aside>
  );
}
