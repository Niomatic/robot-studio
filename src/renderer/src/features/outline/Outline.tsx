import { Plus } from 'lucide-react';
import { useApp } from '@/state/store';
import { AssemblyTree } from './AssemblyTree';

/**
 * The panel on the left of the Robot place: the robot's own outline — the five groups,
 * and inside them its sub-assemblies and parts — and the one button that adds to it.
 */
export function Outline() {
  const setAddDialog = useApp((s) => s.setAddDialog);
  return (
    <aside className="sidebar float">
      <AssemblyTree />
      <button className="add-part" onClick={() => setAddDialog('part')} title="Add a part, a sub-assembly or a new design (A)">
        <Plus size={15} /> Add
      </button>
    </aside>
  );
}
