import type { CSSProperties, ReactNode } from 'react';

export function Axis() {
  return <path d="M160 12 V161" className="guide-axis" />;
}

export function FeedArrow({ x = 212, y = 39 }: { x?: number; y?: number }) {
  return <path transform={`translate(${x} ${y})`} className="guide-motion-ink" d="M0 0 V27 M-4 23 L0 27 L4 23" />;
}

export function RotationArrow({ x = 160, y = 60 }: { x?: number; y?: number }) {
  return <path transform={`translate(${x} ${y})`} className="guide-motion-ink" d="M-18 0 C-31 6 -24 13 -7 13 M7 13 C24 13 31 6 18 0 M24 1 L18 0 L19 6" />;
}

export function Leader({ from, via, to, children }: { from: [number, number]; via?: [number, number]; to: [number, number]; children: string }) {
  const end = to[0] > from[0];
  return <g className="guide-leader">
    <path d={`M${from.join(' ')} ${via ? `L${via.join(' ')} ` : ''}L${to.join(' ')} h${end ? 10 : -10}`} />
    <circle cx={from[0]} cy={from[1]} r="2.3" />
    <text x={to[0] + (end ? 13 : -13)} y={to[1] - 4} textAnchor={end ? 'start' : 'end'}>{children}</text>
  </g>;
}

export function Feed({ travel, children }: { travel: number; children: ReactNode }) {
  return <g className="guide-feed" style={{ '--guide-travel': `${travel}px` } as CSSProperties}>{children}</g>;
}

export function Base({ x = 71, y = 148, width = 178 }: { x?: number; y?: number; width?: number }) {
  return <g className="guide-fixture" transform={`translate(${x} ${y})`}>
    <rect width={width} height="10" rx="2" />
    <path className="guide-fine" d={`M6 3 H${width - 6} M9 7 H${width - 9}`} />
  </g>;
}
