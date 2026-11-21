import type { ReactNode } from 'react';
import type { Feature } from '@core/solid';
import './cadPictograms.css';

export type CadIconName = Feature['op'] | 'cut' | 'sketch' | 'edit-sketch' | 'starting-shape'
  | 'rect' | 'circle' | 'polygon' | 'spline' | 'finish' | 'cancel'
  | 'counterbore' | 'countersink' | 'tapped' | 'manufacturing' | 'hole-wizard' | 'externalThread';

const top = 'var(--cad-face-top)';
const front = 'var(--cad-face-front)';
const side = 'var(--cad-face-side)';
const tool = 'var(--cad-tool-color)';
const highlight = 'var(--cad-modified-face)';
const added = 'var(--cad-added-face)';
const sketch = 'var(--accent)';

function Stock({ tall = false }: { tall?: boolean }) {
  const bottom = tall ? 38 : 31;
  return <>
    <path fill={top} d="m4 19 21-10 19 9-21 10Z" />
    <path fill={front} d={`M4 19l19 9v${bottom - 19}L4 ${bottom}Z`} />
    <path fill={side} d={`M23 28l21-10v${bottom - 19}L23 ${bottom + 9}Z`} />
  </>;
}

function Arrow({ d }: { d: string }) {
  return <path d={d} stroke={tool} strokeWidth="2.7" />;
}

function Nodes({ points }: { points: [number, number][] }) {
  return <g fill="var(--bg-1)" stroke={sketch} strokeWidth="1.7">{points.map(([x, y]) =>
    <rect key={`${x}/${y}`} x={x - 2} y={y - 2} width="4" height="4" rx=".45" />)}</g>;
}

const plane = <path d="M5 32 17 8l26 3-12 28Z" fill="var(--accent-soft)" stroke={sketch} strokeDasharray="3 2" />;
const pencil = <g transform="rotate(38 29 20)"><path d="M25 4h8v22l-4 9-4-9Z" fill={highlight} /><path d="M25 8h8m-8 18h8" /><path d="m27 31 2 4 2-4Z" fill="currentColor" /></g>;

// A section through the plate makes the diameter changes and screw thread visible.
function HoleSection({ opening }: { opening: 'hole' | 'counterbore' | 'countersink' | 'tapped' }) {
  const wall = {
    hole: 'M18 11v28',
    counterbore: 'M11 11v12h7v16',
    countersink: 'M9 11l9 12v16',
    tapped: 'M18 11l-4 4 4 2-4 4 4 2-4 4 4 2-4 4 4 2v4',
  }[opening];
  const section = <>
    <path d={wall + 'H3V11Z'} fill={front} />
    <path d="m5 21 3-3m-3 12 5-5m-5 14 7-7" stroke="currentColor" opacity=".5" strokeWidth="1" />
    <path d={wall} stroke={tool} strokeWidth="2.25" />
  </>;
  return <>
    {section}<g transform="translate(48 0) scale(-1 1)">{section}</g>
    <path d="M24 5v38" stroke={sketch} strokeDasharray="4 2 1 2" strokeWidth="1" />
  </>;
}

