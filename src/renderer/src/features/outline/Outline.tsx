import { Plus } from 'lucide-react';
import { ControlOutline } from '@/features/controls/ControlOutline';
import { useApp } from '@/state/store';
import { AssemblyTree } from './AssemblyTree';

/**
 * The panel on the left of the Robot place: the robot's own outline — the five groups,
 * and inside them its sub-assemblies and parts; under a line, what it can be told to do and
 * how commands reach it (brief 79) — and the one button that adds to it.
 */
export function Outline() {
  const setAddDialog = useApp((s) => s.setAddDialog);
  return (
    <aside className="sidebar float">
      <AssemblyTree />
      <ControlOutline />
      <button className="add-part" onClick={() => setAddDialog('part')} title="Add a part, a sub-assembly, a new design or a control (A)">
        <Plus size={15} /> Add
      </button>
    </aside>
  );
}
