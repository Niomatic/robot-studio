import { Plus } from 'lucide-react';
import { useApp } from '@/state/store';
import { AssemblyTree } from './AssemblyTree';
import { Groups } from './Groups';
import { Library } from './Library';

/**
 * The panel on the left of the Robot place: the robot's own outline — sub-assemblies and
 * parts. The parts catalogue takes its place only while a part is being added.
 */
export function Outline() {
  const adding = useApp((s) => s.addingPart);
  const setAdding = useApp((s) => s.setAddingPart);
  return (
    <aside className="sidebar float">
      {adding ? (
        <Library />
      ) : (
        <>
          <AssemblyTree />
          <Groups />
          <button className="add-part" onClick={() => setAdding(true)} title="Motors, bearings, boards, fasteners and your own parts">
            <Plus size={15} /> Add part
          </button>
        </>
      )}
    </aside>
  );
}
