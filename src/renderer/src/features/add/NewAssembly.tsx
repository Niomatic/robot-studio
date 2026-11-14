import { FolderPlus } from 'lucide-react';
import { useState } from 'react';
import { assemblyLabel } from '@/features/inspector/AssemblyInspector';
import { dispatch, useApp } from '@/state/store';

/** Making a sub-assembly: what one is, its name, where it sits, and whether the selected parts go into it. */
export function NewAssembly({ onDone }: { onDone: () => void }) {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const [name, setName] = useState('');
  const [parent, setParent] = useState(() => useApp.getState().selectedAssembly ?? useApp.getState().focusAssembly ?? '');
  const [take, setTake] = useState(true);
  const count = selection.length;

  const create = async () => {
    const made = await dispatch<{ id: string }>({
      type: 'assembly.create',
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(parent ? { parentId: parent } : {}),
      ...(take && count ? { partIds: selection } : {}),
    });
    if (!made) return;
    selectAssembly(made.id);
    onDone();
  };

  return (
    <div className="add-form">
      <p className="add-lead">
        A sub-assembly is a named section of the robot — a leg, the body, a gripper. It keeps its parts together: it can be opened on its own, moved as one piece and copied. Parts of any group can be in it.
      </p>
      <div className="field">
        <label>Name</label>
        <input className="input" autoFocus value={name} placeholder="Leg, gripper, head…" spellCheck={false} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void create()} />
      </div>
      <div className="field">
        <label>Inside</label>
        <select className="input" value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">Robot (top level)</option>
          {project.assemblies.map((a) => (
            <option key={a.id} value={a.id}>
              {assemblyLabel(project, a.id)}
            </option>
          ))}
        </select>
      </div>
      {count > 0 && (
        <label className="add-check">
          <input type="checkbox" checked={take} onChange={(e) => setTake(e.target.checked)} />
          Put the {count === 1 ? 'selected part' : `${count} selected parts`} in it
        </label>
      )}
      <div className="add-form-foot">
        <button className="btn primary" onClick={() => void create()}>
          <FolderPlus size={14} /> Create sub-assembly
        </button>
      </div>
    </div>
  );
}
