import { GROUP_INFO } from '../groups';
import type { PartGroup } from '../types';
import { A4, fitText, pdfDocument, type PdfPage } from './pdf';
import { refRanges, type BuildPlan } from './plan';

/**
 * The shopping list (brief 96): what is bought, by the robot's standard groups, and the
 * wire as a cut list — as CSV for a spreadsheet, as a PDF laid out to print, and as a
 * page the window prints.
 */

export interface ShoppingSection {
  title: string;
  group: PartGroup;
  columns: string[];
  rows: string[][];
  pieces: number;
}

const metres = (mm: number) => `${(mm / 1000).toFixed(2)} m`;
const span = (lengths: number[]) => {
  const lo = Math.min(...lengths);
  const hi = Math.max(...lengths);
  return lo === hi ? `${lo} mm` : `${lo} – ${hi} mm`;
};

export function shoppingSections(plan: BuildPlan): ShoppingSection[] {
  const sections: ShoppingSection[] = [];
  for (const line of plan.buy) {
    let section = sections.find((s) => s.group === line.group);
    if (!section) sections.push((section = { title: GROUP_INFO[line.group].label, group: line.group, columns: ['Qty', 'Part', 'Maker · standard', 'Where it goes'], rows: [], pieces: 0 }));
    section.rows.push([String(line.quantity), line.name, [line.manufacturer, line.standard].filter(Boolean).join(' · '), refRanges(line.refs, 26)]);
    section.pieces += line.quantity;
  }
  if (plan.wires.length) {
    sections.push({
      title: 'Wires — cut list',
      group: 'wiring',
      columns: ['Pcs', 'Wire', 'Lengths', 'In all'],
      rows: plan.wires.map((w) => [String(w.lengths_mm.length), w.name, span(w.lengths_mm), metres(w.total_mm)]),
      pieces: plan.wires.reduce((n, w) => n + w.lengths_mm.length, 0),
    });
  }
  return sections;
}

// ───────────── CSV ─────────────

const cell = (value: string | number): string => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Every line with every designator, and each wire's cut lengths. */
export function shoppingCsv(plan: BuildPlan): string {
  const rows: (string | number)[][] = [['Group', 'Quantity', 'Part', 'Maker', 'Standard', 'Cut lengths (mm)', 'Total length (m)', 'Designators', 'Module']];
  for (const l of plan.buy) rows.push([GROUP_INFO[l.group].label, l.quantity, l.name, l.manufacturer ?? '', l.standard ?? '', '', '', l.refs.join(' '), l.moduleId]);
  for (const w of plan.wires) rows.push([GROUP_INFO.wiring.label, w.lengths_mm.length, w.name, '', '', w.lengths_mm.join(' '), (w.total_mm / 1000).toFixed(2), w.refs.join(' '), w.moduleId]);
  return `${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`;
}

// ───────────── PDF ─────────────

const M = 42; // page margin, pt
const COLUMNS = [
  { x: M + 14, w: 30, align: 'right' as const },
  { x: M + 54, w: 230 },
  { x: M + 292, w: 120 },
  { x: M + 420, w: A4.width - M - (M + 420) },
];

