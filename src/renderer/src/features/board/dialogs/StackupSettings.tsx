import { PCB_MASK_COLORS, type PcbStackup } from '@core/pcbConfiguration';
import type { BoardConfigurationDraft } from '../boardConfigurationDraft';
import { boardLayerColor, boardLayerName } from '../layerPresentation';

interface Props { draft: BoardConfigurationDraft; change(patch: Partial<PcbStackup>): void }
export function StackupSettings({ draft, change }: Props) {
  const { stackup } = draft;
  const layers = ['top', ...Array.from({ length: stackup.copperLayers - 2 }, (_, i) => 'inner' + (i + 1)), 'bottom'] as import('@core/pcbConfiguration').PcbCopperLayer[];
  return <>
    <div className="pcb-fields">
      <label className="pcb-field"><span>Copper layers</span><select value={stackup.copperLayers} onChange={(e) => change({ copperLayers: Number(e.target.value) as 2 | 4 | 6 })}>{[2, 4, 6].map((n) => <option value={n} key={n}>{n} copper layers</option>)}</select></label>
      <label className="pcb-field"><span>Total thickness · mm</span><input type="number" min={.4} max={6} step={.1} value={Number.isFinite(stackup.thickness) ? stackup.thickness : ''} onChange={(e) => change({ thickness: e.target.valueAsNumber })} /></label>
      <label className="pcb-field"><span>Copper per layer · µm</span><input type="number" min={9} max={200} step={1} value={Number.isFinite(stackup.copperThickness) ? Math.round(stackup.copperThickness * 100000) / 100 : ''} onChange={(e) => change({ copperThickness: e.target.valueAsNumber / 1000 })} /></label>
      <label className="pcb-field"><span>Solder mask color</span><select value={stackup.solderMaskColor} onChange={(e) => change({ solderMaskColor: e.target.value as PcbStackup['solderMaskColor'] })}>{PCB_MASK_COLORS.map((color) => <option value={color} key={color}>{color[0].toUpperCase() + color.slice(1)}</option>)}</select></label>
    </div>
    <div className="pcb-stack-grid">
      <svg viewBox="0 0 200 205" role="img" aria-label="Nominal layer stack" className="pcb-stack-art"><text x={100} y={25} textAnchor="middle">CROSS-SECTION</text><rect x={32} y={53} width={135} height={107} className="pcb-stack-dielectric" />{layers.map((layer, i) => <g key={layer}><path d={'M32,' + (53 + i * 107 / (layers.length - 1)) + 'H167'} stroke={boardLayerColor(layer)} strokeWidth={5} /><text x={23} y={57 + i * 107 / (layers.length - 1)} textAnchor="end">{'L' + (i + 1)}</text></g>)}<text x={100} y={190} textAnchor="middle">{Number.isFinite(stackup.thickness) ? stackup.thickness.toFixed(2) : '—'} mm</text></svg>
      <div><table className="pcb-table"><thead><tr><th>Layer</th><th>Function</th></tr></thead><tbody>{layers.map((layer, i) => <tr key={layer}><td><i className="pcb-layer-dot" style={{ background: boardLayerColor(layer) }} />{'L' + (i + 1)} · {boardLayerName(layer)}</td><td>Copper signal</td></tr>)}</tbody></table><p className="pcb-note">Generic FR4 with equal dielectric gaps. This is not a fabricator-qualified impedance stack. All vias pass through the complete stack.</p></div>
    </div>
  </>;
}

