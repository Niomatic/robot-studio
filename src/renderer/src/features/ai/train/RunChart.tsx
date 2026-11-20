import { useEffect, useRef, useState } from 'react';
import type { Curve } from '@core/ai/training';
import { nearest, numberText, ticks, valueRange } from './trainingModel';

const PAD = { left: 46, right: 16, top: 12, bottom: 22 };

/**
 * One metric of a run over its steps: a 2px line in the accent, hairline grid, the last value at the line's end, and a
 * crosshair that snaps to the nearest step with its value. One series, so no legend: the title names it.
 */
export function RunChart({ name, curve, height, unit = 'step' }: { name: string; curve: Curve; height: number; unit?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<[number, number] | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    setWidth(el.clientWidth);
    return () => watch.disconnect();
  }, []);

  const [x0, x1] = [curve[0]![0], curve[curve.length - 1]![0]];
  const [lo, hi] = valueRange(curve);
  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (step: number) => PAD.left + (x1 === x0 ? plotW / 2 : ((step - x0) / (x1 - x0)) * plotW);
  const y = (value: number) => PAD.top + (1 - (value - lo) / (hi - lo)) * plotH;
  const path = curve.map(([s, v], i) => `${i ? 'L' : 'M'}${x(s).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const last = curve[curve.length - 1]!;
  const xTicks = x1 === x0 ? [x0] : ticks(x0, x1, Math.max(2, Math.round(plotW / 110))).filter((t) => Number.isInteger(t)); // steps are counted whole
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    const step = x0 + ((e.clientX - left - PAD.left) / plotW) * (x1 - x0);
    setHover(nearest(curve, step) ?? null);
  };

  return (
    <figure className="tr-chart">
      <figcaption>
        <b>{name}</b>
        <span>{numberText(last[1])}</span>
      </figcaption>
      <div ref={box} className="tr-chart-plot" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`${name}: ${curve.length} points, the last ${numberText(last[1])} at ${unit} ${last[0]}`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
            {ticks(lo, hi, Math.max(2, Math.round(plotH / 34))).map((t) => (
              <g key={`y${t}`}>
                <line className="grid" x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} />
                <text className="axis" x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end">
                  {numberText(t)}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={`x${t}`} className="axis" x={x(t)} y={height - 6} textAnchor="middle">
                {numberText(t)}
              </text>
            ))}
            {curve.length > 1 ? <path className="line" d={path} /> : null}
            <circle className="end" cx={x(last[0])} cy={y(last[1])} r={4} />
            {hover && (
              <g className="hover">
                <line x1={x(hover[0])} x2={x(hover[0])} y1={PAD.top} y2={PAD.top + plotH} />
                <circle cx={x(hover[0])} cy={y(hover[1])} r={4} />
              </g>
            )}
          </svg>
        )}
        {hover && width > 0 && (
          <div className="tr-tip" style={{ left: Math.min(width - 130, Math.max(0, x(hover[0]) + 10)), top: PAD.top }}>
            <b>{numberText(hover[1])}</b>
            <span>
              {unit} {hover[0]}
            </span>
          </div>
        )}
      </div>
    </figure>
  );
}
