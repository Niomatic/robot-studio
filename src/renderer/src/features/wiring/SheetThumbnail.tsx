import { useMemo } from 'react';
import { useApp, useLookup } from '@/state/store';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import { projectForSchematicScope } from '@core/schematicScope';
import { boardSheets } from '@core/schematicSheets';
import type { ModuleLookup, Project } from '@core/types';
import { netViews, sheetExtent, sheetSymbols } from '@/features/wiring/wiringModel';

/** The sheet itself in miniature: its real symbols where they sit and its wires as routed — no picture is made up. */
export function SheetThumbnail({ boardId, sheetId, of }: { boardId: string; sheetId: string; /** Another project than the open one: a design block as it will be placed (brief 166, S3f). */ of?: { project: Project; lookup: ModuleLookup } }) {
  const open = useApp((s) => s.project)!;
  const openLookup = useLookup();
  const project = of?.project ?? open, lookup = of?.lookup ?? openLookup;
  const drawing = useMemo(() => {
    const local = projectForSchematicScope(project, lookup, { kind: 'board', boardId, sheetId });
    const symbols = sheetSymbols(local, lookup, false, null);
    const box = sheetExtent(symbols);
    // A page's buses draw their members as the page does (brief 166, S3b).
    const buses = boardSheets(project, boardId).find((sheet) => sheet.id === sheetId)?.buses;
    return box && { symbols, box, wires: netViews(project, lookup, symbols, buses) };
  }, [project, lookup, boardId, sheetId]);
  if (!drawing) return <span className="sheet-thumbnail empty" aria-hidden="true"><svg viewBox="0 0 120 78"><path d="M44 27h32M44 39h32M44 51h20" /></svg></span>;
  const { box, symbols, wires } = drawing;
  // A sheet's paper is wider than tall: a narrow drawing keeps that shape rather than filling the frame.
  const width = Math.max(box.x1 - box.x0, (box.y1 - box.y0) * 1.5);
  const x = (box.x0 + box.x1 - width) / 2;
  return <span className="sheet-thumbnail" aria-hidden="true"><svg viewBox={`${x} ${box.y0} ${width} ${box.y1 - box.y0}`} preserveAspectRatio="xMidYMid meet">
    {wires.flatMap((view) => view.labelled
      // A net drawn as labels: a short flag off each of its pins, where the sheet writes its name.
      ? view.ends.map((end) => <path key={`${view.net.id}:${end.ref.partId}.${end.ref.pinId}`} className="sheet-thumbnail-wire" d={`M${end.x},${end.y}${end.side === 'left' ? 'h-44' : end.side === 'right' ? 'h44' : end.side === 'top' ? 'v-44' : 'v44'}`} stroke={view.color} />)
      : view.paths.map((d, i) => <path key={`${view.net.id}:${i}`} className="sheet-thumbnail-wire" d={d} stroke={view.color} />))}
    {symbols.map(({ part, layout: { body, pins, primitives }, x, y }) => <g key={part.id} className="sheet-thumbnail-symbol" transform={`translate(${x},${y})`}>
      {pins.map((pin) => <line key={pin.pin.id} x1={pin.x} y1={pin.y} x2={pin.side === 'left' ? body.x0 : pin.side === 'right' ? body.x1 : pin.x} y2={pin.side === 'top' ? body.y0 : pin.side === 'bottom' ? body.y1 : pin.y} />)}
      {primitives.length ? <SymbolDrawing primitives={primitives} /> : <rect x={body.x0} y={body.y0} width={body.x1 - body.x0} height={body.y1 - body.y0} />}
    </g>)}
  </svg></span>;
}
