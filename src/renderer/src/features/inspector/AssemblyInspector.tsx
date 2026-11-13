import { Copy, LogIn, LogOut, Trash2, Ungroup } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { assemblyPath, childAssemblies, partsIn, subtreeIds } from '@core/assembly';
import { buildBom, totalMass } from '@core/checks';
import type { Assembly } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { TextField } from '@/ui/TextField';

/** "Robot › Leg 1 › Foot" for pickers and breadcrumbs. */
export const assemblyLabel = (project: Parameters<typeof assemblyPath>[0], id: string): string =>
  assemblyPath(project, id)
    .map((a) => a.name)
    .join(' › ');

/** Inspector for a sub-assembly selected as a whole. */
export function AssemblyInspector({ assembly }: { assembly: Assembly }) {
  const project = useApp((s) => s.project)!;
  const focus = useApp((s) => s.focusAssembly);
  const setFocus = useApp((s) => s.setFocusAssembly);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const lookup = useLookup();
  const [description, setDescription] = useState(assembly.description ?? '');
  useEffect(() => setDescription(assembly.description ?? ''), [assembly.description, assembly.id]);

  const bom = useMemo(() => buildBom(project, lookup, assembly.id), [project, lookup, assembly.id]);
  const count = (sourcing: 'buy' | 'make') => bom.filter((l) => l.sourcing === sourcing).reduce((n, l) => n + l.quantity, 0);
  const inside = subtreeIds(project, assembly.id);
  const opened = focus === assembly.id;

  const duplicate = async () => {
    const r = await dispatch<{ id: string }>({ type: 'assembly.duplicate', id: assembly.id });
    if (r) selectAssembly(r.id);
  };

  return (
    <>
      <div className="section">
        <div className="row" style={{ marginBottom: 8 }}>
          <span className="badge accent">{assembly.id}</span>
          <span className="muted small">Sub-assembly</span>
          <span className="grow" />
          <button className="icon-btn sm" title="Duplicate with everything inside" onClick={() => void duplicate()}>
            <Copy size={13} />
          </button>
        </div>
        <TextField value={assembly.name} onCommit={(name) => void dispatch({ type: 'assembly.update', id: assembly.id, name })} />
        <textarea
          className="input"
          style={{ marginTop: 8 }}
          rows={2}
          value={description}
          placeholder="What this sub-assembly does"
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onBlur={() => description !== (assembly.description ?? '') && void dispatch({ type: 'assembly.update', id: assembly.id, description })}
        />
        <button className="btn block" style={{ marginTop: 10 }} onClick={() => setFocus(opened ? null : assembly.id)}>
          {opened ? <LogOut size={14} /> : <LogIn size={14} />}
          {opened ? 'Back to the whole robot' : 'Open this sub-assembly'}
        </button>
      </div>

      <div className="section">
        <div className="section-title">Contents</div>
        <div className="kv">
          <span className="k">parts (with nested)</span>
          <span className="v">{partsIn(project, assembly.id).length}</span>
          <span className="k">nested sub-assemblies</span>
          <span className="v">{inside.length - 1}</span>
          <span className="k">standard parts to buy</span>
          <span className="v">{count('buy')}</span>
          <span className="k">custom parts to make</span>
          <span className="v">{count('make')}</span>
          <span className="k">mass (g)</span>
          <span className="v">{totalMass(bom)}</span>
        </div>
        <p className="desc" style={{ margin: '10px 0 0' }}>
          Drag the gizmo in the 3D view to move everything in it together.
        </p>
      </div>

      <div className="section">
        <div className="section-title">Belongs to</div>
        <select className="input" value={assembly.parentId ?? ''} onChange={(e) => void dispatch({ type: 'assembly.update', id: assembly.id, parentId: e.target.value || null })}>
          <option value="">Robot (top level)</option>
          {project.assemblies
            .filter((a) => !inside.includes(a.id))
            .map((a) => (
              <option key={a.id} value={a.id}>
                {assemblyLabel(project, a.id)}
              </option>
            ))}
        </select>
      </div>

      <div className="section">
        <div className="section-title">Remove</div>
        <div className="row">
          <button className="btn grow" title="Keep the parts; they move up one level" onClick={() => void dispatch({ type: 'assembly.remove', id: assembly.id })}>
            <Ungroup size={14} /> Dissolve
          </button>
          <button
            className="btn danger"
            title="Delete this sub-assembly and every part in it"
            disabled={childAssemblies(project, assembly.id).length + partsIn(project, assembly.id).length === 0}
            onClick={() => void dispatch({ type: 'assembly.remove', id: assembly.id, deleteParts: true })}
          >
            <Trash2 size={14} /> Delete with parts
          </button>
        </div>
      </div>
    </>
  );
}
