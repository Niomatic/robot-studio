/**
 * The lanes of a commit graph (brief 271), as Git clients draw history: each commit a dot in a column, a branch a line
 * that runs down to its parent, merges and forks as curves between columns. Commits come children first (git log
 * --date-order), so every commit's lane is known when it is reached. Pure, so the window lays out a page in place.
 */
export interface GraphCommit {
  id: string;
  parents: string[];
}

/** One half of a row's height: from a column at its top to a column at its bottom. */
export interface GraphSegment {
  from: number;
  to: number;
  /** The upper half of the row (into the dot), else the lower half (out of it). */
  upper: boolean;
  color: number;
}

export interface GraphRow {
  lane: number;
  color: number;
  segments: GraphSegment[];
  /** Columns this row draws in. */
  width: number;
}

type Lane = { id: string; color: number } | null;

export function layoutGraph(commits: readonly GraphCommit[]): GraphRow[] {
  const lanes: Lane[] = [];
  let colors = 0;
  const free = () => {
    const index = lanes.indexOf(null);
    return index < 0 ? lanes.length : index;
  };
  return commits.map(({ id, parents }) => {
    const waiting = lanes.flatMap((lane, index) => (lane?.id === id ? [index] : []));
    const lane = waiting[0] ?? free();
    const color = waiting.length ? lanes[lane]!.color : colors++;
    const segments: GraphSegment[] = [];
    lanes.forEach((entry, index) => {
      if (entry) segments.push({ from: index, to: entry.id === id ? lane : index, upper: true, color: entry.color });
    });
    for (const index of waiting) lanes[index] = null;
    lanes[lane] = parents[0] ? { id: parents[0], color } : null;
    const merged = new Map<number, number>();
    const opened = new Set<number>();
    for (const parent of parents.slice(1)) {
      let index = lanes.findIndex((entry) => entry?.id === parent);
      if (index < 0) {
        index = free();
        lanes[index] = { id: parent, color: colors++ };
        opened.add(index);
      }
      merged.set(index, lanes[index]!.color);
    }
    // A lane a merge opens here starts at the dot; every other lane runs on through the lower half.
    lanes.forEach((entry, index) => {
      if (entry && !opened.has(index)) segments.push({ from: index, to: index, upper: false, color: entry.color });
    });
    for (const [index, laneColor] of merged) segments.push({ from: lane, to: index, upper: false, color: laneColor });
    while (lanes.length && lanes.at(-1) === null) lanes.pop();
    const width = Math.max(lane, ...segments.flatMap((segment) => [segment.from, segment.to])) + 1;
    return { lane, color, segments, width };
  });
}
