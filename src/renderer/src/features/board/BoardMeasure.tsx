import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import type { Vec2 } from '@core/types';
import { measure, type MeasurePoint } from './measureModel';

interface Props { from: MeasurePoint | null; to: MeasurePoint | null; scale: number; units: PcbUnits }

/** The measure tool on the board (brief 159): the line between two points, its ends, and the distance written beside it. */
export function BoardMeasure({ from, to, scale, units }: Props) {
  if (!from) return null;
  const k = Math.max(scale, .01), px = (value: number) => value / k, end = to ?? from;
  const { distance, dx, dy, angle } = measure(from.at, end.at);
  const mid: Vec2 = [(from.at[0] + end.at[0]) / 2, (from.at[1] + end.at[1]) / 2];
  const lines = [formatPcbLength(distance, units), `Δx ${formatPcbLength(Math.abs(dx), units)} · Δy ${formatPcbLength(Math.abs(dy), units)}`, `${angle.toFixed(1)}°`];
  return <g className="pcb-measure" pointerEvents="none">
    <line x1={from.at[0]} y1={from.at[1]} x2={end.at[0]} y2={end.at[1]} strokeWidth={px(1.5)} strokeDasharray={`${px(5)} ${px(3)}`} />
    {Math.abs(dx) > 1e-6 && Math.abs(dy) > 1e-6 && <path className="legs" d={`M${from.at[0]} ${from.at[1]} H${end.at[0]} V${end.at[1]}`} strokeWidth={px(1)} strokeDasharray={`${px(2)} ${px(3)}`} fill="none" />}
    {[from, end].map((point, i) => <g key={i} transform={`translate(${point.at[0]},${point.at[1]})`}><circle r={px(point.on ? 5 : 3.5)} className={point.on ? 'caught' : ''} strokeWidth={px(1.5)} /><path d={`M${-px(8)} 0 H${px(8)} M0 ${-px(8)} V${px(8)}`} strokeWidth={px(1)} /></g>)}
    {to !== null || distance > 0 ? <g transform={`translate(${mid[0]},${mid[1]}) scale(${1 / k})`}>
      <rect className="pcb-measure-box" x={10} y={-12} width={Math.max(...lines.map((line) => line.length)) * 6.3 + 16} height={lines.length * 14 + 8} rx={4} />
      {lines.map((line, i) => <text key={i} className={'pcb-measure-text' + (i ? ' small' : '')} x={18} y={4 + i * 14}>{line}</text>)}
    </g> : null}
  </g>;
}
