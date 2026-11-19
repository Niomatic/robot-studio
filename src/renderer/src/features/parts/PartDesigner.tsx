import { ArrowLeft, Plus, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TEMPLATES, buildTemplateModule, getTemplate } from '@core/templates';
import type { ModuleDef } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';
import { PartPreview } from './PartPreview';
import { designSourceKey, mergeTemplateDraft, uniqueDesignId } from './partsDraft';
import { TemplateForm, type Design } from './TemplateForm';

const BLANK: Design = { templateId: TEMPLATES[0].id, params: {}, material: 'aluminium', process: '', name: '' };

/** Uses the same server commands as agents, with exact solids measured by the kernel. */
async function defineModule(module: ModuleDef, place: boolean, source: { projectId: string; revision: number }): Promise<{ part?: { id: string }; usedBy?: string[] } | null> {
  const { focusAssembly } = useApp.getState();
  if (module.solid) return request('solid.define', { module, place, source, ...(focusAssembly ? { assemblyId: focusAssembly } : {}) });
  const r = await dispatch({ type: 'module.define', module });
  if (!r || !place) return r;
  const part = await dispatch<{ id: string }>({ type: 'part.add', moduleId: module.id, ...(focusAssembly ? { assemblyId: focusAssembly } : {}) });
  return part ? { ...r, part } : r;
}

/** A focused editor; browsing designs and editing dimensions never compete for the same panel. */
export function PartDesigner({ source, onBack }: { source: ModuleDef | null; onBack(id?: string): void }) {
  const custom = useApp((s) => s.project!.customModules);
  const projectId = useApp((s) => s.project!.id);
  const revision = useApp((s) => s.revision);
  const [design, setDesign] = useState<Design>(() => source?.parametric ? { templateId: source.parametric.template, params: source.parametric.params, material: source.parametric.material ?? 'aluminium', process: source.manufacturing?.process ?? '', name: source.name } : BLANK);
  const [busy, setBusy] = useState(false);
  const template = getTemplate(design.templateId);
  const current = source ? custom.find((m) => m.id === source.id) : undefined;
  const missing = !!source && !current;
  const changed = !!source && !!current && designSourceKey(current) !== designSourceKey(source);
  const built = useMemo(() => {
    try {
      const module = mergeTemplateDraft(current, buildTemplateModule({ template: design.templateId, params: design.params, material: design.material, process: design.process || undefined, name: design.name || undefined, id: source?.id }));
      return { module, error: null as string | null };
    } catch (e) { return { module: null, error: (e as Error).message }; }
  }, [design, source, current]);

  const save = async (asNew: boolean) => {
    if (!built.module || busy || missing || changed) return;
    setBusy(true);
    try {
      let module = built.module;
      if (asNew) {
        const base = buildTemplateModule({ template: design.templateId, name: design.name || undefined }).id;
        const id = uniqueDesignId(base, custom);
        module = { ...module, id };
      }
      const r = await defineModule(module, asNew, { projectId, revision });
      if (!r) return;
      useApp.getState().toast('info', r.part ? `${r.part.id} (${module.name}) added to the robot.` : `Updated ${module.name}${r.usedBy?.length ? ` · ${r.usedBy.length} ${r.usedBy.length === 1 ? 'instance' : 'instances'}` : ''}.`);
      onBack(module.id);
    } finally { setBusy(false); }
  };

  return <div className="parts-designer">
    <aside className="parts-editor-side">
      <header className="parts-editor-head"><button className="parts-text-button" disabled={busy} onClick={() => onBack(source?.id)}><ArrowLeft size={14} /> Parts</button><h1>{source ? 'Edit design' : 'New design'}</h1><p>{source ? 'Every instance uses this design.' : 'Choose a shape. Make it your own.'}</p></header>
      <div className="parts-editor-scroll"><TemplateForm design={design} template={template} editing={source?.id ?? null} error={built.error} onChange={(patch) => setDesign({ ...design, ...patch })} onPickTemplate={(templateId) => setDesign({ ...BLANK, templateId, material: design.material })} />
        {(missing || changed) && <p className="parts-editor-error" role="alert">{missing ? 'This design was removed from the project.' : 'This design changed while you were editing. Return to Parts and reopen it to use the latest version.'}</p>}
      </div>
      <footer className="parts-editor-actions">
        <button className="btn primary grow" disabled={!built.module || busy || missing || changed} onClick={() => void save(!source)}>{source ? <Save size={14} /> : <Plus size={14} />}{busy ? 'Saving…' : source ? 'Update design' : 'Create and place'}</button>
        {source && <button className="btn" disabled={!built.module || busy || missing || changed} title="Save as a separate design and place it in the robot" onClick={() => void save(true)}><Plus size={14} /> As new</button>}
      </footer>
    </aside>
    <div className="parts-editor-preview"><PartPreview module={built.module} /><span className="parts-preview-label">Live 3D preview</span></div>
  </div>;
}
