import { memo, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { placementTransform, SilkMarks } from './SilkMarks';
import { footprintSize } from '@core/geometry';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { pcbNetRules } from '@core/pcbNetRules';
import { pcbUnits, formatPcbValue, formatPcbLength } from '@core/pcbUnits';
import { padPosition, type PcbPad, type RatsLine } from '@core/pcb';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { PcbViewSettings } from '@core/pcbView';
import type { Issue, ModuleLookup, Project, Vec2 } from '@core/types';
import { boardShape } from '@core/pcbOutline';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import type { BoardPathDraft } from './useBoardRouting';
import './pcbDisplay2d.css';
import type { DrcFinding } from '@core/boardCircuit';
import type { PcbZoneFill } from '@core/pcbZones';
import { BoardZonesArtwork } from './BoardZonesArtwork';
import { BoardTeardrops } from './BoardTeardrops';
import { slideCursor, trackCorners, type CopperHandle } from './copperHandles';
import { NO_FINDINGS, NOTHING_CHANGED } from '@/ui/stable';
import { focusLayerOf, holeMuted, muted, otherClass, padMuted, viaMuted } from './layers/layerView';
import { WarningSign } from './drc/WarningSign';
import { endHover, hoverAt } from './netHover';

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
  routeProblems?: DrcFinding[];
  routing?: boolean;
  changedCopper?: Set<string>;
  zoneFill?: PcbZoneFill | null;
  /** The regions are out of date: `zoneFill` is their last fill (brief 158). */
  zoneStale?: boolean;
  /** The region under the pointer, outlined (brief 159). */
  hoveredRegion?: { kind: 'zone' | 'keepout'; id: string } | null;
  regionEditing?: boolean;
  /** Tracks and vias selected together by a box (brief 187). */
  copperGroup?: string[];
  /** The net under the pointer stands out (brief 176): with Select, while nothing is drawn or dragged. */
  hoverNets?: boolean;
  onRegion?(kind: 'zone' | 'keepout', id: string): void;
  onFootprint(e: ReactPointerEvent, partId: string): void;
  onPad(pad: PcbPad): void;
  onCopper(id: string, event: ReactMouseEvent): void;
  /** Which native copper edits Select offers on the canvas (brief 152): a segment slides, a corner or a via is dragged. */
  editing?: { slide: boolean; drag: boolean };
  /** `where` is the segment pressed, or the corner. */
  onCopperPress?(id: string, handle: CopperHandle, event: ReactPointerEvent, where?: Vec2 | [Vec2, Vec2]): void;
}

/** The same physical board as the native writer: enabled copper, THT pads and NPTH bores. */
/** Memoized: the PCB view re-renders as the pointer moves over it, the sheet only when what it draws changes (brief 154). */
export const BoardSheet = memo(BoardSheetDrawing);
const NO_GROUP: string[] = [];

/**
 * Where a locked component's padlock sits (briefs 184, 188): right after its reference, which is the component's own label — so it
 * never reads as a mark on the copper beside it. With the references hidden, just inside the top right corner of its courtyard,
 * or beside that corner when the component is too small on screen to hold it. `k` is the zoom: pixels on screen per millimetre.
 */
function lockPlace(courtyard: Vec2[], label: { x: number; y: number; text: string } | null, k: number): Vec2 {
  // The reference is mono at 11 px, centred: about 0.6 of its size per character.
  if (label) return [label.x + (label.text.length * 6.6 / 2 + 7) / k, label.y];
  const xs = courtyard.map(([x]) => x), ys = courtyard.map(([, y]) => y);
  const x1 = Math.max(...xs), y0 = Math.min(...ys), roomy = (x1 - Math.min(...xs)) * k >= 26 && (Math.max(...ys) - y0) * k >= 26;
  return roomy ? [x1 - 7 / k, y0 + 7 / k] : [x1 + 7 / k, y0];
}

/**
 * A locked component's padlock (briefs 184, 188): a small amber glyph, 10 px on screen at any zoom, with no disc behind it — only
 * the thin dark edge the reference has, so it reads on copper. On no layer, never faded.
 */
function PositionLock({ at, k }: { at: Vec2; k: number }) {
  return <g className="pcb-position-lock" transform={`translate(${at[0]},${at[1]}) scale(${1 / k})`} pointerEvents="none" aria-label="Position locked">
    <path className="edge" d="M-2.3 -0.6 V-2.4 a2.3 2.3 0 0 1 4.6 0 V-0.6" />
    <path className="shackle" d="M-2.3 -0.6 V-2.4 a2.3 2.3 0 0 1 4.6 0 V-0.6" />
    <rect x={-3.6} y={-0.8} width={7.2} height={5.6} rx={1.1} />
  </g>;
}

