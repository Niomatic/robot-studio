import { useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { pcbUnits } from '@core/pcbUnits';
import { stitchingLayers, stitchingVias, type PcbStitching } from '@core/pcbStitching';
import { PCB_TEARDROP_DEFAULTS } from '@core/pcbTeardrops';
import type { Project } from '@core/types';
import { NumberField } from '@/ui/NumberField';
import { boardLayerName } from './layerPresentation';
import { PcbNumberInput } from './PcbNumberInput';
import { newStitching, stitchableNets, type BoardFinishingController, type FinishSelection } from './useBoardFinishing';

interface Props { project: Project; selected: FinishSelection; finishing: BoardFinishingController; done(id: string | null): void }

/** The settings of teardrops or of one via stitching; what KiCad then does is said in a line. */
export function BoardFinishingForm({ project, selected, finishing, done }: Props) {
  return selected.kind === 'teardrops' ? <TeardropForm project={project} finishing={finishing} /> : <StitchingForm key={selected.id ?? 'new'} project={project} id={selected.id} finishing={finishing} done={done} />;
}

function TeardropForm({ project, finishing }: { project: Project; finishing: BoardFinishingController }) {
  const settings = project.pcb.teardrops, units = pcbUnits(project.pcb), busy = !!finishing.busy;
  const set = (patch: Partial<typeof PCB_TEARDROP_DEFAULTS>) => void finishing.teardrops(patch);
  return <>
    <div className="pcb-zone-note"><span>Teardrops</span><span style={{ marginLeft: 'auto' }}>{settings ? 'On' : 'Off'}</span></div>
    <p className="pcb-finish-about">KiCad widens a track where it meets a pad or a via, so a drill that wanders or an etch that undercuts leaves the joint whole. Pads inside a pour of their own net get none.</p>
    {settings ? <fieldset className="pcb-zone-fields" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <label className="pcb-zone-check"><input type="checkbox" checked={settings.vias} disabled={settings.vias && !settings.pads} onChange={(event) => set({ vias: event.target.checked })} />On vias</label>
      <label className="pcb-zone-check"><input type="checkbox" checked={settings.pads} disabled={settings.pads && !settings.vias} onChange={(event) => set({ pads: event.target.checked })} />On pads</label>
      <label className="pcb-zone-check full"><input type="checkbox" checked={settings.curved} onChange={(event) => set({ curved: event.target.checked })} />Curved sides</label>
      <details className="pcb-property-fold full"><summary>Sizes</summary><div className="pcb-zone-fields" style={{ paddingBottom: 12 }}>
        <label className="pcb-zone-field"><span>Length · % of pad</span><NumberField value={Math.round(settings.lengthRatio * 100)} min={10} max={200} step={5} title="Preferred teardrop length as a share of the pad or via size" onCommit={(value) => set({ lengthRatio: value / 100 })} /></label>
        <label className="pcb-zone-field"><span>Longest · {units}</span><PcbNumberInput className="input num" required units={units} value={settings.maxLength} min={0} max={10} step={.1} title={'Longest teardrop in ' + units + '; 0 = no limit'} onCommit={(value) => { if (value !== null) set({ maxLength: value }); }} /></label>
        <label className="pcb-zone-field"><span>Width · % of pad</span><NumberField value={Math.round(settings.widthRatio * 100)} min={10} max={200} step={5} title="Preferred teardrop width as a share of the pad or via size" onCommit={(value) => set({ widthRatio: value / 100 })} /></label>
        <label className="pcb-zone-field"><span>Widest · {units}</span><PcbNumberInput className="input num" required units={units} value={settings.maxWidth} min={0} max={10} step={.1} title={'Widest teardrop in ' + units + '; 0 = no limit'} onCommit={(value) => { if (value !== null) set({ maxWidth: value }); }} /></label>
      </div></details>
    </fieldset> : <div className="pcb-zone-actions"><button className="btn sm primary" disabled={busy} onClick={() => set({})}>Turn on</button></div>}
    {finishing.busy === 'teardrops' && <div className="pcb-zone-note"><RefreshCw size={13} className="spin" />KiCad is making the teardrops.</div>}
  </>;
}

function StitchingForm({ project, id, finishing, done }: { project: Project; id: string | null; finishing: BoardFinishingController; done(id: string | null): void }) {
  const saved = id ? project.pcb.stitching?.find((item) => item.id === id) : undefined, nets = stitchableNets(project);
  const [draft, setDraft] = useState<PcbStitching | null>(() => saved ?? (nets[0] ? newStitching(project, nets[0].id) : null));
  useEffect(() => { if (saved) setDraft(saved); }, [JSON.stringify(saved)]);
  const units = pcbUnits(project.pcb), busy = !!finishing.busy;
  if (!draft) return <p className="pcb-zone-empty">Stitching ties pours of one net on two or more layers. Pour that net on another layer first.</p>;
  const patch = (value: Partial<PcbStitching>) => setDraft({ ...draft, ...value });
  const layers = stitchingLayers(project.pcb, draft.netId), count = saved ? stitchingVias(project.pcb, saved.id).length : 0;
  const changed = !saved || JSON.stringify(saved) !== JSON.stringify(draft);
  const length = (key: 'pitch' | 'margin' | 'diameter' | 'drill', label: string, min: number, max: number, step: number, title: string) => <label className="pcb-zone-field"><span>{label} · {units}</span><PcbNumberInput className="input num" required units={units} value={draft[key]} min={min} max={max} step={step} title={title} onCommit={(value) => { if (value !== null) patch({ [key]: value }); }} /></label>;
  return <>
    <div className="pcb-zone-note"><span>{saved ? saved.id : 'New via stitching'}</span><span style={{ marginLeft: 'auto' }}>{saved ? `${count} vias` : ''}</span></div>
    <fieldset className="pcb-zone-fields" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <label className="pcb-zone-field full"><span>Net</span><select aria-label="Stitching net" value={draft.netId} disabled={!!saved} onChange={(event) => setDraft(newStitching(project, event.target.value))}>{nets.map((net) => <option key={net.id} value={net.id}>{net.name}</option>)}</select></label>
      <div className="pcb-zone-field full"><span>Pattern</span><div className="seg pcb-finish-seg">{(['staggered', 'grid'] as const).map((pattern) => <button type="button" key={pattern} className={draft.pattern === pattern ? 'on' : ''} aria-pressed={draft.pattern === pattern} onClick={() => patch({ pattern })}>{pattern === 'staggered' ? 'Staggered' : 'Grid'}</button>)}</div></div>
      {length('pitch', 'Pitch', 1, 50, .5, 'Distance between neighbouring vias')}
      {length('margin', 'Margin', 0, 5, .1, 'Copper kept all round each via inside the pours')}
      {length('diameter', 'Via', .3, 5, .05, 'Via copper diameter')}
      {length('drill', 'Hole', .15, 4, .05, 'Via hole diameter')}
    </fieldset>
    <p className="pcb-finish-about">Ties {project.nets.find((net) => net.id === draft.netId)?.name} copper on {layers.map(boardLayerName).join(' and ')}. KiCad fills the pours, the vias go where they have copper on every layer, and KiCad's DRC removes any it rejects.</p>
    {finishing.busy === 'stitching' ? <div className="pcb-zone-note"><RefreshCw size={13} className="spin" />KiCad is placing and checking the vias.</div> : finishing.note && <div className="pcb-zone-note" role="status">{finishing.note}</div>}
    <div className="pcb-zone-actions">
      <button className="btn sm primary" disabled={busy} title="Place the vias on KiCad's fill, check them with its DRC and refill (one Undo step)" onClick={() => { void finishing.stitch(draft).then(() => done(draft.id)); }}><RefreshCw size={12} />{saved ? (changed ? 'Stitch with these settings' : 'Stitch again') : 'Stitch'}</button>
      {saved && <button className="icon-btn" aria-label="Remove via stitching" title="Remove this stitching and its vias" disabled={busy} onClick={() => { void finishing.removeStitching(saved.id).then(() => done(null)); }}><Trash2 size={14} /></button>}
    </div>
  </>;
}