/** The list on A4 pages: a box to tick on every line, the groups as headings, page numbers. */
export function shoppingPdf(plan: BuildPlan, date: string): string {
  const pages: PdfPage[] = [];
  let page: PdfPage = { texts: [], rules: [] };
  let y = M;
  const newPage = () => {
    pages.push(page);
    page = { texts: [], rules: [] };
    y = M;
  };
  const room = (h: number) => {
    if (y + h > A4.height - M - 18) newPage();
  };

  page.texts.push({ x: M, y: y + 18, text: 'Shopping list', size: 20, bold: true });
  page.texts.push({ x: M, y: y + 36, text: `${plan.robot} · ${date}`, size: 10, grey: 0.4 });
  y += 58;

  const header = (section: ShoppingSection, more: boolean) => {
    page.texts.push({ x: M, y: y + 12, text: `${section.title}${more ? ' (continued)' : ''}`, size: 12, bold: true });
    page.texts.push({ x: A4.width - M, y: y + 12, text: `${section.pieces} pieces`, size: 9, grey: 0.45, align: 'right' });
    y += 24;
    section.columns.forEach((c, i) => page.texts.push({ x: COLUMNS[i].align === 'right' ? COLUMNS[i].x + COLUMNS[i].w : COLUMNS[i].x, y, text: c.toUpperCase(), size: 7, bold: true, grey: 0.5, align: COLUMNS[i].align }));
    y += 5;
    page.rules.push({ x1: M, y1: y, x2: A4.width - M, y2: y, width: 0.7, grey: 0.55 });
  };

  for (const section of shoppingSections(plan)) {
    room(70);
    header(section, false);
    for (const row of section.rows) {
      if (y + 18 > A4.height - M - 18) {
        newPage();
        header(section, true);
      }
      y += 16;
      // A box to tick when the line is bought.
      const b = { x: M + 1, y: y - 8, s: 7 };
      page.rules.push({ x1: b.x, y1: b.y, x2: b.x + b.s, y2: b.y, grey: 0.4 }, { x1: b.x + b.s, y1: b.y, x2: b.x + b.s, y2: b.y + b.s, grey: 0.4 }, { x1: b.x + b.s, y1: b.y + b.s, x2: b.x, y2: b.y + b.s, grey: 0.4 }, { x1: b.x, y1: b.y + b.s, x2: b.x, y2: b.y, grey: 0.4 });
      row.forEach((text, i) => {
        const col = COLUMNS[i];
        const bold = i === 0 || i === 1;
        page.texts.push({ x: col.align === 'right' ? col.x + col.w : col.x, y, text: fitText(text, col.w, 9, bold), size: 9, bold, grey: i > 1 ? 0.3 : 0, align: col.align });
      });
      y += 5;
      page.rules.push({ x1: M, y1: y, x2: A4.width - M, y2: y, width: 0.4, grey: 0.85 });
    }
    y += 18;
  }
  pages.push(page);
  pages.forEach((p, i) => p.texts.push({ x: A4.width - M, y: A4.height - M + 8, text: `Robot Studio · ${plan.robot} · page ${i + 1} of ${pages.length}`, size: 7.5, grey: 0.55, align: 'right' }));
  return pdfDocument(pages, `Shopping list — ${plan.robot}`);
}

// ───────────── a page to print from the window ─────────────

const html = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function shoppingHtml(plan: BuildPlan, date: string): string {
  const sections = shoppingSections(plan)
    .map(
      (s) => `<h2>${html(s.title)}<small>${s.pieces} pieces</small></h2><table><tr><th></th>${s.columns.map((c, i) => `<th${i === 0 ? ' class="n"' : ''}>${html(c)}</th>`).join('')}</tr>${s.rows
        .map((r) => `<tr><td class="box"><span></span></td>${r.map((c, i) => `<td${i === 0 ? ' class="n"' : i === 1 ? ' class="b"' : ''}>${html(c)}</td>`).join('')}</tr>`)
        .join('')}</table>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Shopping list — ${html(plan.robot)}</title><style>
@page{size:A4;margin:15mm}body{font:10pt/1.35 'Segoe UI',Helvetica,Arial,sans-serif;color:#111;margin:0}
h1{font-size:20pt;margin:0}.sub{color:#666;margin:2px 0 14px}h2{font-size:12pt;margin:16px 0 4px;display:flex;justify-content:space-between;break-after:avoid}
h2 small{font-weight:400;color:#777;font-size:9pt}table{width:100%;border-collapse:collapse}th{font-size:7pt;text-transform:uppercase;letter-spacing:.06em;color:#777;text-align:left;border-bottom:1px solid #888;padding:3px 6px}
td{border-bottom:1px solid #ddd;padding:4px 6px;vertical-align:top}tr{break-inside:avoid}.n{text-align:right;font-weight:700;width:30px}.b{font-weight:600}
.box{width:12px}.box span{display:inline-block;width:8px;height:8px;border:1px solid #666}
</style></head><body><h1>Shopping list</h1><div class="sub">${html(plan.robot)} · ${html(date)}</div>${sections}</body></html>`;
}