/** The board's shape (brief 159) as one path: its outline and its cutouts, filled even-odd. */
const shapePath = (shape: { outer: Vec2[]; holes: Vec2[][] }) => [shape.outer, ...shape.holes].map((ring) => 'M' + ring.map((point) => point.join(',')).join('L') + 'Z').join('');

function BoardSheetDrawing({ project, lookup, pads, rats, view, selection, copper, draft, marks, routeProblems = NO_FINDINGS, routing = false, changedCopper = NOTHING_CHANGED as Set<string>, zoneFill = null, zoneStale = false, hoveredRegion = null, regionEditing = false, copperGroup = NO_GROUP, hoverNets = false, scale, onFootprint, onPad, onCopper, onRegion, editing, onCopperPress }: BoardSheetProps) {
  const { pcb } = project, { rules, stackup, copperLayers, holes } = pcbConfiguration(pcb);
  const units = pcbUnits(pcb);
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  // Single layer mode (brief 163): every shown layer is drawn; all but the current one grey and out of reach.
  // The current layer as it is, every other one faded (brief 167) or, in single layer mode, grey and out of reach (brief 163).
  const single = focusLayerOf(view), fade = otherClass(view), grey = (on: boolean) => on ? fade : undefined;
  const visible = copperLayers.filter((layer) => view.showCopper && !view.hiddenLayers.includes(layer));
  const layers = [...visible.filter((layer) => layer !== view.activeLayer).reverse(), ...visible.filter((layer) => layer === view.activeLayer)];
  const netName = (id: string) => project.nets.find((net) => net.id === id)?.name ?? id;
  const hold = (event: ReactPointerEvent) => event.stopPropagation();
  const copperClick = (event: ReactMouseEvent, id: string) => { event.stopPropagation(); onCopper(id, event); };
  const slide = !routing && !!editing?.slide, drag = !routing && !!editing?.drag;
  const press = (event: ReactPointerEvent, id: string, handle: CopperHandle, where?: Vec2 | [Vec2, Vec2]) => { hold(event); if (event.button === 0) onCopperPress?.(id, handle, event, where); };
  const selectedTrace = drag ? pcb.traces.find((trace) => trace.id === copper && visible.includes(trace.layer)) : undefined;
  const selectedColor = 'var(--accent)';
  // Copper picked by a click, or several by a box (brief 187).
  const group = new Set(copperGroup), isPicked = (id: string) => copper === id || group.has(id);
  const focusedNet = draft?.netId ?? view.focusedNetId;
  const focusedNets = new Set(draft?.netIds ?? (focusedNet ? [focusedNet] : []));
  const dim = (netId?: string, id?: string) => id && changedCopper.has(id) ? 1 : focusedNet && !focusedNets.has(netId ?? '') ? .12 : 1;
  const netParts = new Set(project.nets.filter((net) => focusedNets.has(net.id)).flatMap((net) => net.nodes.map((node) => node.partId)));
  const routeRules = draft && project.nets.some((net) => net.id === draft.netId) ? pcbNetRules(project, lookup, draft.netId) : null;
  const routeClearance = routeRules?.clearance ?? rules.clearance;

  // The net under the pointer stands out (brief 176): told to the hover store, never drawn here (it is a style element).
  const hover = hoverNets ? { onPointerMove: (event: ReactPointerEvent) => hoverAt(event.clientX, event.clientY), onPointerLeave: endHover } : {};
  return <g className={'pcb-eda-drawing' + (regionEditing ? ' pcb-region-editing' : '')} {...hover}>
    {(() => { const outline = 'board-outline' + (view.outlineHidden ? ' edge-hidden' : '') + (single === 'outline' ? ' edge-current' : ''); return pcb.outline ? <path className={outline} d={shapePath(boardShape(pcb))} fillRule="evenodd" data-board-layers={stackup.copperLayers} data-board-outline="shaped" /> : <rect className={outline} x={0} y={0} width={pcb.width} height={pcb.height} data-board-layers={stackup.copperLayers} />; })()}
    <text x={0} y={-1.6} fill="var(--pcb-label)" fontSize={11 / k} fontFamily="var(--mono)" pointerEvents="none">{formatPcbValue(pcb.width, units)} × {formatPcbLength(pcb.height, units)} · {stackup.copperLayers} layers · {formatPcbLength(stackup.thickness, units)}</text>
    <BoardZonesArtwork project={project} view={view} fill={zoneFill} stale={zoneStale} hovered={hoveredRegion} scale={k} interactive={!routing && !regionEditing} select={onRegion} />

    {/* Where a component is picked: its courtyard, under the copper (brief 178) — a track or a via over a component takes the
        pointer there, to be picked, slid or dragged; the rest of the component's area picks the component. */}
    {view.showComponents && project.parts.map((part) => {
      const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
      if (!placement || !def) return null;
      return <polygon key={part.id} className={'fp-hit' + (single ? ' ' + fade : '')} pointerEvents={routing ? 'none' : 'all'} data-footprint={part.id} data-position-locked={placement.locked || undefined} points={line(resolvedFootprint(def).courtyard.map((point) => padPosition(placement, point)))} onPointerDown={(event) => { event.stopPropagation(); onFootprint(event, part.id); }}>
        <title>{[part.id, part.name, def.name, placement.side + ' footprint, ' + placement.rotation + '°'].join(' · ')}</title>
      </polygon>;
    })}
    {layers.map((layer) => <g key={layer} className={grey(muted(single, layer))} data-layer-group={layer}><BoardTeardrops fill={zoneFill} layer={layer} opacity={(netId) => dim(netId) * (focusedNet || layer === view.activeLayer ? 1 : .72)} />{pcb.traces.filter((trace) => trace.layer === layer).map((trace) => <g key={trace.id}><polyline className={['trace', layer, isPicked(trace.id) ? 'selected' : ''].join(' ')} data-copper-layer={layer} data-displaced={changedCopper.has(trace.id) || undefined} data-net-id={trace.netId} data-hover-net points={line(trace.points)} strokeWidth={trace.width} style={{ fill: 'none', stroke: isPicked(trace.id) ? selectedColor : boardLayerColor(layer), opacity: isPicked(trace.id) ? 1 : dim(trace.netId, trace.id) * (focusedNet || layer === view.activeLayer ? 1 : .72) }} onPointerDown={hold} onClick={(event) => copperClick(event, trace.id)}>
      <title>{[trace.id, netName(trace.netId), boardLayerName(layer), formatPcbLength(trace.width, units)].join(' · ')}</title>
    </polyline>{trace.points.slice(1).map((end, i) => { const start = trace.points[i]; return start[0] === end[0] && start[1] === end[1] ? null : <line key={i} data-track-hit={trace.id} data-track-edge={i} x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke="transparent" strokeLinecap="round" strokeWidth={Math.max(trace.width, 7 / k)} pointerEvents="stroke" style={slide ? { cursor: slideCursor(start, end) } : undefined} onPointerDown={(event) => press(event, trace.id, 'segment', [start, end])} onClick={(event) => copperClick(event, trace.id)}><title>{trace.id + ' · ' + netName(trace.netId) + (slide ? ' · drag to slide it' : '')}</title></line>; })}</g>)}</g>)}

    {(view.showComponents || view.showReferences) && project.parts.map((part) => {
      const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
      if (!placement || !def) return null;
      const size = footprintSize(def), footprint = resolvedFootprint(def), radians = placement.rotation * Math.PI / 180;
      const halfHeight = (Math.abs(Math.sin(radians)) * size.width + Math.abs(Math.cos(radians)) * size.height) / 2;
      const selected = selection.includes(part.id);
      return <g key={part.id} className={['fp', placement.side, selected ? 'selected' : ''].join(' ')} data-footprint={part.id} data-position-locked={placement.locked || undefined} opacity={focusedNet && !netParts.has(part.id) && !selected ? .25 : 1}>
        {view.showComponents && <g>
          <polygon className={'fp-body' + (single ? ' ' + fade : '')} pointerEvents="none" points={line(footprint.courtyard.map((point) => padPosition(placement, point)))} />
          {!view.hiddenGraphicLayers?.includes(placement.side === 'bottom' ? 'bottom-silk' : 'top-silk') && (footprint.silk ?? []).map((outline, i) => <polyline key={i} className={'fp-silk' + (muted(single, placement.side === 'bottom' ? 'bottom-silk' : 'top-silk') ? ' ' + fade : '')} pointerEvents="none" points={line(outline.map((point) => padPosition(placement, point)))} />)}
          {!view.hiddenGraphicLayers?.includes(placement.side === 'bottom' ? 'bottom-silk' : 'top-silk') && !!footprint.silkMarks?.length && <g transform={placementTransform(placement)}><SilkMarks marks={footprint.silkMarks} placement={placement} className={'fp-marks' + (muted(single, placement.side === 'bottom' ? 'bottom-silk' : 'top-silk') ? ' ' + fade : '')} /></g>}
        </g>}
        {placement.locked && <PositionLock at={lockPlace(footprint.courtyard.map((point) => padPosition(placement, point)), view.showReferences ? { x: placement.x, y: placement.y - halfHeight - 7 / k, text: part.id } : null, k)} k={k} />}
        {view.showReferences && <text className={'fp-ref' + (single ? ' ' + fade : '')} x={placement.x} y={placement.y - halfHeight - 7 / k} style={{ fontSize: 11 / k, fill: selected ? selectedColor : 'var(--pcb-2d-silk)' }} pointerEvents="none">{part.id}<title>{[part.id, part.name, def.name].join(' · ')}</title></text>}
      </g>;
    })}

    {pads.map((pad) => {
      const title = <title>{pad.partId + '.' + pad.pinId + ' · pad ' + pad.number + (pad.net ? ' · ' + pad.net : ' · not wired') + (pad.drill > 0 ? ' · plated through hole Ø' + formatPcbLength(pad.drill, units) : ' · surface-mount land, ' + pad.side)}</title>;
      const props = { className: 'pad', style: { fill: 'var(--pcb-2d-pad)', ...(selection.includes(pad.partId) || focusedNet && pad.netId === focusedNet ? { stroke: selectedColor, strokeWidth: 0.18 } : {}) }, onPointerDown: hold, onClick: (event: ReactMouseEvent) => { event.stopPropagation(); onPad(pad); } };
      return <g key={pad.key} className={grey(padMuted(single, pad))} data-pad={pad.key} data-net-id={pad.netId} data-hover-net opacity={selection.includes(pad.partId) ? 1 : dim(pad.netId)} transform={'translate(' + pad.x + ',' + pad.y + ') rotate(' + -pad.rotation + ')'}>
        {(pad.drill > 0 ? visible.length > 0 : visible.includes(pad.side)) && (pad.shape === 'circle' ? <circle {...props} r={pad.size[0] / 2}>{title}</circle> : <rect {...props} x={-pad.size[0] / 2} y={-pad.size[1] / 2} width={pad.size[0]} height={pad.size[1]} rx={pad.shape === 'oval' ? Math.min(...pad.size) / 2 : (pad.corner ?? 0) * Math.min(...pad.size)}>{title}</rect>)}
        {view.showHoles && pad.drill > 0 && <circle className="pad-hole" r={pad.drill / 2} pointerEvents="none" />}
        {view.showReferences && visible.length > 0 && pad.number === '1' && k >= 4 && <circle className="pcb-first-pad" data-first-pad={pad.key} cx={-pad.size[0] / 2 - .55} cy={0} r={Math.min(.25, 2 / k)} pointerEvents="none"><title>{pad.partId + ' · physical pad 1'}</title></circle>}
      </g>;
    })}

    {view.showHoles && project.parts.flatMap((part) => {
      const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
      return !def || !placement ? [] : resolvedFootprint(def).holes.map((hole) => {
        const at = padPosition(placement, hole.at);
        return <circle key={part.id + '.' + hole.id} className={'pcb-hole' + (holeMuted(single) ? ' ' + fade : '')} cx={at[0]} cy={at[1]} r={hole.diameter / 2} fill="var(--bg-0)" stroke="var(--text-3)" strokeWidth={0.12} pointerEvents="none"><title>{part.id + '.' + hole.id + ' · module mounting bore Ø' + formatPcbLength(hole.diameter, units)}</title></circle>;
      });
    })}

    {pcb.vias.map((via) => <g key={via.id} data-via={via.id} data-net-id={via.netId} data-hover-net opacity={isPicked(via.id) ? 1 : dim(via.netId, via.id)} className={['via', isPicked(via.id) ? 'selected' : '', focusedNet === via.netId ? 'focused' : '', viaMuted(single) ? fade : ''].join(' ')}>
      {visible.length > 0 && <circle className="via-ring" cx={via.at[0]} cy={via.at[1]} r={via.diameter / 2} style={drag ? { cursor: 'move' } : undefined} onPointerDown={(event) => press(event, via.id, 'via')} onClick={(event) => copperClick(event, via.id)}><title>{[via.id, netName(via.netId), 'through via, joins all ' + copperLayers.length + ' copper layers', 'drill Ø' + formatPcbLength(via.drill, units)].join(' · ')}</title></circle>}
      {view.showHoles && <circle className="pad-hole" cx={via.at[0]} cy={via.at[1]} r={via.drill / 2} pointerEvents="none" />}
    </g>)}

    {selectedTrace && trackCorners(project, selectedTrace, pads.filter((pad) => pad.netId === selectedTrace.netId).map((pad) => [pad.x, pad.y] as Vec2)).map((at) => { const size = Math.max(selectedTrace.width, 7 / k); return <rect key={at.join(',')} className="pcb-track-corner" data-track-corner={selectedTrace.id} x={at[0] - size / 2} y={at[1] - size / 2} width={size} height={size} strokeWidth={1.2 / k} onPointerDown={(event) => press(event, selectedTrace.id, 'corner', at)} onClick={(event) => copperClick(event, selectedTrace.id)}><title>Drag this corner</title></rect>; })}

    {view.showHoles && holes.map((hole) => <g key={hole.id} className={'pcb-hole' + (holeMuted(single) ? ' ' + fade : '')} pointerEvents="none">
      <circle cx={hole.at[0]} cy={hole.at[1]} r={hole.diameter / 2} fill="var(--bg-0)" stroke="var(--text-3)" strokeWidth={0.12}><title>{hole.id + ' · nonplated mounting hole Ø' + formatPcbLength(hole.diameter, units)}</title></circle>
      {view.showReferences && <text className="pcb-hole-label" x={hole.at[0] + hole.diameter / 2 + 0.7} y={hole.at[1]} fill="var(--pcb-label)" fontSize={9 / k} dominantBaseline="middle">{hole.id}</text>}
    </g>)}

    {view.showRatsnest && rats.map((rat, i) => <line key={rat.netId + ':' + i} className="rats" data-net-id={rat.netId} x1={rat.from[0]} y1={rat.from[1]} x2={rat.to[0]} y2={rat.to[1]} style={{ stroke: focusedNet === rat.netId ? selectedColor : 'var(--pcb-2d-airwire)', opacity: dim(rat.netId) * .6 }} strokeWidth={Math.max(0.07, 1 / k)} pointerEvents="none"><title>{rat.net + ' · ' + rat.fromPad + ' to ' + rat.toPad}</title></line>)}

    {draft?.stretches.map((stretch, i) => visible.includes(stretch.layer) && <g key={i} pointerEvents="none"><polyline className="pcb-route-clearance" points={line(stretch.points)} fill="none" stroke={routeProblems.length ? 'var(--err)' : boardLayerColor(stretch.layer)} strokeWidth={draft.width + 2 * routeClearance} opacity={.16} strokeLinecap="round" strokeLinejoin="round" /><polyline className={'trace-draft ' + stretch.layer} points={line(stretch.points)} strokeWidth={draft.width} style={{ stroke: routeProblems.length ? 'var(--err)' : boardLayerColor(stretch.layer) }} /></g>)}
    {view.showCopper && draft?.stretches.slice(0, -1).map((stretch, i) => {
      const at = stretch.points[stretch.points.length - 1];
      return at && <circle key={i} className="via-ring" cx={at[0]} cy={at[1]} r={(routeRules?.viaDiameter ?? rules.viaDiameter) / 2} opacity={0.65} pointerEvents="none" />;
    })}

    {/* The board's own quick checks (brief 165): a warning sign where each is. */}
    {marks.filter((issue) => !issue.code.startsWith('kicad.') && issue.board?.length === 2 && issue.board.every(Number.isFinite)).map((issue, i) => <g key={issue.code + ':' + i} className="drc-mark" pointerEvents="none">
      <WarningSign at={issue.board as Vec2} scale={k} tone={issue.severity === 'error' ? 'err' : 'warn'}><title>{issue.message}</title></WarningSign>
    </g>)}
    {routeProblems.filter((problem) => problem.at?.length === 2 && problem.at.every(Number.isFinite)).map((problem, i) => <g key={'route:' + i} className="drc-mark" style={{ pointerEvents: 'none' }} data-route-violation={problem.kind} transform={'translate(' + problem.at![0] + ',' + problem.at![1] + ')'} pointerEvents="none"><circle r={9 / k} /><path d={'M ' + -4 / k + ' ' + -4 / k + ' L ' + 4 / k + ' ' + 4 / k + ' M ' + -4 / k + ' ' + 4 / k + ' L ' + 4 / k + ' ' + -4 / k} stroke="var(--err)" strokeWidth={1.5 / k} /><title>{problem.message}</title></g>)}
  </g>;
}
