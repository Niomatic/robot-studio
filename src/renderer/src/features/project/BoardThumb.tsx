import { useMemo } from 'react';
import { PCB_RULES, pcbPads } from '@core/pcb';
import type { Vec2 } from '@core/types';
import { useApp, useLookup } from '@/state/store';

const line = (points: Vec2[]) => points.map((p) => p.join(',')).join(' ');

/** The board as a picture: its outline, pads, copper and vias, in the colours of the PCB place. Nothing in it can be edited. */
export function BoardThumb() {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { pcb } = project;
  const pads = useMemo(() => pcbPads(project, lookup), [project, lookup]);
  return (
    <svg className="board-thumb" viewBox={`-4 -4 ${pcb.width + 8} ${pcb.height + 8}`} preserveAspectRatio="xMidYMid meet">
      <rect className="board-outline" x={0} y={0} width={pcb.width} height={pcb.height} rx={1.5} />
      {(['bottom', 'top'] as const).map((layer) =>
        pcb.traces.filter((t) => t.layer === layer).map((t) => <polyline key={t.id} className={`trace ${layer}`} points={line(t.points)} strokeWidth={t.width} />),
      )}
      {/* A logical pin may have several pads (two ground contacts): the index tells them apart. */}
      {pads.map((pad, i) => (
        <g key={`${pad.partId}.${pad.pinId}.${i}`}>
          <circle className="pad" cx={pad.x} cy={pad.y} r={PCB_RULES.padDiameter / 2} fill="var(--pad-idle)" />
          <circle className="pad-hole" cx={pad.x} cy={pad.y} r={PCB_RULES.padDrill / 2} />
        </g>
      ))}
      {pcb.vias.map((v) => (
        <g key={v.id}>
          <circle className="via-ring" cx={v.at[0]} cy={v.at[1]} r={v.diameter / 2} />
          <circle className="pad-hole" cx={v.at[0]} cy={v.at[1]} r={v.drill / 2} />
        </g>
      ))}
    </svg>
  );
}
