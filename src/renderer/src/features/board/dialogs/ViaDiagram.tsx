import { useId } from 'react';
import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import { DiagramLeader } from './DiagramLeader';

interface Props { drill: number; diameter: number; thickness: number; copperLayers: number; units: PcbUnits }

/** Actual land/hole ratio and stack depth; the visible barrel coating is schematic. */
export function ViaDiagram({ drill, diameter, thickness, copperLayers, units }: Props) {
  const id = useId();
  const valid = [drill, diameter, thickness].every((value) => Number.isFinite(value) && value > 0) && drill < diameter;
  if (!valid) return <svg className="pcb-setup-via-art" viewBox="0 0 690 340" role="img" aria-label="Through-via preview unavailable"><text x={345} y={170} textAnchor="middle">Enter valid via and stack dimensions to preview</text></svg>;
  const x = 280, y = 133, radius = 61, hole = radius * drill / diameter, ellipse = .43;
  const depth = 55 + Math.min(90, thickness * 28), bottom = y + depth;
  const coating = Math.min(3, (radius - hole) / 2), barrel = hole + coating;
  return <svg className="pcb-setup-via-art" viewBox="0 0 690 340" role="img" aria-labelledby={id} data-via-drill-mm={drill} data-via-diameter-mm={diameter} data-via-depth-mm={thickness}>
    <title id={id}>Through-via: {formatPcbLength(diameter, units)} copper land, {formatPcbLength(drill, units)} finished drill, {formatPcbLength(thickness, units)} board thickness</title>
    <defs><linearGradient id={`${id}-barrel`}><stop stopColor="#8a6138" /><stop offset=".45" stopColor="#d7a264" /><stop offset="1" stopColor="#a47542" /></linearGradient></defs>
    <path className="pcb-setup-via-core" d={`M122,119l162,-52 147,76-162,52Z M122,119v${depth}l147,76 162,-52v-${depth}l-162,52Z`} />
    {Array.from({ length: copperLayers }, (_, index) => { const z = index * depth / Math.max(1, copperLayers - 1); return <path key={index} d={`M122,${119 + z}l147,76 162,-52`} className="pcb-setup-via-layer" />; })}
    <path d={`M${x - barrel},${y}v${depth}a${barrel},${barrel * ellipse} 0 0 0 ${barrel * 2},0V${y}`} fill={`url(#${id}-barrel)`} />
    <ellipse cx={x} cy={bottom} rx={radius} ry={radius * ellipse} className="pcb-setup-rule-via" />
    <ellipse cx={x} cy={bottom} rx={hole} ry={hole * ellipse} className="pcb-setup-rule-drill" />
    <path d={`M${x - hole},${y}v${depth}a${hole},${hole * ellipse} 0 0 0 ${hole * 2},0V${y}`} className="pcb-setup-rule-drill" />
    <ellipse cx={x} cy={y} rx={radius} ry={radius * ellipse} className="pcb-setup-rule-via" />
    <ellipse cx={x} cy={y} rx={hole} ry={hole * ellipse} className="pcb-setup-rule-drill" />
    <path d={`M${x - hole},${y}v${depth}m${hole * 2},0V${y}`} className="pcb-setup-via-plating" />
    <DiagramLeader from={[x + radius * .83, y - radius * ellipse * .55]} elbow={[395, 53]} end={[452, 53]} label="Copper land" value={`Ø ${formatPcbLength(diameter, units)}`} />
    <DiagramLeader from={[x + hole * .35, y - hole * ellipse * .15]} elbow={[415, 117]} end={[452, 117]} label="Finished drill" value={`Ø ${formatPcbLength(drill, units)}`} />
    <DiagramLeader from={[x + (radius + hole) / 2 * .94, y + (radius + hole) / 2 * ellipse * .342]} elbow={[402, 181]} end={[452, 181]} label="Annular copper" value={formatPcbLength((diameter - drill) / 2, units)} />
    <DiagramLeader from={[x + barrel, y + depth * .7]} elbow={[411, 256]} end={[452, 256]} label="Plated barrel" value={`All ${copperLayers} copper layers`} />
    <DiagramLeader from={[145, 130 + depth * .6]} elbow={[171, 291]} end={[150, 291]} side="left" label="Board thickness" value={formatPcbLength(thickness, units)} />
  </svg>;
}
