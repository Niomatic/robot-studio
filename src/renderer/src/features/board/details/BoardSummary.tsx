import { CircleAlert, Layers, SlidersHorizontal, Spline, Cpu } from 'lucide-react';
import { projectForBoard } from '@core/boards';
import { padPosition, type RatsLine } from '@core/pcb';
import { resolvedFootprint } from '@core/pcbFootprint';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { formatPcbLength, pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, Project } from '@core/types';
import { Block, Fact, Stat } from '@/features/details/blocks';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import { stackLayers, trackLength, type PcbDetailsTab } from './boardDetailsModel';
import { StackArt, ViaArt } from './copperArt';
import { BoardArt } from './pcbArt';

/** The board itself when nothing is selected (brief 153): its outline, its layers, and the rules every net starts from. */
export function BoardSummary({ project, boardId, lookup, tab, rats, go, setup }: { project: Project; boardId: string; lookup: ModuleLookup; tab: PcbDetailsTab; rats: RatsLine[]; go(tab: PcbDetailsTab): void; setup(): void }) {
  const local = projectForBoard(project, boardId), { pcb } = local, config = pcbConfiguration(pcb), units = pcbUnits(pcb);
  const stackup = config.stackup;
  const edit = <button className="dt-link" onClick={setup}><SlidersHorizontal size={12} />Board setup…</button>;
  if (tab === 'stackup') return <>
    <StackArt stackup={stackup} layers={config.copperLayers} units={units} />
    <Block title="Stack">
      <Fact k="Copper layers">{config.copperLayers.length}</Fact>
      <Fact k="Thickness">{formatPcbLength(stackup.thickness, units)}</Fact>
      <Fact k="Copper per layer">{formatPcbLength(stackup.copperThickness, units)}</Fact>
      <Fact k="Solder mask">{stackup.solderMaskColor}</Fact>
    </Block>
    <div className="pcbd-links">{edit}</div>
  </>;
  if (tab === 'rules') return <>
    <figure className="pcbd-figure"><ViaArt via={{ diameter: config.rules.viaDiameter, drill: config.rules.viaDrill }} layers={stackLayers(local)} thickness={stackup.thickness} units={units} /><figcaption>The via every new route places</figcaption></figure>
    <Block title="Board rules">
      <Fact k="Signal track">{formatPcbLength(config.rules.signalWidth, units)}</Fact>
      <Fact k="Power track">{formatPcbLength(config.rules.powerWidth, units)}</Fact>
      <Fact k="Clearance">{formatPcbLength(config.rules.clearance, units)}</Fact>
      <Fact k="Board edge">{formatPcbLength(config.rules.edgeClearance, units)}</Fact>
    </Block>
    {config.netClasses?.classes.length ? <Block title="Net classes" right={config.netClasses.classes.length}>
      {config.netClasses.classes.map((netClass) => <Fact key={netClass.id} k={`${netClass.name} · ${config.netClasses!.assignments.filter((item) => item.classId === netClass.id).length} nets`}>{formatPcbLength(netClass.minWidth, units)} – {formatPcbLength(netClass.maxWidth, units)}, gap {formatPcbLength(netClass.clearance, units)}</Fact>)}
    </Block> : null}
    <div className="pcbd-links">{edit}</div>
  </>;
  const parts = Object.entries(pcb.placements).flatMap(([id, at]) => { const part = local.parts.find((item) => item.id === id), def = part && lookup(part.moduleId); return def ? [{ id, outline: resolvedFootprint(def).courtyard.map((point) => padPosition(at, point)) }] : []; });
  const copper = pcb.traces.reduce((sum, trace) => sum + trackLength(trace), 0);
  return <>
    <figure className="pcbd-figure"><BoardArt width={pcb.width} height={pcb.height} parts={parts} traces={pcb.traces} holes={config.holes} units={units} /></figure>
    <div className="dt-stats">
      <Stat icon={<Cpu size={12} />} label="Placed" value={parts.length} sub="components" />
      <Stat icon={<Spline size={12} />} label="Copper" value={formatPcbLength(Math.round(copper), units)} sub={`${pcb.traces.length} tracks · ${pcb.vias.length} vias`} />
      <Stat icon={<CircleAlert size={12} />} label="Open" value={rats.length} sub={rats.length ? 'to route' : 'all joined'} />
    </div>
    <button className="dt-go" onClick={() => go('stackup')}>
      <span className="ico pcbd-stack-ico">{config.copperLayers.map((layer) => <i key={layer} style={{ background: boardLayerColor(layer) }} />)}</span>
      <span className="grow"><b>{config.copperLayers.length} copper layers · {formatPcbLength(config.stackup.thickness, units)}</b><i>{config.copperLayers.map(boardLayerName).join(' · ')}</i></span>
      <Layers size={14} />
    </button>
    <Block title="Board">
      <Fact k="Pours and keepouts">{(pcb.zones?.length ?? 0)} pours · {(pcb.keepouts?.length ?? 0)} keepouts</Fact>
      <Fact k="Mounting holes">{config.holes.length}</Fact>
      <Fact k="Teardrops">{pcb.teardrops ? 'on' : 'off'}</Fact>
      <Fact k="Via stitching">{pcb.stitching?.length ? pcb.stitching.map((item) => item.name).join(', ') : 'none'}</Fact>
    </Block>
    <div className="pcbd-links">{edit}</div>
  </>;
}