const icons: Record<CadIconName, ReactNode> = {
  sketch: <>{plane}<path d="m7 36 14 2m-7-9 6 3" stroke={sketch} />{pencil}</>,
  'edit-sketch': <><path d="M6 32 15 15l19 4-9 17Z" fill="var(--accent-soft)" stroke={sketch} /><Nodes points={[[6, 32], [15, 15], [25, 36]]} />{pencil}</>,
  rect: <><rect x="6" y="12" width="36" height="24" fill="var(--accent-soft)" stroke={sketch} strokeWidth="2" /><path d="m6 36 36-24" stroke={sketch} strokeDasharray="2 3" opacity=".5" /><Nodes points={[[6, 12], [42, 12], [6, 36], [42, 36]]} /></>,
  circle: <><circle cx="23" cy="24" r="17" fill="var(--accent-soft)" stroke={sketch} strokeWidth="2" /><path d="M18 24h10m-5-5v10m0-5 13-11" stroke={sketch} /><Nodes points={[[36, 13]]} /></>,
  polygon: <><path d="M5 31 13 10l17 2 12 22-21 5Z" fill="var(--accent-soft)" stroke={sketch} strokeWidth="2" /><Nodes points={[[5, 31], [13, 10], [30, 12], [42, 34], [21, 39]]} /></>,
  spline: <><path d="M4 34C9 33 9 12 17 12S24 32 32 32s8-16 12-21" stroke={sketch} strokeWidth="2.4" /><Nodes points={[[4,34],[17,12],[32,32],[44,11]]} /></>,
  finish: <>{plane}<path d="m11 23 9 9L40 9" stroke="var(--bg-1)" strokeWidth="8" /><path d="m11 23 9 9L40 9" stroke="var(--ok)" strokeWidth="4.5" /></>,
  cancel: <>{plane}<path d="m18 16 14 14m0-14L18 30" stroke="var(--bg-1)" strokeWidth="8" /><path d="m18 16 14 14m0-14L18 30" stroke="var(--err)" strokeWidth="3.6" /></>,
  'starting-shape': <><path fill={top} d="m4 28 16-8 16 8-16 8Z" /><path fill={front} d="m4 28 16 8v6L4 34Z" /><path fill={side} d="m20 36 16-8v6l-16 8Z" /><path d="M19 13v9c0 8 24 8 24 0v-9" fill={highlight} /><ellipse cx="31" cy="13" rx="12" ry="6" fill={top} /><ellipse cx="31" cy="13" rx="4.5" ry="2" fill={side} /></>,
  box: <g transform="translate(1 -1) scale(.96)"><Stock tall /></g>,
  extrude: <><g transform="translate(0 11) scale(1 .76)"><Stock /></g>
    <path d="m12 17 12-6 12 6-12 6Z" fill={added} /><path d="m12 17 12 6v12l-12-6Z" fill={front} /><path d="m24 23 12-6v12l-12 6Z" fill={side} />
    <path d="M24 16V2m-5 5 5-5 5 5" stroke="var(--cad-add-edge)" strokeWidth="2.7" /></>,
  cut: <><g transform="translate(0 5)"><Stock /></g>
    <path d="m11 24 13-6 13 6-13 6Z" fill={side} /><path d="m11 24 13-6v6l-7 3Z" fill={front} />
    <path d="m17 27 7-3 7 3-7 3Z" fill={highlight} /><path d="m11 24 13 6 13-6" stroke={tool} /><Arrow d="M24 2v15m-5-5 5 5 5-5" /></>,
  cylinder: <><path d="M8 12v23c0 11 32 11 32 0V12" fill={front} /><path d="M34 18v20" stroke={top} strokeWidth="3" /><ellipse cx="24" cy="12" rx="16" ry="7" fill={top} /></>,
  sphere: <><circle cx="24" cy="24" r="18" fill={front} /><path d="M11 25c2 9 18 12 28 4-3 11-24 17-28-4Z" fill={side} stroke="none" /><path d="M13 18c2-5 5-7 10-8" stroke={top} strokeWidth="3" /><path d="M7 22c4 7 25 9 34 1" strokeDasharray="2 3" opacity=".55" /></>,
  revolve: <><path d="M24 7h8v9l6 4v12c0 7-28 7-28 0V21l8-5v-5Z" fill={front} /><path d="M24 7v28m0-28h8v9l6 4H24Z" fill={top} /><path d="M24 3v40" stroke={sketch} strokeDasharray="3 2" /><Arrow d="M8 28c-7 3-5 9 4 13 9 4 20 2 25-3m-6-1 6 1-2 5" /></>,
  fillet: <><path d="m5 18 17-9 8 1-17 9Z" fill={top} /><path d="m13 19 17-9q12 1 12 15l-17 9q0-14-12-15Z" fill={highlight} />
    <path d="M5 18l8 1q12 1 12 15v7L5 31Z" fill={front} /><path d="m25 34 17-9v7l-17 9Z" fill={side} />
    <path d="M13 19q12 1 12 15" stroke={tool} strokeWidth="2.5" /></>,
  chamfer: <><path d="m5 18 17-9 8 1-17 9Z" fill={top} /><path d="m13 19 17-9 12 15-17 9Z" fill={highlight} /><path d="m5 18 8 1 12 15v7L5 31Z" fill={front} />
    <path d="m25 34 17-9v7l-17 9Z" fill={side} /><path d="m13 19 12 15" stroke={tool} strokeWidth="2.5" /></>,
  shell: <><Stock tall /><path d="m10 19 15-7 13 6-15 7Z" fill={side} /><path d="m10 19 15-7v7l-7 4Z" fill={front} /><path d="m10 19 15-7 13 6" stroke={tool} strokeWidth="1.8" /></>,
  hole: <HoleSection opening="hole" />, counterbore: <HoleSection opening="counterbore" />,
  'hole-wizard': <><g transform="translate(0 5)"><Stock /><ellipse cx="23" cy="18.5" rx="6" ry="2.8" fill={side} /></g><path d="M20 3h6v13l-3 5-3-5Z" fill={highlight} /><path d="m20 8 6-3m-6 8 6-3m-5 8 5-3" stroke={tool} /></>,
  externalThread: <><path fill={front} d="M14 9v28c0 7 20 7 20 0V9Z" /><ellipse cx="24" cy="9" rx="10" ry="4.5" fill={top} />
    <path d="M14 16q7 1 20-5m-20 10q7 1 20-5m-20 10q7 1 20-5m-20 10q7 1 20-5" stroke={tool} strokeWidth="2.2" /></>,
  countersink: <HoleSection opening="countersink" />, tapped: <HoleSection opening="tapped" />,
  translate: <><g transform="translate(1 15) scale(.66)"><Stock tall /></g><Arrow d="M20 27 39 8m-11 0h11v11" /><path d="m27 25 13 6-10 5" stroke={sketch} strokeDasharray="2 3" /></>,
  rotate: <><g transform="translate(8 4) scale(.73)"><Stock tall /></g><Arrow d="M8 14C1 23 4 37 17 41c9 3 21-2 25-11m-7 2 7-2 1 7" /></>,
  body: <><g transform="translate(14 -1) scale(.72)"><Stock tall /></g><g transform="translate(0 15) scale(.66)"><Stock tall /></g></>,
  step: <><path fill={top} d="M8 4h23l9 9v30H8Z" /><path fill={front} d="M31 4v9h9" /><g transform="translate(8 14) scale(.58)"><Stock tall /></g></>,
  manufacturing: <><g transform="translate(1 18) scale(.83 .55)"><Stock /></g><path fill={top} d="M16 4h16v9H16Z" /><path fill={front} d="m18 13 3 6h6l3-6Z" /><path d="M23 19v9l2 2 1-3v-8" fill={highlight} /><path d="m15 30-4-1m19 1 4-2" stroke={tool} /></>,
};

export function CadToolIcon({ name, size = 38 }: { name: CadIconName; size?: number }) {
  return <svg className="cad-tool-icon" width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}
