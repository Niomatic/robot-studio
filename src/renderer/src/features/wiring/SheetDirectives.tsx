import { memo } from 'react';
import type { Sym } from '@core/schematicDrawing';
import type { NetView } from '@/features/wiring/wiringModel';

const CHAR = 6.1, HEIGHT = 15, PAD = 5, GLYPH = 10;
interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * Where a net's tag goes: on one of its wires, beside it, where it covers no symbol, no pin and no other tag — over or under
 * a horizontal wire, right or left of a vertical one, longest wires first; at its first label when it has no wire.
 */
function placeOf(view: NetView, width: number, taken: Box[]): Box | null {
  const at = (x: number, y: number): Box => ({ x0: x, y0: y - HEIGHT / 2, x1: x + width, y1: y + HEIGHT / 2 });
  const tries: Box[] = [];
  const segments = [...view.segments].sort((a, b) => (Math.abs(b[1].x - b[0].x) + Math.abs(b[1].y - b[0].y)) - (Math.abs(a[1].x - a[0].x) + Math.abs(a[1].y - a[0].y)));
  for (const [a, b] of segments) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (a.y === b.y) tries.push(at(mx - width / 2, my - 12), at(mx - width / 2, my + 12), at(Math.min(a.x, b.x) + 6, my - 12), at(Math.max(a.x, b.x) - width - 6, my - 12));
    else tries.push(at(mx + 8, my), at(mx - width - 8, my));
  }
  const end = view.labelEnds[0] ?? view.ends[0];
  if (end) tries.push(at(end.x - width / 2, end.y + 18), at(end.x - width / 2, end.y - 18));
  return tries.find((box) => !taken.some((other) => overlaps(box, other))) ?? tries[0] ?? null;
}

/**
 * The directives of the nets on a page (brief 166, S3): a small tag on a net's wire saying it is one half of a differential
 * pair ("USB +") and how long it is routed ("50 ±1 mm") — the board's routing rules, written where the reader follows the net.
 */
export const SheetDirectives = memo(function SheetDirectives({ nets, symbols, directives, strong }: { nets: NetView[]; symbols: Sym[]; directives: Map<string, string>; strong: string | null }) {
  // What a tag must not cover: every symbol with its pins and writing, the labels at pins, the names written on wires.
  const taken: Box[] = [
    ...symbols.map((sym) => ({ x0: sym.x + sym.layout.bounds.x0, y0: sym.y + sym.layout.bounds.y0, x1: sym.x + sym.layout.bounds.x1, y1: sym.y + sym.layout.bounds.y1 })),
    ...nets.flatMap((view) => view.labelEnds.map((end) => {
      const long = view.label(end).length * 8 + 34;
      return end.side === 'left' ? { x0: end.x - long, y0: end.y - 12, x1: end.x, y1: end.y + 12 } : end.side === 'right' ? { x0: end.x, y0: end.y - 12, x1: end.x + long, y1: end.y + 12 }
        : { x0: end.x - 14, y0: end.y - long, x1: end.x + 14, y1: end.y + long };
    })),
    ...nets.flatMap((view) => {
      const at = view.nameAt, long = view.net.name.length * 8;
      return at ? [{ x0: at.anchor === 'start' ? at.x : at.anchor === 'end' ? at.x - long : at.x - long / 2, y0: at.y - 14, x1: at.anchor === 'start' ? at.x + long : at.anchor === 'end' ? at.x : at.x + long / 2, y1: at.y + 4 }] : [];
    }),
  ];
  return <g className="sheet-directives" pointerEvents="none">
    {nets.map((view) => {
      const text = directives.get(view.net.id);
      if (!text) return null;
      const width = text.length * CHAR + PAD * 2 + GLYPH, box = placeOf(view, width, taken);
      if (!box) return null;
      taken.push(box);
      return <g key={view.net.id} className={'sheet-directive' + (strong === view.net.id ? ' strong' : '')} transform={`translate(${box.x0} ${box.y0})`}>
        <rect width={width} height={HEIGHT} rx={HEIGHT / 2} />
        <path d={`M ${PAD} ${HEIGHT / 2 - 2} h 6 M ${PAD} ${HEIGHT / 2 + 2} h 6`} />
        <text x={PAD + GLYPH} y={HEIGHT / 2 + 3.5}>{text}</text>
      </g>;
    })}
  </g>;
});
