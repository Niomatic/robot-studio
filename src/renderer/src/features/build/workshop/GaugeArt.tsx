import { GAUGE, GAUGE_LENGTH, gaugeMarks } from '@core/gauge';

const PAD = 9;

/** The calibration gauge seen from above, to scale: the holes with their sizes, the pegs, the cut-off corner at the 2 mm hole. */
export function GaugeArt() {
  const w = GAUGE_LENGTH;
  const h = GAUGE.width;
  // Board coordinates have +Y up; the drawing's Y runs down.
  const sx = (x: number) => x + w / 2;
  const sy = (y: number) => h / 2 - y;
  return (
    <svg className="wk-gauge" viewBox={`${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD + 5}`} role="img" aria-label="The calibration gauge, from above">
      <path className="wk-gauge-plate" d={`M 4.2 0 H ${w} V ${h} H 0 V 4.2 Z`} />
      {gaugeMarks().map((m) => (
        <g key={`${m.kind}${m.diameter}`}>
          <circle className={m.kind === 'hole' ? 'wk-gauge-hole' : 'wk-gauge-peg'} cx={sx(m.x)} cy={sy(m.y)} r={m.diameter / 2} />
          <text className="wk-gauge-text" x={sx(m.x)} y={m.kind === 'hole' ? -2.2 : h + 5.6} textAnchor="middle">
            {m.diameter}
          </text>
        </g>
      ))}
      <text className="wk-gauge-text dim" x={-3} y={sy(6) + 1.4} textAnchor="end">
        holes
      </text>
      <text className="wk-gauge-text dim" x={-3} y={sy(-7) + 1.4} textAnchor="end">
        pegs
      </text>
      {/* The plate's own width is the largest outside size. */}
      <path className="wk-gauge-dim" d={`M ${w + 4} 0 V ${h} M ${w + 2.4} 0 H ${w + 5.6} M ${w + 2.4} ${h} H ${w + 5.6}`} />
      <text className="wk-gauge-text" x={w + 6.6} y={h / 2 + 1.4}>
        {GAUGE.width}
      </text>
    </svg>
  );
}
