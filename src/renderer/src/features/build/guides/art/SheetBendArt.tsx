import type { CSSProperties } from 'react';
import { Axis, Base, Feed, FeedArrow, Leader } from './GuideDrawing';

const flat = 'M81 105 L152 105 Q160 105 168 105 L239 105';
const bent = 'M87 85 L154 128 Q160 133 166 128 L233 85';

function Punch() {
  return <>
    <path className="guide-steel" d="M134 29 H186 V45 H173 V73 L164 97 Q160 105 156 97 L147 73 V45 H134 Z" />
    <path className="guide-fine" d="M139 34 H181 M152 47 V72 L159 94 M168 47 V73" />
  </>;
}

export function SheetBendArt({ phase }: { phase: number }) {
  const shape = phase === 2 ? bent : flat;
  return <>
    {phase !== 2 && <Axis />}
    <Base x={63} y={148} width={194} />
    <path className="guide-section" d="M71 109 H117 L156 144 Q160 148 164 144 L203 109 H249 V148 H71 Z" />
    <path className="guide-fine" d="M75 114 H114 L153 148 M167 148 L206 114 H245" />
    <g className={phase === 1 ? 'guide-bending' : undefined} style={{ '--guide-bent': `path('${bent}')` } as CSSProperties}>
      <path className="guide-sheet-edge" d={shape} />
      <path className="guide-sheet" d={shape} />
    </g>
    {phase === 0 && <>
      <g transform="translate(0 -13)"><Punch /></g>
      <Leader from={[170, 61]} to={[211, 54]}>Punch</Leader>
      <Leader from={[109, 105]} to={[92, 87]}>Sheet blank</Leader>
      <Leader from={[249, 131]} to={[258, 131]}>V die</Leader>
    </>}
    {phase === 1 && <>
      <Feed travel={26}><Punch /></Feed>
      <FeedArrow x={208} y={35} />
    </>}
    {phase === 2 && <>
      <Leader from={[158, 129]} via={[156, 84]} to={[104, 79]}>Inside radius</Leader>
      <path className="guide-motion-ink" d="M129 109 A37 37 0 0 1 151 95 M169 95 A37 37 0 0 1 191 109 M129 109 l1-5 m-1 5 5-1 M191 109 l-1-5 m1 5 -5-1" />
      <text x="160" y="72" textAnchor="middle" className="guide-caption">Bend angle</text>
    </>}
  </>;
}
