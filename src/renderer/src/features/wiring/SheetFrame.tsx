import { frameGeometry, SHEET_MM, type SchematicFrame, type SchematicTitleBlock } from '@core/schematicFrame';

/** One line of the title block: a small label above its value. */
function Cell({ x, y, width, label, value, big }: { x: number; y: number; width: number; label: string; value: string; big?: boolean }) {
  const size = big ? 30 : 19;
  return <g>
    <text className="sheet-title-label" x={x + 10} y={y + 17}>{label}</text>
    <text className={`sheet-title-value${big ? ' big' : ''}`} x={x + 10} y={y + 20 + size} fontSize={size} textLength={value.length * size * .58 > width - 20 ? width - 20 : undefined} lengthAdjust="spacingAndGlyphs">{value}</text>
  </g>;
}

/**
 * A page's drawing frame (brief 166, S2): the paper's edge, the border with its zones — numbers across, letters down — and
 * the title block at the bottom right: the robot and the page, the board and the page's number, revision, date, company and
 * who drew it. It takes no clicks: the sheet under it is worked on as before.
 */
export function SheetFrame({ frame, title, page, board, edited, block }: { frame: SchematicFrame; title: string; page: string; board: string; edited?: string; block?: SchematicTitleBlock }) {
  const g = frameGeometry(frame);
  const t = g.title, w = t.x1 - t.x0, h = t.y1 - t.y0, row = h / 3;
  const date = edited ? edited.slice(0, 10) : '—';
  const [paperW, paperH] = [(g.outer.x1 - g.outer.x0) * SHEET_MM, (g.outer.y1 - g.outer.y0) * SHEET_MM].map(Math.round);
  return <g className="sheet-frame" aria-hidden="true">
    <rect className="sheet-frame-paper" x={g.outer.x0} y={g.outer.y0} width={g.outer.x1 - g.outer.x0} height={g.outer.y1 - g.outer.y0} />
    <rect className="sheet-frame-border" x={g.inner.x0} y={g.inner.y0} width={g.inner.x1 - g.inner.x0} height={g.inner.y1 - g.inner.y0} />
    {g.ticksX.map((x) => <g key={`x${x}`}><path d={`M${x},${g.outer.y0}V${g.inner.y0}M${x},${g.inner.y1}V${g.outer.y1}`} /></g>)}
    {g.ticksY.map((y) => <g key={`y${y}`}><path d={`M${g.outer.x0},${y}H${g.inner.x0}M${g.inner.x1},${y}H${g.outer.x1}`} /></g>)}
    {g.columns.map((column) => <g key={`c${column.label}`}><text className="sheet-frame-zone" x={column.x} y={(g.outer.y0 + g.inner.y0) / 2 + 9}>{column.label}</text><text className="sheet-frame-zone" x={column.x} y={(g.inner.y1 + g.outer.y1) / 2 + 9}>{column.label}</text></g>)}
    {g.rows.map((r) => <g key={`r${r.label}`}><text className="sheet-frame-zone" x={(g.outer.x0 + g.inner.x0) / 2} y={r.y + 9}>{r.label}</text><text className="sheet-frame-zone" x={(g.inner.x1 + g.outer.x1) / 2} y={r.y + 9}>{r.label}</text></g>)}
    <g className="sheet-title">
      <rect x={t.x0} y={t.y0} width={w} height={h} />
      <path d={`M${t.x0},${t.y0 + row}H${t.x1}M${t.x0},${t.y0 + 2 * row}H${t.x1}M${t.x0 + w * .55},${t.y0 + row}V${t.y1}M${t.x0 + w * .78},${t.y0 + row}V${t.y1}`} />
      <Cell x={t.x0} y={t.y0} width={w} label="Title" value={title} big />
      <Cell x={t.x0} y={t.y0 + row} width={w * .55} label="Board" value={board} />
      <Cell x={t.x0 + w * .55} y={t.y0 + row} width={w * .23} label="Page" value={page} />
      <Cell x={t.x0 + w * .78} y={t.y0 + row} width={w * .22} label="Revision" value={block?.revision ?? '—'} />
      <Cell x={t.x0} y={t.y0 + 2 * row} width={w * .55} label="Company · drawn by" value={[block?.company, block?.drawnBy].filter(Boolean).join(' · ') || '—'} />
      <Cell x={t.x0 + w * .55} y={t.y0 + 2 * row} width={w * .23} label="Date" value={date} />
      <Cell x={t.x0 + w * .78} y={t.y0 + 2 * row} width={w * .22} label="Paper" value={`${frame.paper}${frame.portrait ? ' upright' : ''} · ${paperW}×${paperH}`} />
    </g>
  </g>;
}
