import { ArrowUpRight, Box, ChevronDown, Download, PencilRuler, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GROUP_INFO, moduleGroup } from '@core/groups';
import { PROCESS_LABEL, type ModuleDef } from '@core/types';
import { HowMade } from '@/features/inspector/sections/HowMade';
import { specLabel } from '@/ui/moduleText';
import { dispatch, request, useApp } from '@/state/store';
import { PartPreview } from './PartPreview';
import { ProcessGraphic } from './ProcessGraphic';
import { partSize, type PartEntry } from './partsModel';

/** A short summary first; manufacturing data, drawings and files open on request. */
export function PartSummary({ entry: { module: m, quantity }, onEdit }: { entry: PartEntry; onEdit(module: ModuleDef): void }) {
  const [busy, setBusy] = useState(false);
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const made = m.manufacturing;
  const save = async (format: 'step' | 'stl') => {
    const r = await request<{ path?: string }>('solid.export', { moduleId: m.id, format });
    if (r?.path) useApp.getState().toast('info', `Saved ${r.path}`);
  };
  const place = async () => {
    setBusy(true);
    const assemblyId = useApp.getState().focusAssembly;
    try {
      const r = await dispatch<{ id: string }>({ type: 'part.add', moduleId: m.id, ...(assemblyId ? { assemblyId } : {}) });
      if (r) useApp.getState().toast('info', `${r.id} (${m.name}) added to the robot.`);
    } finally { setBusy(false); }
  };
  const show = () => {
    const ids = project.parts.filter((p) => p.moduleId === m.id).map((p) => p.id);
    useApp.getState().select(ids);
    useApp.getState().setWorkspace('assembly');
  };
  return <aside className="parts-summary" aria-label="Selected design">
    <div className="parts-summary-head"><div className="parts-eyebrow">Selected design <span>{made ? 'Made here' : 'Project part'}</span></div><h2>{m.name}</h2><p className="mono">{m.id}</p></div>
    <div className="parts-summary-preview"><PartPreview module={m} compact /><span className="parts-preview-label">3D · {m.solid ? 'Solid geometry' : 'Simple shapes'}</span></div>
    <div className="parts-summary-body">
      <div className="parts-method" data-process={made?.process}>
        {made ? <ProcessGraphic process={made.process} /> : <Box size={30} />}
        <div><div className="parts-eyebrow">How it is made</div><strong>{made ? PROCESS_LABEL[made.process] : 'Process not set'}</strong><p>{made?.material ?? 'Material not set'}</p></div>
      </div>
      <dl className="parts-facts"><div><dt>Overall size</dt><dd className="mono">{partSize(m)}</dd></div><div><dt>In the robot</dt><dd>{quantity} {quantity === 1 ? 'instance' : 'instances'}</dd></div><div><dt>Mass, each</dt><dd>{m.mass_g !== undefined ? `${m.mass_g} g` : 'Not specified'}</dd></div><div><dt>Group</dt><dd>{GROUP_INFO[moduleGroup(m)].label}</dd></div></dl>
      <div className="parts-summary-actions"><button className="btn primary" disabled={busy} onClick={() => void place()}><Plus size={14} />{busy ? 'Placing…' : 'Place in robot'}</button>{m.parametric && <button className="btn" onClick={() => onEdit(m)}><PencilRuler size={14} /> Edit dimensions</button>}{quantity > 0 && <button className="parts-text-button" onClick={show}>Show in robot <ArrowUpRight size={13} /></button>}</div>
      <details className="parts-details"><summary>All manufacturing details <ChevronDown size={14} /></summary>
        {m.description && <p className="parts-description">{m.description}</p>}
        {made && <HowMade def={m} onEdit={() => onEdit(m)} />}
        {!made && m.solid && <div className="section"><div className="section-title">Geometry files</div><div className="row wrap">{(['step', 'stl'] as const).map((format) => <button key={format} className="btn sm" disabled={!desktop} title={desktop ? `Export ${format.toUpperCase()}` : 'Saving a file needs the desktop window'} onClick={() => void save(format)}><Download size={13} />{format.toUpperCase()}</button>)}</div></div>}
        <div className="section"><div className="section-title">Design data</div><div className="kv"><span className="k">Geometry</span><span className="v">{m.parametric ? 'Parametric template' : m.solid ? 'Solid features' : 'Simple shapes'}</span><span className="k">Mounting points</span><span className="v">{m.ports?.length ?? 0}</span>{Object.entries(m.specs).map(([key, value]) => <div key={key} style={{ display: 'contents' }}><span className="k">{specLabel(key)}</span><span className="v">{String(value)}</span></div>)}</div>
          {!m.parametric && <p className="parts-description">{m.solid ? 'Solid features can be edited by your AI agent.' : 'Your AI agent can edit this definition.'}</p>}
          <button className="btn danger sm" disabled={quantity > 0} title={quantity > 0 ? 'Remove its instances from the robot first' : 'Remove this unused definition; Undo restores it'} onClick={() => void dispatch({ type: 'module.remove', id: m.id })}><Trash2 size={12} /> Remove unused design</button>
        </div>
      </details>
    </div>
  </aside>;
}
