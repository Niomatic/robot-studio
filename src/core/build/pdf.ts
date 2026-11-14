/**
 * A document of text and rules as a PDF: A4 pages, Helvetica and Helvetica-Bold (fonts
 * every PDF reader carries, so nothing is embedded), positions in points from the top-left
 * corner. Characters beyond ASCII are written as octal codes of the WinAnsi encoding, so
 * the file is plain ASCII. Written here because it is what a printable list needs and no
 * more — a dependency would be a whole typesetter.
 */

export const A4 = { width: 595.28, height: 841.89 };

export interface PdfText {
  x: number;
  y: number;
  text: string;
  size: number;
  bold?: boolean;
  /** 0–1 grey; 0 is black. */
  grey?: number;
  align?: 'left' | 'right';
}

export interface PdfRule {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
  grey?: number;
}

export interface PdfPage {
  texts: PdfText[];
  rules: PdfRule[];
}

/** Advance widths of ASCII 32–126 in thousandths of the size (the fonts' standard metrics). */
const REGULAR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584]; // prettier-ignore
const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]; // prettier-ignore

/** Characters WinAnsi has under another number than Unicode gives them; Latin-1 (160–255) is the same in both. */
const WIN_ANSI: Record<string, number> = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '−': 0x96, '—': 0x97, '™': 0x99 };
const WIDE: Record<number, number> = { 0x85: 1000, 0x97: 1000, 0x80: 556, 0x96: 556, 0x95: 350, 0xd7: 584, 0xb0: 400, 0xb7: 278, 0xd8: 778 };

const codeOf = (ch: string): number => WIN_ANSI[ch] ?? (ch.charCodeAt(0) <= 255 ? ch.charCodeAt(0) : 63); // "?" for what the font has not

export function textWidth(text: string, size: number, bold = false): number {
  const table = bold ? BOLD : REGULAR;
  let units = 0;
  for (const ch of text) {
    const code = codeOf(ch);
    units += code >= 32 && code <= 126 ? table[code - 32] : (WIDE[code] ?? 556);
  }
  return (units * size) / 1000;
}

/** The text cut to a width, ending in "…" when it had to be cut. */
export function fitText(text: string, width: number, size: number, bold = false): string {
  if (textWidth(text, size, bold) <= width) return text;
  let cut = text;
  while (cut.length > 1 && textWidth(`${cut}…`, size, bold) > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function escape(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = codeOf(ch);
    if (code > 126 || code < 32) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += '()\\'.includes(ch) ? `\\${ch}` : ch;
  }
  return out;
}

const n = (v: number) => String(Math.round(v * 100) / 100);

function content(page: PdfPage): string {
  const H = A4.height;
  const out: string[] = [];
  for (const r of page.rules) out.push(`${n(r.grey ?? 0.8)} G ${n(r.width ?? 0.5)} w ${n(r.x1)} ${n(H - r.y1)} m ${n(r.x2)} ${n(H - r.y2)} l S`);
  for (const t of page.texts) {
    const x = t.align === 'right' ? t.x - textWidth(t.text, t.size, t.bold) : t.x;
    out.push(`BT /${t.bold ? 'F2' : 'F1'} ${n(t.size)} Tf ${n(t.grey ?? 0)} g ${n(x)} ${n(H - t.y)} Td (${escape(t.text)}) Tj ET`);
  }
  return out.join('\n');
}

/** The whole file, as ASCII text: write it with an encoding that keeps each character one byte. */
export function pdfDocument(pages: PdfPage[], title: string): string {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body); // the new length is the object's number: they start at 1
  const catalog = add('');
  const tree = add('');
  const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const info = add(`<< /Title (${escape(title)}) /Producer (Robot Studio) >>`);
  const kids: number[] = [];
  for (const page of pages) {
    const stream = content(page);
    const body = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${body} 0 R >>`));
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let file = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(file.length);
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return file;
}
