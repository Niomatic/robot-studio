import { pinKey, type NetView } from '@/features/wiring/wiringModel';
import { outward } from '@/features/wiring/schematicRouting';

interface NetLinesProps {
  view: NetView;
  /** Selected, or pointed at in the list: drawn strong. */
  strong: boolean;
  /** Another net is strong: this one steps back. */
  faded: boolean;
  onPick(): void;
  onHover(over: boolean): void;
}

/** Wires and ordinary net names; power marks describe electrical semantics, never safety earth. */
export function NetLines({ view, strong, faded, onPick, onHover }: NetLinesProps) {
  const { net, color, ends, labelled, paths, junctions, label } = view;
  return (
    <g opacity={faded ? 0.22 : 1} onPointerDown={(e) => e.stopPropagation()} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)}>
      {paths.map((d, i) => (
        <g key={i}>
          <path className={`wire ${strong ? 'selected' : ''}`} d={d} stroke={color} />
          <path className="wire-hit" d={d} onClick={onPick}>
            <title>{net.name}</title>
          </path>
        </g>
      ))}
      {junctions.map((e, i) => (
        <circle key={i} className="junction" cx={e.x} cy={e.y} r={3} fill={color} />
      ))}
      {view.nameAt && <text className="net-name" x={view.nameAt.x} y={view.nameAt.y} textAnchor={view.nameAt.anchor} fill={color} pointerEvents="none">{net.name}</text>}
      {labelled &&
        ends.map((e) => {
          const text = label(e);
          const d = outward(e.side);
          const glyph = view.powerKind && view.powerGlyphs.includes(pinKey(e.ref));
          const length = glyph ? 24 : 12;
          const at = { x: e.x + d.x * length, y: e.y + d.y * length };
          const left = e.side === 'left';
          const x = at.x + (left ? -12 : 12);
          const textWidth = text.length * 8;
          const hitX = Math.min(e.x, at.x - 8, left ? x - textWidth : x) - 3;
          const hitRight = Math.max(e.x, at.x + 8, left ? x : x + textWidth) + 3;
          return (
            <g key={pinKey(e.ref)} className="net-label" role="button" aria-label={`Select net ${net.name} at ${pinKey(e.ref)}`} tabIndex={0} onClick={onPick} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onPick(); } }} style={{ color, cursor: 'pointer' }}>
              <rect x={hitX} y={Math.min(e.y, at.y) - 9} width={hitRight - hitX} height={Math.abs(e.y - at.y) + 20} fill="transparent" stroke="none" pointerEvents="all" />
              <line x1={e.x} y1={e.y} x2={at.x} y2={at.y} stroke={color} strokeWidth={1.6} />
              {glyph && <g className="net-power-glyph" transform={`translate(${at.x},${at.y})`} fill="none" stroke={color} strokeWidth={1.6} aria-label={view.powerKind === 'ground' ? 'Signal ground' : 'Power rail'}>
                {view.powerKind === 'ground' ? <path d="M-7,0H7L0,9Z" /> : <path d="M0,0V-8M-6,-8H6" />}
              </g>}
              <text x={x} y={at.y + 5} textAnchor={left ? 'end' : 'start'} fill={color}>
                {text}
              </text>
              <title>{`${net.name} · ${net.nodes.length} pins${view.offSheet.length ? ` · Other sheets: ${view.offSheet.map((ref) => `${ref.partId}.${ref.pinId}`).join(', ')}` : ''}`}</title>
            </g>
          );
        })}
    </g>
  );
}
