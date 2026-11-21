import { ArrowUpRight, Box, ChevronDown, Download, PencilRuler, Plus, Trash2 } from 'lucide-react';
import { GROUP_INFO, moduleGroup } from '@core/groups';
import { manufacturingProcesses } from '@core/makingProcesses';
import { PROCESS_LABEL } from '@core/types';
import { HowMade } from '@/features/inspector/sections/HowMade';
import { placePartInRobot, showPartsInRobot } from '@/features/robot/fromParts';
import { specLabel } from '@/ui/moduleText';
import { dispatch, request, useApp } from '@/state/store';
import { PartPreview } from './PartPreview';
import { ProcessGraphic } from './ProcessGraphic';
import { partSize, type PartEntry } from './partsModel';

/** A short summary first; manufacturing data, drawings and files open on request. */
export function PartSummary({ entry: { module: m, quantity }, onEdit }: { entry: PartEntry; onEdit(id: string): void }) {
  const desktop = useApp((s) => s.info?.desktop);
  const made = m.manufacturing;
  const processes = manufacturingProcesses(made);
  const save = async (format: 'step' | 'stl') => {
    const r = await request<{ path?: string }>('solid.export', { moduleId: m.id, format });
    if (r?.path) useApp.getState().toast('info', `Saved ${r.path}`);
  };
  const show = () => {
    const ids = useApp.getState().project?.parts.filter((p) => p.moduleId === m.id).map((p) => p.id) ?? [];
    showPartsInRobot(ids);
  };
  return <aside className="parts-summary workspace-dock-scroll" aria-label="Selected design">
    <div className="parts-summary-head"><div className="parts-eyebrow">Selected design <span>{made ? 'Made here' : 'Project part'}</span></div><h2>{m.name}</h2><p className="mono">{m.id}</p></div>
    <div className="parts-summary-preview"><PartPreview module={m} compact /><span className="parts-preview-label">3D · {m.solid ? 'Solid geometry' : 'Simple shapes'}</span></div>
    <div className="parts-summary-body">
      <div className="parts-method" data-process={made?.process}>
        {made ? <ProcessGraphic process={made.process} /> : <Box size={30} />}
        <div><div className="parts-eyebrow">How it is made</div><strong>{processes.map((process) => PROCESS_LABEL[process]).join(' · ') || 'Process not set'}</strong><p>{made?.material ?? 'Material not set'}</p></div>
      </div>
      <dl className="parts-facts"><div><dt>Overall size</dt><dd className="mono">{partSize(m)}</dd></div><div><dt>In the robot</dt><dd>{quantity} {quantity === 1 ? 'instance' : 'instances'}</dd></div><div><dt>Mass, each</dt><dd>{m.mass_g !== undefined ? `${m.mass_g} g` : 'Not specified'}</dd></div><div><dt>Group</dt><dd>{GROUP_INFO[moduleGroup(m)].label}</dd></div></dl>
      <div className="parts-summary-actions">
        <button className="btn primary" onClick={() => onEdit(m.id)}><PencilRuler size={14} /> {m.board ? 'Edit in PCB' : 'Edit design'} <ArrowUpRight size={13} /></button>
        {(!m.board || quantity === 0) && <button className="btn" onClick={() => placePartInRobot(m.id)}><Plus size={14} /> Place in robot</button>}
        {quantity > 0 && <button className="parts-text-button" onClick={show}>Show in robot <ArrowUpRight size={13} /></button>}
      </div>
      <details className="parts-details"><summary>All manufacturing details <ChevronDown size={14} /></summary>
        {m.description && <p className="parts-description">{m.description}</p>}
        {made && <HowMade def={m} onEdit={() => onEdit(m.id)} />}
        {!made && m.solid && <div className="section"><div className="section-title">Geometry files</div><div className="row wrap">{(['step', 'stl'] as const).map((format) => <button key={format} className="btn sm" disabled={!desktop} title={desktop ? `Export ${format.toUpperCase()}` : 'Saving a file needs the desktop window'} onClick={() => void save(format)}><Download size={13} />{format.toUpperCase()}</button>)}</div></div>}
        <div className="section"><div className="section-title">Design data</div><div className="kv"><span className="k">Geometry</span><span className="v">{m.parametric ? 'Parametric template' : m.solid ? 'Solid features' : 'Simple shapes'}</span><span className="k">Mounting points</span><span className="v">{m.ports?.length ?? 0}</span>{Object.entries(m.specs).map(([key, value]) => <div key={key} style={{ display: 'contents' }}><span className="k">{specLabel(key)}</span><span className="v">{String(value)}</span></div>)}</div>
          <button className="btn danger sm" disabled={quantity > 0} title={quantity > 0 ? 'Remove its instances from the robot first' : 'Remove this unused definition; Undo restores it'} onClick={() => void dispatch({ type: 'module.remove', id: m.id })}><Trash2 size={12} /> Remove unused design</button>
        </div>
      </details>
    </div>
  </aside>;
}
