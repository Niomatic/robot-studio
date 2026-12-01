import type { CSSProperties } from 'react';
import type { GraphRow, GraphSegment } from '@core/versioning/graph';

/** The height of one commit's row: the graph's lines run on from row to row. */
export const GRAPH_ROW = 46;
const LANE = 14;
const laneX = (lane: number) => 11 + lane * LANE;
const laneColor = (color: number) => `var(--lane-${(color % 6) + 1})`;

function curve({ from, to, upper }: GraphSegment): string {
  const [x1, x2] = [laneX(from), laneX(to)];
  const [y1, y2] = upper ? [0, GRAPH_ROW / 2] : [GRAPH_ROW / 2, GRAPH_ROW];
  const middle = (y1 + y2) / 2;
  return x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}C${x1} ${middle} ${x2} ${middle} ${x2} ${y2}`;
}

/** One row of the commit graph (brief 271): the branch lines through it and the commit's dot — a ring for the current commit. */
export function GraphCell({ row, lanes, head, merge }: { row: GraphRow; lanes: number; head: boolean; merge: boolean }) {
  return (
    <svg className="git-graph-cell" width={laneX(lanes - 1) + 11} height={GRAPH_ROW} aria-hidden="true">
      {row.segments.map((segment, index) => <path key={index} d={curve(segment)} stroke={laneColor(segment.color)} />)}
      <circle className={head ? 'head' : undefined} cx={laneX(row.lane)} cy={GRAPH_ROW / 2} r={head ? 5.5 : merge ? 3.5 : 4.5}
        style={{ '--lane': laneColor(row.color) } as CSSProperties} />
    </svg>
  );
}
