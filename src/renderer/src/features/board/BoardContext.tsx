import { CircleDot, CircuitBoard, Cpu, Footprints, Grip, Info, Layers, MapPin, Network, Ruler, ShieldCheck, Spline, X } from 'lucide-react';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { boardById, boardLayout, projectForBoard } from '@core/boards';
import { pcbPads, ratsnest } from '@core/pcb';
import { formatPcbLength, pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, Project } from '@core/types';
import { Tabs } from '@/ui/Tabs';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import { pcbTabShown, PCB_DETAILS_TABS, type PcbDetailsKind, type PcbDetailsTab } from './details/boardDetailsModel';
import { BoardSummary } from './details/BoardSummary';
import { ComponentDetails } from './details/ComponentDetails';
import { CopperDetails } from './details/CopperDetails';
import '@/features/details/details.css';
import './details/pcbDetails.css';

interface Props {
  project: Project; boardId: string; lookup: ModuleLookup; partId: string | null; copperId: string | null;
  close(): void; setup(): void; schematic(): void; robot(): void; remove(): void; focus?(): void;
  /** The tab asked for; a thing without it opens on its first (brief 153). */
  tab?: PcbDetailsTab | null; onTab?(tab: PcbDetailsTab): void;
  highlightNet?(netId: string): void; highlightedNet?: string | null;
}

const ICON = 14;
const TAB: Record<PcbDetailsTab, { label: string; icon: ReactNode; title: string }> = {
  overview: { label: 'Overview', icon: <Info size={ICON} />, title: 'What it is, at a glance' },
  placement: { label: 'Placement', icon: <MapPin size={ICON} />, title: 'Where it is on the board' },
  pads: { label: 'Pads', icon: <Grip size={ICON} />, title: 'Every pad and its net' },
  footprint: { label: 'Footprint', icon: <Footprints size={ICON} />, title: 'The footprint and its 3D model' },
  size: { label: 'Size', icon: <Ruler size={ICON} />, title: 'Its size against its net’s rules' },
  net: { label: 'Net', icon: <Network size={ICON} />, title: 'Everything of its net on this board' },
  stackup: { label: 'Stackup', icon: <Layers size={ICON} />, title: 'The board’s layers' },
  rules: { label: 'Rules', icon: <ShieldCheck size={ICON} />, title: 'What every net starts from' },
};

/**
 * The PCB's Details (briefs 129, 153): asked for — a double-click, the toolbar, the canvas tools or the right-click
 * menu — and lying over the canvas. A component, a track, a via or the board each has its own tabs, and each tab
 * shows what can be shown as a picture: the footprint with its pads in their nets' colours, the track among its net,
 * the via cut through the board, the stack, the board's outline.
 */
export function BoardContext({ project, boardId, lookup, partId, copperId, close, setup, schematic, robot, remove, focus, tab: asked = null, onTab, highlightNet, highlightedNet = null }: Props) {
  const [own, setOwn] = useState<PcbDetailsTab | null>(asked);
  const local = useMemo(() => projectForBoard(project, boardId), [project, boardId]);
  const pads = useMemo(() => pcbPads(local, lookup), [local, lookup]), rats = useMemo(() => ratsnest(local, lookup), [local, lookup]);
  const pcb = boardLayout(project, boardId), units = pcbUnits(pcb);
  const part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
  const trace = pcb.traces.find((item) => item.id === copperId), via = pcb.vias.find((item) => item.id === copperId), copper = trace ?? via;
  const kind: PcbDetailsKind = part && def ? 'component' : trace ? 'track' : via ? 'via' : 'board';
  const tab = pcbTabShown(kind, onTab ? asked : own);
  const go = (next: PcbDetailsTab) => { setOwn(next); onTab?.(next); };
  const net = copper && project.nets.find((item) => item.id === copper.netId);
  const head = kind === 'component' ? { icon: <Cpu size={19} />, tint: 'var(--group-electronics)', name: part!.name, sub: <><span className="path">{def!.name}</span><span className="badge">{part!.id}</span></> }
    : kind === 'track' ? { icon: <Spline size={19} />, tint: boardLayerColor(trace!.layer), name: net?.name ?? trace!.netId, sub: <><span className="path">Track · {boardLayerName(trace!.layer)} · {formatPcbLength(trace!.width, units)}</span><span className="badge">{trace!.id}</span></> }
    : kind === 'via' ? { icon: <CircleDot size={19} />, tint: 'var(--copper-top)', name: net?.name ?? via!.netId, sub: <><span className="path">{via!.stitch ? 'Stitching via' : 'Through via'} · Ø {formatPcbLength(via!.diameter, units)}</span><span className="badge">{via!.id}</span></> }
    : { icon: <CircuitBoard size={19} />, tint: 'var(--accent)', name: boardById(project, boardId).name, sub: <><span className="path">{formatPcbLength(pcb.width, units)} × {formatPcbLength(pcb.height, units)} board</span><span className="badge">{boardId}</span></> };
  const light = (netId: string) => highlightNet?.(netId);
  return <aside className="pcbd float" aria-label="PCB details">
    <header className="dt-head">
      <span className="dt-ico" style={{ '--dt-tint': head.tint } as CSSProperties}>{head.icon}</span>
      <div className="grow"><div className="dt-name">{head.name}</div><div className="dt-sub">{head.sub}</div></div>
      <button className="icon-btn" title="Close (Esc)" aria-label="Close PCB details" onClick={close}><X size={15} /></button>
    </header>
    <Tabs className="dt-tabs" label="Details" tabs={PCB_DETAILS_TABS[kind].map((id) => ({ id, ...TAB[id] }))} tab={tab} onPick={go} />
    <div className="dt-body" role="tabpanel" key={`${kind}:${partId ?? copperId ?? boardId}:${tab}`}>
      {kind === 'component' && <ComponentDetails project={project} boardId={boardId} lookup={lookup} part={part!} def={def!} tab={tab} pads={pads} rats={rats} go={go} focus={focus} schematic={schematic} robot={robot} remove={remove} highlightNet={light} />}
      {(kind === 'track' || kind === 'via') && <CopperDetails project={project} boardId={boardId} lookup={lookup} item={copper!} tab={tab} pads={pads} rats={rats} go={go} focus={focus} remove={remove} highlightNet={light} highlighted={highlightedNet === copper!.netId} />}
      {kind === 'board' && <BoardSummary project={project} boardId={boardId} lookup={lookup} tab={tab} rats={rats} go={go} setup={setup} />}
    </div>
  </aside>;
}
