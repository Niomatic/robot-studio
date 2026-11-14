/**
 * How wide a line of text is on a sheet, so that it can be centred, kept inside a cell and
 * kept clear of its neighbours without a font engine. The widths are Helvetica's (Adobe's
 * font metrics, thousandths of the text height), which is what the PDF is set in and what
 * the SVG asks for first.
 */

/** Characters 32 … 126. */
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const OTHER: Record<string, number> = { 'Ø': 778, '±': 584, '°': 400, '×': 584, 'µ': 556, '−': 584, '–': 556, '…': 1000 };

/** Bold runs about a twentieth wider. shortcut: one factor instead of the bold font's own table; use the table if bold text is ever set tight against a border. */
const BOLD = 1.05;

export function textWidth(text: string, size: number, bold = false): number {
  let units = 0;
  for (const ch of text) units += OTHER[ch] ?? WIDTHS[ch.charCodeAt(0) - 32] ?? 556;
  return (units / 1000) * size * (bold ? BOLD : 1);
}

/** The text cut to fit `width`, ending in "…" when something had to go. */
export function fitText(text: string, width: number, size: number, bold = false): string {
  if (textWidth(text, size, bold) <= width) return text;
  let cut = text;
  while (cut.length > 1 && textWidth(`${cut}…`, size, bold) > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** The text broken into lines no wider than `width`, at spaces. */
export function wrapText(text: string, width: number, size: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}
