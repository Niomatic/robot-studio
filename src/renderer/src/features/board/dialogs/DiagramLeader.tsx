import type { Vec2 } from '@core/types';

interface Props { from: Vec2; elbow: Vec2; end: Vec2; label: string; value: string; side?: 'left' | 'right'; color?: string }

/** The horizontal leader stops before its text block, so no stroke passes through a label. */
export function DiagramLeader({ from, elbow, end, label, value, side = 'right', color }: Props) {
  const x = end[0] + (side === 'right' ? 9 : -9);
  return <g className="pcb-setup-leader" data-diagram-label={label}>
    <path d={`M${from.join(',')}L${elbow.join(',')}H${end[0]}`} style={color ? { stroke: color } : undefined} />
    <circle cx={from[0]} cy={from[1]} r={1.8} style={color ? { fill: color } : undefined} />
    <text x={x} y={end[1] - 7} textAnchor={side === 'right' ? 'start' : 'end'}>{label}</text>
    <text className="pcb-setup-leader-value" x={x} y={end[1] + 10} textAnchor={side === 'right' ? 'start' : 'end'}>{value}</text>
  </g>;
}
