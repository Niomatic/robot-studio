import type { CSSProperties } from 'react';
import type { GuideShape, MakingGuideRef } from '@core/makingGuides';
import { StandardGuideArt } from './StandardGuideArt';

const color = {
  part: 'var(--bg-3)',
  tool: 'var(--text-2)',
  hardware: 'var(--warn)',
  accent: 'var(--accent)',
  muted: 'var(--text-3)',
  none: 'none',
};

function Shape({ shape }: { shape: GuideShape }) {
  const style = {
    fill: color[shape.fill ?? 'none'],
    stroke: color[shape.stroke ?? 'tool'],
    strokeWidth: shape.strokeWidth ?? 2,
  };
  switch (shape.type) {
    case 'rect': return <rect x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.rx} {...style} />;
    case 'circle': return <circle cx={shape.cx} cy={shape.cy} r={shape.r} {...style} />;
    case 'line': return <line x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} {...style} />;
    case 'path': return <path d={shape.d} {...style} />;
  }
}

export function GuideArt({ guide, phase, playing = false, still = false, animate = false }: { guide: MakingGuideRef; phase: number; playing?: boolean; still?: boolean; animate?: boolean }) {
  if (guide.kind === 'standard') return <StandardGuideArt id={guide.id} phase={phase} playing={playing} still={still} />;
  return (
    <svg className={still ? 'mg-still' : undefined} viewBox="0 0 320 180" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      {guide.frames[phase]?.shapes.map((shape, index) => (
        <g key={index} className={animate && shape.move ? 'mg-moving-shape' : undefined} style={shape.move && animate ? ({
          '--mg-x': `${shape.move.x}px`,
          '--mg-y': `${shape.move.y}px`,
          animationPlayState: playing ? 'running' : 'paused',
        } as CSSProperties) : undefined}>
          <Shape shape={shape} />
        </g>
      ))}
    </svg>
  );
}
