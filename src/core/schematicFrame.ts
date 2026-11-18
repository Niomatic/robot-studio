/**
 * A page's drawing frame and the robot's title block (brief 166, S2): the border of a paper size round what the page draws,
 * its zones (1, 2, 3 … across, A, B, C … down) and, at its bottom right, the block that says what the page is — the robot,
 * the board and the page, the page's number, its revision and date, who drew it. Drawing only.
 */

/** Paper sizes in mm, landscape. */
export const PAPERS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] } as const;
export type Paper = keyof typeof PAPERS;
export const PAPER_NAMES = Object.keys(PAPERS) as Paper[];

/** One sheet unit in mm: the grid of 20 is 2.54 mm, as KiCad's 100 mil. */
export const SHEET_MM = 2.54 / 20;
const MARGIN_MM = 10, ZONE_MM = 50;
/** The title block's size in mm, at the frame's bottom right. */
export const TITLE_MM = { width: 180, height: 32 } as const;

export interface SchematicFrame { paper: Paper; portrait?: true; x: number; y: number }
export interface SchematicTitleBlock { company?: string; revision?: string; drawnBy?: string }

const LIMIT = 1e5;
const unit = (mm: number) => mm / SHEET_MM;

/** The frame's outer size in sheet units. */
export function frameSize(frame: Pick<SchematicFrame, 'paper' | 'portrait'>): [number, number] {
  const [w, h] = PAPERS[frame.paper];
  return frame.portrait ? [unit(h), unit(w)] : [unit(w), unit(h)];
}

export interface FrameGeometry {
  outer: { x0: number; y0: number; x1: number; y1: number };
  /** Inside the border: where the drawing goes. */
  inner: { x0: number; y0: number; x1: number; y1: number };
  /** The zone marks: their labels and where each is written, across the top and bottom, down the sides. */
  columns: { label: string; x: number }[];
  rows: { label: string; y: number }[];
  /** Where a column or a row of zones ends, on the border. */
  ticksX: number[]; ticksY: number[];
  title: { x0: number; y0: number; x1: number; y1: number };
}

/** Everything the frame draws, in sheet units. */
export function frameGeometry(frame: SchematicFrame): FrameGeometry {
  const [w, h] = frameSize(frame), m = unit(MARGIN_MM);
  const outer = { x0: frame.x, y0: frame.y, x1: frame.x + w, y1: frame.y + h };
  const inner = { x0: outer.x0 + m, y0: outer.y0 + m, x1: outer.x1 - m, y1: outer.y1 - m };
  const cols = Math.max(1, Math.round((inner.x1 - inner.x0) / unit(ZONE_MM))), rows = Math.max(1, Math.round((inner.y1 - inner.y0) / unit(ZONE_MM)));
  const dx = (inner.x1 - inner.x0) / cols, dy = (inner.y1 - inner.y0) / rows;
  return {
    outer, inner,
    columns: Array.from({ length: cols }, (_, i) => ({ label: String(i + 1), x: inner.x0 + dx * (i + .5) })),
    rows: Array.from({ length: rows }, (_, i) => ({ label: String.fromCharCode(65 + i % 26), y: inner.y0 + dy * (i + .5) })),
    ticksX: Array.from({ length: cols - 1 }, (_, i) => inner.x0 + dx * (i + 1)),
    ticksY: Array.from({ length: rows - 1 }, (_, i) => inner.y0 + dy * (i + 1)),
    title: { x0: inner.x1 - unit(TITLE_MM.width), y0: inner.y1 - unit(TITLE_MM.height), x1: inner.x1, y1: inner.y1 },
  };
}

/**
 * A frame round what a page draws (`box`, sheet units): the smallest landscape paper whose drawing area holds it above the
 * title block, placed so that the drawing sits in its middle, on the grid. A0 when nothing smaller holds it.
 */
export function frameAround(box: { x0: number; y0: number; x1: number; y1: number } | null, paper?: Paper, portrait?: boolean): SchematicFrame {
  const content = box ?? { x0: 0, y0: 0, x1: 0, y1: 0 };
  const fits = (candidate: Paper) => {
    const [w, h] = frameSize({ paper: candidate, ...(portrait ? { portrait: true as const } : {}) }), m = unit(MARGIN_MM);
    return content.x1 - content.x0 <= w - 2 * m && content.y1 - content.y0 <= h - 2 * m - unit(TITLE_MM.height);
  };
  const chosen = paper ?? PAPER_NAMES.find(fits) ?? 'A0';
  const [w, h] = frameSize({ paper: chosen, ...(portrait ? { portrait: true as const } : {}) });
  const snap = (v: number) => Math.round(v / 20) * 20;
  const cx = (content.x0 + content.x1) / 2, cy = (content.y0 + content.y1) / 2 + unit(TITLE_MM.height) / 2;
  return { paper: chosen, ...(portrait ? { portrait: true as const } : {}), x: snap(cx - w / 2), y: snap(cy - h / 2) };
}

/** A frame as it is kept: checked, or an actionable error. */
export function normalizeFrame(raw: unknown, where: string): SchematicFrame | undefined {
  if (raw === undefined || raw === null) return undefined;
  const frame = raw as Partial<SchematicFrame>;
  if (typeof raw !== 'object' || !PAPER_NAMES.includes(frame.paper as Paper)) throw new Error(`The frame of ${where} needs a paper: ${PAPER_NAMES.join(', ')}.`);
  for (const key of ['x', 'y'] as const) if (typeof frame[key] !== 'number' || !Number.isFinite(frame[key]) || Math.abs(frame[key]!) > LIMIT) throw new Error(`The frame of ${where} needs a finite ${key} within ±${LIMIT}.`);
  return { paper: frame.paper as Paper, ...(frame.portrait === true ? { portrait: true as const } : {}), x: Math.round(frame.x! * 10) / 10, y: Math.round(frame.y! * 10) / 10 };
}

/** The title block as it is kept: short texts, empty ones left out; undefined when nothing is said. */
export function normalizeTitleBlock(raw: unknown): SchematicTitleBlock | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('A title block is { company, revision, drawnBy }.');
  const out: SchematicTitleBlock = {};
  for (const key of ['company', 'revision', 'drawnBy'] as const) {
    const value = (raw as Record<string, unknown>)[key];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value !== 'string' || value.length > 80 || /[\u0000-\u001f]/.test(value)) throw new Error(`The title block's ${key} is one line of at most 80 characters.`);
    if (value.trim()) out[key] = value.trim();
  }
  return Object.keys(out).length ? out : undefined;
}
