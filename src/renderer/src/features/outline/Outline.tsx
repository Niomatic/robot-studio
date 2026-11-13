import { Plus } from 'lucide-react';
import { useApp } from '@/state/store';
import { AssemblyTree } from './AssemblyTree';
import { Library } from './Library';

/**
 * The left panel: the robot's own outline — sub-assemblies and parts. The parts
 * catalogue takes its place only while a part is being added.
 */
export function Outline() {
  const adding = useApp((s) => s.addingPart);
  const setAdding = useApp((s) => s.setAddingPart);
  if (adding) return <Library />;
  return (
    <>
      <AssemblyTree />
      <button className="add-part" onClick={() => setAdding(true)} title="Motors, bearings, boards, fasteners and your own parts">
        <Plus size={15} /> Add part
      </button>
    </>
  );
}
