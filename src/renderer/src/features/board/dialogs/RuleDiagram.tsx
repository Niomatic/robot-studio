import { useId } from 'react';
import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import { DiagramLeader } from './DiagramLeader';

interface Props { kind: 'width' | 'clearance'; width?: number; clearance?: number; units?: PcbUnits }

/** Dimension values and proportions update with the form; this is an explanatory section. */
export function RuleDiagram({ kind, width = NaN, clearance = NaN, units = 'mm' }: Props) {
  const id = useId();
  const valid = kind === 'width' ? Number.isFinite(width) && width > 0 : Number.isFinite(clearance) && clearance > 0;
  const stroke = Math.max(6, Math.min(48, width * 50)), gap = Math.max(10, Math.min(62, clearance * 90));
  return <svg className="pcb-setup-rule-art" viewBox="0 0 420 165" role="img" aria-labelledby={id} data-rule-diagram={kind}>
    <title id={id}>{kind === 'width' ? `Track width ${formatPcbLength(width, units)}` : `Copper edge to edge clearance ${formatPcbLength(clearance, units)}`}</title>
    {!valid ? <text x={210} y={83} textAnchor="middle">Enter valid dimensions to preview</text> : kind === 'width' ? <>
      <path d="M25 111H315" className="pcb-setup-rule-copper" strokeWidth={stroke} />
      <DiagramLeader from={[191, 111 - stroke / 2]} elbow={[242, 47]} end={[267, 47]} label="Signal copper" value={formatPcbLength(width, units)} />
    </> : <>
      <path d={`M25,${108 - gap / 2 - 8}H315M25,${108 + gap / 2 + 8}H315`} className="pcb-setup-rule-other" strokeWidth={16} />
      <path d={`M181,${108 - gap / 2}v${gap}`} className="pcb-setup-dimension-line" />
      <DiagramLeader from={[181, 108]} elbow={[241, 47]} end={[267, 47]} label="Edge to edge" value={formatPcbLength(clearance, units)} />
    </>}
  </svg>;
}
