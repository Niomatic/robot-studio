import { Layers } from 'lucide-react';
import { PCB_MASK_COLORS, type PcbCopperLayer, type PcbStackup } from '@core/pcbConfiguration';
import type { BoardConfigurationDraft } from '../boardConfigurationDraft';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import { BoardStackPreview } from './BoardStackPreview';
import { formatPcbLength } from '@core/pcbUnits';
import { BoardLengthInput } from './BoardLengthInput';

interface Props { draft: BoardConfigurationDraft; change(patch: Partial<PcbStackup>): void }
export function StackupSettings({ draft, change }: Props) {
  const { stackup } = draft;
  const layers: PcbCopperLayer[] = ['top', ...Array.from({ length: stackup.copperLayers - 2 }, (_, i) => `inner${i + 1}` as PcbCopperLayer), 'bottom'];
  const dielectric = (stackup.thickness - layers.length * stackup.copperThickness) / (layers.length - 1);
  return <>
    <div className="pcb-setup-summary"><span><b>{layers.length}</b> copper layers</span><span><b>{formatPcbLength(stackup.thickness, draft.units)}</b> total thickness</span><span><b>FR4</b> equal dielectric gaps</span></div>
    <div className="pcb-setup-visual-grid"><BoardStackPreview draft={draft} />
    <section className="pcb-setup-card"><h3><Layers size={16} />Stack construction</h3><div className="pcb-fields">
      <label className="pcb-field"><span>Copper layers</span><select value={stackup.copperLayers} onChange={(e) => change({ copperLayers: Number(e.target.value) as 2 | 4 | 6 })}>{[2, 4, 6].map((n) => <option value={n} key={n}>{n} copper layers</option>)}</select></label>
      <label className="pcb-field"><span>Total thickness · {draft.units}</span><BoardLengthInput units={draft.units} min={.4} max={6} step={.1} value={stackup.thickness} change={(thickness) => change({ thickness })} /></label>
      <label className="pcb-field"><span>Copper per layer · {draft.units}</span><BoardLengthInput units={draft.units} min={.009} max={.2} step={.001} value={stackup.copperThickness} change={(copperThickness) => change({ copperThickness })} /></label>
      <label className="pcb-field"><span>Solder mask color</span><select value={stackup.solderMaskColor} onChange={(e) => change({ solderMaskColor: e.target.value as PcbStackup['solderMaskColor'] })}>{PCB_MASK_COLORS.map((color) => <option value={color} key={color}>{color[0].toUpperCase() + color.slice(1)}</option>)}</select></label>
    </div><p className="pcb-setup-callout">Dielectric gaps are calculated from total thickness and copper. This nominal FR4 stack is not a fabricator-qualified impedance stack. All vias pass through it.</p></section></div>
    <table className="pcb-table pcb-setup-layer-table"><caption>Physical layer order · top to bottom</caption><thead><tr><th>Order</th><th>Material / function</th><th>Thickness</th></tr></thead><tbody>{layers.flatMap((layer, index) => [
      <tr key={layer}><td>L{index + 1}</td><td><i className="pcb-layer-dot" style={{ background: boardLayerColor(layer) }} />{boardLayerName(layer)} · Copper signal</td><td>{formatPcbLength(stackup.copperThickness, draft.units)}</td></tr>,
      ...(index < layers.length - 1 ? [<tr className="pcb-setup-dielectric-row" key={`dielectric-${index}`}><td>↳</td><td>FR4 dielectric {index + 1}</td><td>{Number.isFinite(dielectric) && dielectric > 0 ? formatPcbLength(dielectric, draft.units) : '—'}</td></tr>] : []),
    ])}</tbody></table>
  </>;
}

