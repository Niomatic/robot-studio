import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { footprintSize } from '@core/geometry';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { padPosition, type PcbPad, type RatsLine } from '@core/pcb';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { PcbViewSettings } from '@core/pcbView';
import type { Issue, ModuleLookup, Project, Vec2 } from '@core/types';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import type { BoardPathDraft } from './useBoardRouting';
import './pcbDisplay2d.css';

const line = (points: Vec2[]) => points.map((point) => point.join(',')).join(' ');

interface BoardSheetProps {
  /** Already scoped to the selected board; a dragged footprint includes its preview pose. */
  project: Project;
  lookup: ModuleLookup;
  pads: PcbPad[];
  rats: RatsLine[];
  view: PcbViewSettings;
  selection: string[];
  copper: string | null;
  draft: BoardPathDraft | null;
  cursor: Vec2 | null;
  marks: Issue[];
  scale: number;
  onFootprint(e: ReactPointerEvent, partId: string): void;
  onPad(pad: PcbPad): void;
  onCopper(id: string): void;
}

/** The same physical board as the native writer: enabled copper, THT pads and NPTH bores. */
export function BoardSheet({ project, lookup, pads, rats, view, selection, copper, draft, cursor, marks, scale, onFootprint, onPad, onCopper }: BoardSheetProps) {
  const { pcb } = project, { rules, stackup, copperLayers, holes } = pcbConfiguration(pcb);
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const visible = copperLayers.filter((layer) => view.showCopper && !view.hiddenLayers.includes(layer) && (!view.singleLayer || layer === view.activeLayer));
  const layers = [...visible.filter((layer) => layer !== view.activeLayer).reverse(), ...visible.filter((layer) => layer === view.activeLayer)];
  const netName = (id: string) => project.nets.find((net) => net.id === id)?.name ?? id;
  const hold = (event: ReactPointerEvent) => event.stopPropagation();
  const copperClick = (event: ReactMouseEvent, id: string) => { event.stopPropagation(); onCopper(id); };
  const selectedColor = 'var(--accent)';
  const focusedNet = draft?.netId ?? view.focusedNetId;
  const dim = (netId?: string) => focusedNet && netId !== focusedNet ? .12 : 1;
  const netParts = new Set(project.nets.find((net) => net.id === focusedNet)?.nodes.map((node) => node.partId));

  return <g className="pcb-eda-drawing">
    <rect className="board-outline" x={0} y={0} width={pcb.width} height={pcb.height} data-board-layers={stackup.copperLayers} />
    <text x={0} y={-1.6} fill="var(--pcb-label)" fontSize={11 / k} fontFamily="var(--mono)" pointerEvents="none">{pcb.width} × {pcb.height} mm · {stackup.copperLayers} layers · {stackup.thickness} mm</text>

    {layers.map((layer) => pcb.traces.filter((trace) => trace.layer === layer).map((trace) => <polyline key={trace.id} className={['trace', layer, copper === trace.id ? 'selected' : ''].join(' ')} data-copper-layer={layer} data-net-id={trace.netId} points={line(trace.points)} strokeWidth={trace.width} style={{ fill: 'none', stroke: copper === trace.id ? selectedColor : boardLayerColor(layer), opacity: copper === trace.id ? 1 : dim(trace.netId) * (focusedNet || layer === view.activeLayer ? 1 : .72) }} onPointerDown={hold} onClick={(event) => copperClick(event, trace.id)}>
      <title>{[trace.id, netName(trace.netId), boardLayerName(layer), trace.width + ' mm'].join(' · ')}</title>
    </polyline>))}

    {(view.showComponents || view.showReferences) && project.parts.map((part) => {
      const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
      if (!placement || !def) return null;
      const size = footprintSize(def), footprint = resolvedFootprint(def), radians = placement.rotation * Math.PI / 180;
      const halfHeight = (Math.abs(Math.sin(radians)) * size.width + Math.abs(Math.cos(radians)) * size.height) / 2;
      const selected = selection.includes(part.id);
      return <g key={part.id} className={['fp', placement.side, selected ? 'selected' : ''].join(' ')} data-footprint={part.id} opacity={focusedNet && !netParts.has(part.id) && !selected ? .25 : 1}>
        {view.showComponents && <g>
          <polygon className="fp-body" pointerEvents="all" points={line(footprint.courtyard.map((point) => padPosition(placement, point)))} onPointerDown={(event) => { event.stopPropagation(); onFootprint(event, part.id); }}>
            <title>{[part.id, part.name, def.name, placement.side + ' footprint, ' + placement.rotation + '°'].join(' · ')}</title>
          </polygon>
          {(footprint.silk ?? []).map((outline, i) => <polyline key={i} className="fp-silk" pointerEvents="none" points={line(outline.map((point) => padPosition(placement, point)))} />)}
        </g>}
        {view.showReferences && <text className="fp-ref" x={placement.x} y={placement.y - halfHeight - 7 / k} style={{ fontSize: 11 / k, fill: selected ? selectedColor : 'var(--pcb-2d-silk)' }} pointerEvents="none">{part.id}<title>{[part.id, part.name, def.name].join(' · ')}</title></text>}
      </g>;
    })}

    {pads.map((pad) => {
      const title = <title>{pad.partId + '.' + pad.pinId + ' · pad ' + pad.number + (pad.net ? ' · ' + pad.net : ' · not wired') + (pad.drill > 0 ? ' · plated through hole Ø' + pad.drill + ' mm' : ' · surface-mount land, ' + pad.side)}</title>;
      const props = { className: 'pad', style: { fill: 'var(--pcb-2d-pad)', ...(selection.includes(pad.partId) || focusedNet && pad.netId === focusedNet ? { stroke: selectedColor, strokeWidth: 0.18 } : {}) }, onPointerDown: hold, onClick: (event: ReactMouseEvent) => { event.stopPropagation(); onPad(pad); } };
      const label = pad.number + (pad.net ? ' · ' + pad.net : '');
      const angle = ((pad.rotation % 360) + 360) % 360;
      return <g key={pad.key} data-pad={pad.key} data-net-id={pad.netId} opacity={selection.includes(pad.partId) ? 1 : dim(pad.netId)} transform={'translate(' + pad.x + ',' + pad.y + ') rotate(' + -pad.rotation + ')'}>
        {(pad.drill > 0 ? visible.length > 0 : visible.includes(pad.side)) && (pad.shape === 'circle' ? <circle {...props} r={pad.size[0] / 2}>{title}</circle> : <rect {...props} x={-pad.size[0] / 2} y={-pad.size[1] / 2} width={pad.size[0]} height={pad.size[1]} rx={pad.shape === 'oval' ? Math.min(...pad.size) / 2 : (pad.corner ?? 0) * Math.min(...pad.size)}>{title}</rect>)}
        {view.showHoles && pad.drill > 0 && <circle className="pad-hole" r={pad.drill / 2} pointerEvents="none" />}
        {view.showReferences && visible.length > 0 && pad.number === '1' && k >= 4 && <circle className="pcb-first-pad" data-first-pad={pad.key} cx={-pad.size[0] / 2 - .55} cy={0} r={Math.min(.25, 2 / k)} pointerEvents="none"><title>{pad.partId + ' · physical pad 1'}</title></circle>}
        {view.showPadLabels && visible.length > 0 && k >= 12 && <text className="pcb-pad-label" transform={angle > 90 && angle <= 270 ? 'rotate(180)' : undefined} x={Math.max(...pad.size) / 2 + .35} y={0} fontSize={Math.min(1, 9 / k)} dominantBaseline="central" pointerEvents="none">{label}<title>{label}</title></text>}
      </g>;
    })}

    {view.showHoles && project.parts.flatMap((part) => {
      const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
      return !def || !placement ? [] : resolvedFootprint(def).holes.map((hole) => {
        const at = padPosition(placement, hole.at);
        return <circle key={part.id + '.' + hole.id} className="pcb-hole" cx={at[0]} cy={at[1]} r={hole.diameter / 2} fill="var(--bg-0)" stroke="var(--text-3)" strokeWidth={0.12} pointerEvents="none"><title>{part.id + '.' + hole.id + ' · module mounting bore Ø' + hole.diameter + ' mm'}</title></circle>;
      });
    })}

    {pcb.vias.map((via) => <g key={via.id} data-net-id={via.netId} opacity={copper === via.id ? 1 : dim(via.netId)} className={['via', copper === via.id ? 'selected' : '', focusedNet === via.netId ? 'focused' : ''].join(' ')}>
      {visible.length > 0 && <circle className="via-ring" cx={via.at[0]} cy={via.at[1]} r={via.diameter / 2} onPointerDown={hold} onClick={(event) => copperClick(event, via.id)}><title>{[via.id, netName(via.netId), 'through via, joins all ' + copperLayers.length + ' copper layers', 'drill Ø' + via.drill + ' mm'].join(' · ')}</title></circle>}
      {view.showHoles && <circle className="pad-hole" cx={via.at[0]} cy={via.at[1]} r={via.drill / 2} pointerEvents="none" />}
    </g>)}

    {view.showHoles && holes.map((hole) => <g key={hole.id} className="pcb-hole" pointerEvents="none">
      <circle cx={hole.at[0]} cy={hole.at[1]} r={hole.diameter / 2} fill="var(--bg-0)" stroke="var(--text-3)" strokeWidth={0.12}><title>{hole.id + ' · nonplated mounting hole Ø' + hole.diameter + ' mm'}</title></circle>
      {view.showReferences && <text className="pcb-hole-label" x={hole.at[0] + hole.diameter / 2 + 0.7} y={hole.at[1]} fill="var(--pcb-label)" fontSize={9 / k} dominantBaseline="middle">{hole.id}</text>}
    </g>)}

    {view.showRatsnest && rats.map((rat, i) => <line key={rat.netId + ':' + i} className="rats" data-net-id={rat.netId} x1={rat.from[0]} y1={rat.from[1]} x2={rat.to[0]} y2={rat.to[1]} style={{ stroke: focusedNet === rat.netId ? selectedColor : 'var(--pcb-2d-airwire)', opacity: dim(rat.netId) * .6 }} strokeWidth={Math.max(0.07, 1 / k)} pointerEvents="none"><title>{rat.net + ' · ' + rat.fromPad + ' to ' + rat.toPad}</title></line>)}

    {draft?.stretches.map((stretch, i) => visible.includes(stretch.layer) && <polyline key={i} className={'trace-draft ' + stretch.layer} points={line(i === draft.stretches.length - 1 && cursor ? [...stretch.points, cursor] : stretch.points)} strokeWidth={draft.width} style={{ stroke: boardLayerColor(stretch.layer) }} pointerEvents="none" />)}
    {view.showCopper && draft?.stretches.slice(0, -1).map((stretch, i) => {
      const at = stretch.points[stretch.points.length - 1];
      return at && <circle key={i} className="via-ring" cx={at[0]} cy={at[1]} r={rules.viaDiameter / 2} opacity={0.65} pointerEvents="none" />;
    })}

    {marks.filter((issue) => !issue.code.startsWith('kicad.') && issue.board?.length === 2 && issue.board.every(Number.isFinite)).map((issue, i) => <g key={issue.code + ':' + i} className="drc-mark" transform={'translate(' + issue.board![0] + ',' + issue.board![1] + ')'} pointerEvents="none">
      <circle r={8 / k} /><circle r={2 / k} className="dot" /><title>{issue.message}</title>
    </g>)}
  </g>;
}
