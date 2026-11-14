import type { Vec2 } from '../types';
import { STROKES } from './svg';
import { textWidth } from './text';
import type { Mark, Sheet } from './types';

/**
 * A sheet as a one-page PDF: lines, arcs as Bézier curves and text in Helvetica, one of
 * the fonts every PDF reader carries, so nothing is embedded. The file is plain ASCII —
 * the few letters beyond it are written as octal codes of the WinAnsi encoding.
 */

const MM = 72 / 25.4;
const n = (value: number): string => String(Math.round(value * 1000) / 1000);

/** Characters Helvetica's WinAnsi encoding has under another number than Unicode gives them. */
const WIN_ANSI: Record<string, number> = { '−': 0x96, '–': 0x96, '—': 0x97, '…': 0x85, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '•': 0x95 };

function pdfText(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = WIN_ANSI[ch] ?? ch.charCodeAt(0);
    if (code > 255) out += '?';
    else if (code > 126 || code < 32) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += '()\\'.includes(ch) ? `\\${ch}` : ch;
  }
  return out;
}

/** An arc as cubic Béziers of a quarter turn at most. */
function arcPath(c: Vec2, r: number, from: number, to: number): string {
  const pieces = Math.max(1, Math.ceil((to - from) / 90));
  const step = (((to - from) / pieces) * Math.PI) / 180;
  const k = (4 / 3) * Math.tan(step / 4);
  const at = (a: number, dx = 0, dy = 0) => `${n(c[0] + r * (Math.cos(a) + dx))} ${n(c[1] + r * (Math.sin(a) + dy))}`;
  let a = (from * Math.PI) / 180;
  let path = `${at(a)} m`;
  for (let i = 0; i < pieces; i++, a += step) {
    const b = a + step;
    path += ` ${at(a, -k * Math.sin(a), k * Math.cos(a))} ${at(b, k * Math.sin(b), -k * Math.cos(b))} ${at(b)} c`;
  }
  return path;
}

function content(sheet: Sheet): string {
  const out: string[] = [`${n(MM)} 0 0 ${n(MM)} 0 0 cm`, '1 J 1 j'];
  for (const [stroke, { width, dash }] of Object.entries(STROKES)) {
    const marks = sheet.marks.filter((m) => 'stroke' in m && m.stroke === stroke);
    if (!marks.length) continue;
    out.push(`${width} w [${(dash ?? []).join(' ')}] 0 d`);
    for (const m of marks) {
      if (m.kind === 'line') out.push(`${n(m.a[0])} ${n(m.a[1])} m ${n(m.b[0])} ${n(m.b[1])} l S`);
      else if (m.kind === 'poly') out.push(`${m.points.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ')} S`);
      else if (m.kind === 'arc') out.push(`${arcPath(m.c, m.r, m.from, m.to)} S`);
    }
  }
  for (const m of sheet.marks) if (m.kind === 'fill') out.push(`${m.points.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ')} f`);
  for (const m of sheet.marks) {
    if (m.kind !== 'text') continue;
    const turn = ((m.turn ?? 0) * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    // PDF has no anchor: the text is moved back along its own direction by what it measures.
    const back = m.anchor ? textWidth(m.text, m.size, m.bold) * (m.anchor === 'middle' ? 0.5 : 1) : 0;
    out.push(`BT /${m.bold ? 'F2' : 'F1'} ${n(m.size)} Tf ${n(cos)} ${n(sin)} ${n(-sin)} ${n(cos)} ${n(m.at[0] - back * cos)} ${n(m.at[1] - back * sin)} Tm (${pdfText(m.text)}) Tj ET`);
  }
  return out.join('\n');
}

export function sheetPdf(sheet: Sheet, title: string): Uint8Array {
  const stream = content(sheet);
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(sheet.width * MM)} ${n(sheet.height * MM)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    font('Helvetica'),
    font('Helvetica-Bold'),
    `<< /Title (${pdfText(title)}) /Creator (Robot Studio) >>`,
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Every character is ASCII by now, so characters and bytes are the same count — which the offsets above rely on.
  return Uint8Array.from(file, (ch) => ch.charCodeAt(0));
}
