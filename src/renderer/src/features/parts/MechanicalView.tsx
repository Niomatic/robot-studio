import { Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TEMPLATES, buildTemplateModule, getTemplate } from '@core/templates';
import type { ModuleDef } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';
import { CustomParts } from '@/features/parts/CustomParts';
import { PartPreview } from '@/features/parts/PartPreview';
import { TemplateForm, type Design } from '@/features/parts/TemplateForm';

const BLANK: Design = { templateId: TEMPLATES[0].id, params: {}, material: 'aluminium', process: '', name: '' };

/**
 * Defines (or replaces) a custom module. Parts with solid features go through the CAD
 * kernel, which also measures them; the others are stored as they are.
 */
function defineModule(module: ModuleDef, place: boolean): Promise<{ part?: { id: string }; usedBy?: string[] } | null> {
  const { focusAssembly } = useApp.getState();
  if (module.solid) return request('solid.define', { module, place, ...(focusAssembly ? { assemblyId: focusAssembly } : {}) });
  return dispatch({ type: 'module.define', module }).then(async (r) => {
    if (!r || !place) return r;
    const part = await dispatch<{ id: string }>({ type: 'part.add', moduleId: module.id, ...(focusAssembly ? { assemblyId: focusAssembly } : {}) });
    return part ? { ...r, part } : r;
  });
}

/** Mechanical workspace: design custom parts from parametric templates, and manage the project's custom parts. */
export function Mechanical() {
  const custom = useApp((s) => s.project!.customModules);
  const [design, setDesign] = useState<Design>(BLANK);
  /** Id of the custom module being edited; null when designing a new part. */
  const [editing, setEditing] = useState<string | null>(null);
  const template = getTemplate(design.templateId);

  useEffect(() => {
    if (editing && !custom.some((m) => m.id === editing)) setEditing(null);
  }, [custom, editing]);

  const pickTemplate = (templateId: string) => {
    setDesign({ ...BLANK, templateId, material: design.material });
    setEditing(null);
  };

  const edit = (m: ModuleDef) => {
    if (!m.parametric) return;
    setDesign({ templateId: m.parametric.template, params: m.parametric.params, material: m.parametric.material ?? 'aluminium', process: m.manufacturing?.process ?? '', name: m.name });
    setEditing(m.id);
  };

  const built = useMemo(() => {
    try {
      const module = buildTemplateModule({ template: design.templateId, params: design.params, material: design.material, process: design.process || undefined, name: design.name || undefined, id: editing ?? undefined });
      return { module, error: null as string | null };
    } catch (e) {
      return { module: null, error: (e as Error).message };
    }
  }, [design, editing]);
  const module = built.module;

  const uniqueId = (base: string) => {
    let id = base;
    for (let n = 2; custom.some((m) => m.id === id); n++) id = `${base}-${n}`.slice(0, 80);
    return id;
  };

  const create = async () => {
    if (!module) return;
    const fresh = { ...module, id: uniqueId(module.id) };
    const r = await defineModule(fresh, true);
    if (!r) return;
    if (r.part) {
      useApp.getState().toast('info', `${r.part.id} (${fresh.name}) was added to the assembly.`);
      useApp.getState().select([r.part.id]);
    }
    setEditing(fresh.id);
    setDesign({ ...design, name: fresh.name });
  };

  const update = async () => {
    if (!module || !editing) return;
    const r = await defineModule(module, false);
    if (r) useApp.getState().toast('info', r.usedBy?.length ? `Updated — ${r.usedBy.join(', ')} now use the new geometry.` : 'Custom part updated.');
  };

  return (
    <div className="mech-layout">
      <div className="mech-side">
        <div className="mech-scroll">
          <TemplateForm design={design} template={template} editing={editing} error={built.error} onChange={(patch) => setDesign({ ...design, ...patch })} onPickTemplate={pickTemplate} />
          <CustomParts editing={editing} onEdit={edit} />
        </div>
        <div className="mech-actions">
          {editing ? (
            <>
              <button className="btn primary grow" disabled={!module} onClick={() => void update()}>
                <Save size={14} /> Update part
              </button>
              <button className="btn" disabled={!module} title="Save these parameters as a separate new part" onClick={() => void create()}>
                <Plus size={14} /> As new
              </button>
              <button className="btn ghost" title="Stop editing and start a new part" onClick={() => pickTemplate(design.templateId)}>
                Done
              </button>
            </>
          ) : (
            <button className="btn primary grow" disabled={!module} onClick={() => void create()}>
              <Plus size={14} /> Create and place in assembly
            </button>
          )}
        </div>
      </div>
      <PartPreview module={module} />
    </div>
  );
}
