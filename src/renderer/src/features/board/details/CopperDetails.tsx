import { CircleAlert, Highlighter, Layers, Move, Ruler, Scan, Spline, Trash2 } from 'lucide-react';
import type { CSSProperties } from 'react';
import { projectForBoard } from '@core/boards';
import type { PcbPad, RatsLine } from '@core/pcb';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { pcbNetRules } from '@core/pcbNetRules';
import { formatPcbLength, formatPcbValue, pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, PcbTrace, PcbVia, Project } from '@core/types';
import { netColor } from '@/ui/netColor';
import { Block, Fact, Stat } from '@/features/details/blocks';
import { BoardCopperFields } from '../BoardCopperFields';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import { annularRing, netCopper, stackLayers, trackLength, widthScale, type PcbDetailsTab } from './boardDetailsModel';
import { TrackArt, ViaArt, WidthGauge } from './copperArt';

interface Props {
  project: Project; boardId: string; lookup: ModuleLookup; item: PcbTrace | PcbVia; tab: PcbDetailsTab; pads: PcbPad[]; rats: RatsLine[];
  go(tab: PcbDetailsTab): void; focus?(): void; remove(): void; highlightNet(netId: string): void; highlighted: boolean;
}

/** A track or a via (brief 153): where it lies and what it joins, its size against its net's rules, and its whole net. */
export function CopperDetails({ project, boardId, lookup, item, tab, pads, rats, go, focus, remove, highlightNet, highlighted }: Props) {
  const local = projectForBoard(project, boardId), units = pcbUnits(local.pcb), config = pcbConfiguration(local.pcb);
  const trace = 'points' in item ? item : null, via = trace ? null : item as PcbVia;
  const net = local.nets.find((candidate) => candidate.id === item.netId), name = net?.name ?? item.netId;
  const rules = pcbNetRules(local, lookup, item.netId), copper = netCopper(local, pads, rats, item.netId);
  const netClass = rules.classId ? config.netClasses?.classes.find((candidate) => candidate.id === rules.classId)?.name ?? rules.classId : null;
  const scale = trace ? widthScale(trace.width, rules) : null;
  const gauge = trace && scale && <WidthGauge scale={scale} width={trace.width} min={rules.minWidth} max={rules.maxWidth} preferred={rules.trackWidth} units={units} classed={!!rules.classId} />;
  const via3d = via && <ViaArt via={via} layers={stackLayers(local)} thickness={config.stackup.thickness} units={units} />;

  if (tab === 'size') return <>
    {trace ? <Block title="Width" right={netClass ? `${netClass} class` : 'board rule'}>{gauge}</Block> : <figure className="pcbd-figure">{via3d}</figure>}
    <BoardCopperFields key={JSON.stringify(item)} project={project} boardId={boardId} lookup={lookup} item={item} />
    <Block title="This net's rules">
      {trace ? <><Fact k="Width">{formatPcbLength(rules.minWidth, units)}{rules.classId ? ` – ${formatPcbLength(rules.maxWidth, units)}` : ' or more'}</Fact><Fact k="Preferred">{formatPcbLength(rules.trackWidth, units)}</Fact></>
        : <><Fact k="Via drill">at least {formatPcbLength(rules.viaDrill, units)}</Fact><Fact k="Via land">at least Ø {formatPcbLength(rules.viaDiameter, units)}</Fact></>}
      <Fact k="Clearance">{formatPcbLength(rules.clearance, units)} to other copper</Fact>
    </Block>
  </>;

  if (tab === 'net') return <>
    <div className="pcbd-netcard" style={{ '--pcbd-net': netColor(name) } as CSSProperties}><i /><b>{name}</b><span>{netClass ? `${netClass} class` : 'no net class'}</span></div>
    <div className="dt-stats">
      <Stat icon={<Spline size={12} />} label="Copper" value={formatPcbLength(copper.length, units)} sub={`${copper.traces} tracks · ${copper.vias} vias`} />
      <Stat icon={<Layers size={12} />} label="Layers" value={copper.layers.length} sub={copper.layers.map(boardLayerName).join(', ') || 'none'} />
      <Stat icon={<CircleAlert size={12} />} label="Open" value={copper.open} sub={copper.open ? 'to route' : 'all joined'} />
    </div>
    <Block title="Pads it joins" right={copper.pads.length}>
      <div className="pcbd-pads" role="list">{copper.pads.map((pad) => <div key={pad.key} className="pcbd-pad" role="listitem"><span className="no">{pad.partId}</span><span className="pin">{pad.pinId}</span><span className="pcbd-free">pad {pad.number}</span></div>)}</div>
    </Block>
    <div className="pcbd-links">
      <button className={'dt-link' + (highlighted ? ' on' : '')} aria-pressed={highlighted} onClick={() => highlightNet(item.netId)}><Highlighter size={12} />{highlighted ? 'Highlighted on the board' : 'Highlight on the board'}</button>
    </div>
  </>;

  const ends = trace && [trace.points[0], trace.points[trace.points.length - 1]].map((point) => copper.pads.find((pad) => Math.hypot(pad.x - point[0], pad.y - point[1]) < 1e-3) ? 'pad' : local.pcb.vias.some((candidate) => candidate.netId === item.netId && Math.hypot(candidate.at[0] - point[0], candidate.at[1] - point[1]) < 1e-3) ? 'via' : 'track');
  return <>
    <figure className="pcbd-figure">
      {trace ? <TrackArt trace={trace} net={local.pcb.traces.filter((candidate) => candidate.netId === item.netId)} pads={copper.pads} vias={local.pcb.vias.filter((candidate) => candidate.netId === item.netId)} /> : via3d}
      <figcaption>{trace ? `${boardLayerName(trace.layer)} · from a ${ends![0]} to a ${ends![1]}` : `${via!.stitch ? 'Stitching via of ' + via!.stitch : 'Through via'} · at ${via!.at.map((value) => formatPcbValue(value, units)).join(', ')} ${units}`}</figcaption>
    </figure>
    <div className="dt-stats">
      {trace ? <>
        <Stat icon={<Ruler size={12} />} label="Width" value={formatPcbLength(trace.width, units)} sub={scale!.within ? 'within the rule' : 'outside the rule'} onClick={() => go('size')} title="Change its width" />
        <Stat icon={<Spline size={12} />} label="Length" value={formatPcbLength(trackLength(trace), units)} sub={`${trace.points.length - 1} segment${trace.points.length > 2 ? 's' : ''}`} />
        <Stat icon={<Layers size={12} />} label="Layer" value={<span className="pcbd-layer"><i style={{ background: boardLayerColor(trace.layer) }} />{boardLayerName(trace.layer).replace(' copper', '')}</span>} sub="copper" />
      </> : <>
        <Stat icon={<Ruler size={12} />} label="Land" value={`Ø ${formatPcbLength(via!.diameter, units)}`} sub={`drill ${formatPcbLength(via!.drill, units)}`} onClick={() => go('size')} title="Change its size" />
        <Stat icon={<Ruler size={12} />} label="Ring" value={formatPcbLength(annularRing(via!), units)} sub="round the hole" />
        <Stat icon={<Layers size={12} />} label="Layers" value={config.copperLayers.length} sub="all joined" />
      </>}
    </div>
    {gauge && <Block title="Width against its rule" right={netClass ?? 'board rule'}>{gauge}</Block>}
    <button className="dt-go" onClick={() => go('net')} style={{ '--pcbd-net': netColor(name) } as CSSProperties}>
      <span className="ico pcbd-net-ico"><i /></span>
      <span className="grow"><b>{name}</b><i>{copper.pads.length} pads · {formatPcbLength(copper.length, units)} of copper{copper.open ? ` · ${copper.open} open` : ''}</i></span>
    </button>
    <p className="dt-note"><Move size={12} /> With Select, drag it on the board to move it; KiCad checks where it goes.</p>
    <div className="pcbd-links">
      {focus && <button className="dt-link" onClick={focus}><Scan size={12} />Focus</button>}
      <button className="dt-link" onClick={() => highlightNet(item.netId)}><Highlighter size={12} />Highlight net</button>
      <button className="dt-link pcbd-danger" onClick={remove}><Trash2 size={12} />Remove</button>
    </div>
  </>;
}
