import { Check, CornerUpLeft, X } from 'lucide-react';
import type { MouseEvent, PointerEvent } from 'react';
import type { Vec2 } from '@core/types';
import { polygonPath, polygonRings, withRing } from './boardZoneDraft';
import type { BoardZonesController } from './useBoardZones';

export function BoardZonesDraft({ zones, cursor, scale, toBoard }: { zones: BoardZonesController; cursor: Vec2 | null; scale: number; toBoard(event: MouseEvent): Vec2 }) {
  const draft = zones.draft;
  if (!draft) return null;
  const polygon = draft.region.value.polygon, rings = polygonRings(polygon), ring = draft.ring === null ? null : rings[draft.ring];
  return <g className="pcb-zone-draft" style={{ color: 'var(--accent)' }}>
    <path d={polygonPath(polygon)} fill="none" stroke="currentColor" strokeWidth={1.5 / scale} strokeDasharray={`${5 / scale} ${3 / scale}`} pointerEvents="none" />
    {!!ring?.length && cursor && <polyline points={[ring.at(-1)!, cursor, ring[0]].map((point) => point.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={1 / scale} opacity={.65} pointerEvents="none" />}
    {draft.mode === 'vertices' && rings.flatMap((points, ringIndex) => points.map((point, index) => <g key={ringIndex + ':' + index}>
      <line x1={point[0]} y1={point[1]} x2={points[(index + 1) % points.length][0]} y2={points[(index + 1) % points.length][1]} stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event: PointerEvent) => event.stopPropagation()} onDoubleClick={(event) => { event.stopPropagation(); const next = [...points]; next.splice(index + 1, 0, toBoard(event)); zones.polygon(withRing(polygon, ringIndex, next)); }}><title>Double-click to add a boundary corner</title></line>
      <circle className="pcb-zone-vertex" data-zone-vertex={ringIndex + ':' + index} cx={point[0]} cy={point[1]} r={3.5 / scale} strokeWidth={1.4 / scale} tabIndex={0} role="button" aria-label={'Boundary ' + (ringIndex ? 'cutout ' + ringIndex : 'outline') + ' corner ' + (index + 1)} onPointerDown={(event) => zones.beginVertex(event, ringIndex, index)} onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (event.key === 'Enter') void zones.finish(); else zones.cancel(); return; }
        const direction = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Vec2>)[event.key];
        if (direction) { event.preventDefault(); event.stopPropagation(); const step = event.shiftKey ? 5 : .5; zones.movePoint(ringIndex, index, [+(point[0] + direction[0] * step).toFixed(6), +(point[1] + direction[1] * step).toFixed(6)]); }
        else if ((event.key === 'Delete' || event.key === 'Backspace') && points.length > 3) { event.preventDefault(); event.stopPropagation(); zones.polygon(withRing(polygon, ringIndex, points.filter((_, i) => i !== index))); }
      }}><title>Drag or use arrow keys · Delete to remove</title></circle>
    </g>))}
    {ring?.map((point, index) => <circle key={index} cx={point[0]} cy={point[1]} r={(index === 0 ? 4 : 2.5) / scale} fill={index === 0 ? 'var(--accent)' : 'var(--bg-1)'} stroke="currentColor" strokeWidth={1.2 / scale} pointerEvents={index === 0 && ring.length >= 3 ? 'all' : 'none'} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); if (index === 0 && ring.length >= 3) void zones.finish(); }}><title>{index === 0 && ring.length >= 3 ? 'Close boundary and apply' : 'Boundary corner'}</title></circle>)}
  </g>;
}
export function BoardZonesDrawingBar({ zones }: { zones: BoardZonesController }) {
  const draft = zones.draft; if (!draft || draft.mode === 'properties') return null;
  const ring = draft.ring === null ? null : polygonRings(draft.region.value.polygon)[draft.ring];
  return <div className="pcb-zone-drawing-bar" role="toolbar" aria-label="Region drawing tools"><span>{draft.mode === 'vertices' ? 'Drag corners · Double-click an edge to add' : draft.mode === 'hole' ? 'Draw cutout · Click corners' : (draft.region.kind === 'zone' ? 'Copper pour' : 'Keepout') + ' · Click corners'}</span>{ring && <button className="btn sm" disabled={!ring.length || zones.saving} onClick={zones.back} title="Remove last corner (Backspace)"><CornerUpLeft size={12} /></button>}<button className="btn sm" disabled={zones.saving || !!ring && ring.length < 3} onClick={() => void zones.finish()} title="Apply region (Enter)"><Check size={12} />{zones.saving ? 'Saving…' : 'Apply'}</button><button className="btn sm" disabled={zones.saving} onClick={zones.cancel} title="Cancel region edit (Esc)"><X size={12} />Cancel</button></div>;
}
