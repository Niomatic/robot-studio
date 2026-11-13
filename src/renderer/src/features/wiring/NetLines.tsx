import type { NetView } from '@/features/wiring/wiringModel';

interface NetLinesProps {
  view: NetView;
  /** Selected, or pointed at in the list: drawn strong. */
  strong: boolean;
  /** Another net is strong: this one steps back. */
  faded: boolean;
  onPick(): void;
  onHover(over: boolean): void;
}

/** One net on the sheet: wires between its pins, or a coloured label on each of them. */
export function NetLines({ view, strong, faded, onPick, onHover }: NetLinesProps) {
  const { net, color, ends, labelled, paths, junctions, label } = view;
  return (
    <g opacity={faded ? 0.22 : 1} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)}>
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
      {labelled &&
        ends.map((e) => {
          const text = label(e);
          const w = text.length * 6.6 + 12;
          const left = e.side === 'left';
          const x = left ? e.x - 6 - w : e.x + 6;
          return (
            <g key={`${e.ref.partId}.${e.ref.pinId}`} className="net-flag" onClick={onPick}>
              <line x1={e.x} y1={e.y} x2={left ? e.x - 6 : e.x + 6} y2={e.y} stroke={color} strokeWidth={1.6} />
              <rect x={x} y={e.y - 8} width={w} height={16} rx={3} fill={strong ? color : 'var(--bg-1)'} stroke={color} />
              <text x={x + w / 2} y={e.y + 3.6} textAnchor="middle" fill={strong ? 'var(--bg-0)' : color}>
                {text}
              </text>
              <title>{`${net.name} · ${net.nodes.length} pins`}</title>
            </g>
          );
        })}
    </g>
  );
}
