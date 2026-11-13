import { Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import type { ModuleDef } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';

interface CustomPartsProps {
  editing: string | null;
  onEdit(module: ModuleDef): void;
}

/** Writes a solid part to a file the user picks, and says where it went. */
async function exportPart(moduleId: string, format: 'step' | 'stl'): Promise<void> {
  const r = await request<{ path?: string }>('solid.export', { moduleId, format });
  if (r?.path) useApp.getState().toast('info', `Saved ${r.path}`);
}

/** The custom parts of this project: edit, place, export for manufacturing, remove — and bring in STEP files. */
export function CustomParts({ editing, onEdit }: CustomPartsProps) {
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const focus = useApp((s) => s.focusAssembly);
  const custom = project.customModules;
  const instances = (id: string) => project.parts.filter((p) => p.moduleId === id).length;

  return (
    <div className="section">
      <div className="section-title">
        Custom parts in this project <span className="right muted">{custom.length}</span>
      </div>
      {custom.map((m) => (
        <div
          key={m.id}
          className={`tree-item ${editing === m.id ? 'selected' : ''}`}
          style={{ margin: '0 -12px' }}
          onClick={() => onEdit(m)}
          title={m.parametric ? 'Click to edit its parameters' : m.solid ? 'A solid part — edit its features over MCP (create_solid_part)' : 'Drawn from simple shapes — edit over MCP (define_module)'}
        >
          <span className="name" style={{ color: 'var(--text)' }}>
            {m.name}
          </span>
          <span className="muted small">×{instances(m.id)}</span>
          <span className="row-actions" onClick={(e) => e.stopPropagation()}>
            {m.parametric && (
              <button className="icon-btn sm" title="Edit parameters" onClick={() => onEdit(m)}>
                <Pencil size={12} />
              </button>
            )}
            {m.solid && desktop && (
              <>
                <button className="icon-btn sm" title="Export STEP — exact geometry, for CNC and other CAD" onClick={() => void exportPart(m.id, 'step')}>
                  <Download size={12} />
                </button>
                <button className="btn ghost sm" style={{ padding: '0 4px', height: 24 }} title="Export STL — mesh for 3D printing" onClick={() => void exportPart(m.id, 'stl')}>
                  STL
                </button>
              </>
            )}
            <button className="icon-btn sm" title="Place another instance" onClick={() => void dispatch({ type: 'part.add', moduleId: m.id, ...(focus ? { assemblyId: focus } : {}) })}>
              <Plus size={13} />
            </button>
            <button className="icon-btn sm" title="Remove from the project (only when unused)" onClick={() => void dispatch({ type: 'module.remove', id: m.id })}>
              <Trash2 size={12} />
            </button>
          </span>
        </div>
      ))}
      {!custom.length && <div className="small muted">Parts you design here are saved with the project and show up in the library under “Custom”.</div>}
      {desktop && (
        <button className="btn block" style={{ marginTop: 10 }} title="Bring in a manufacturer's 3D model (.step / .stp) as a part" onClick={() => void request('solid.importStep', { ...(focus ? { assemblyId: focus } : {}) })}>
          <FileUp size={14} /> Import STEP model…
        </button>
      )}
    </div>
  );
}
