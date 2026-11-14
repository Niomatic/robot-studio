import type { Vec2 } from '../types';
import type { Mark, Sheet, Stroke } from './types';

/**
 * A sheet as SVG, in millimetres. Every line takes the current text colour and the paper
 * is one rectangle of class "paper", both given as plain attributes: opened by itself the
 * sheet is black on white, and a page that shows it inline can restyle both with CSS.
 */

/** Line widths in mm and dash patterns (ISO 128). */
export const STROKES: Record<Stroke, { width: number; dash?: number[] }> = {
  visible: { width: 0.5 },
  hidden: { width: 0.25, dash: [3, 1.5] },
  centre: { width: 0.18, dash: [8, 1.5, 1, 1.5] },
  thin: { width: 0.18 },
  frame: { width: 0.5 },
};

const n = (value: number): string => String(Math.round(value * 1000) / 1000);
const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sheetSvg(sheet: Sheet): string {
  // SVG counts y downward from the top.
  const at = (p: Vec2): string => `${n(p[0])} ${n(sheet.height - p[1])}`;
  const around = (c: Vec2, r: number, degrees: number): Vec2 => [c[0] + r * Math.cos((degrees * Math.PI) / 180), c[1] + r * Math.sin((degrees * Math.PI) / 180)];
  const shape = (m: Exclude<Mark, { kind: 'text' | 'fill' }>): string => {
    if (m.kind === 'line') return `<path d="M${at(m.a)}L${at(m.b)}"/>`;
    if (m.kind === 'poly') return `<path d="M${m.points.map(at).join('L')}"/>`;
    if (m.to - m.from >= 360) return `<circle cx="${n(m.c[0])}" cy="${n(sheet.height - m.c[1])}" r="${n(m.r)}"/>`;
    // Counter-clockwise on the sheet is the direction SVG calls sweep 0, once y is turned over.
    return `<path d="M${at(around(m.c, m.r, m.from))}A${n(m.r)} ${n(m.r)} 0 ${m.to - m.from > 180 ? 1 : 0} 0 ${at(around(m.c, m.r, m.to))}"/>`;
  };
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}mm" height="${sheet.height}mm" viewBox="0 0 ${sheet.width} ${sheet.height}" color="#000">`,
    `<rect class="paper" width="${sheet.width}" height="${sheet.height}" fill="#fff"/>`,
  ];
  for (const [stroke, { width, dash }] of Object.entries(STROKES) as [Stroke, (typeof STROKES)[Stroke]][]) {
    const marks = sheet.marks.filter((m): m is Exclude<Mark, { kind: 'text' | 'fill' }> => 'stroke' in m && m.stroke === stroke);
    if (marks.length) out.push(`<g class="${stroke}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash.join(' ')}"` : ''}>${marks.map(shape).join('')}</g>`);
  }
  out.push(`<g fill="currentColor" stroke="none">${sheet.marks.filter((m) => m.kind === 'fill').map((m) => `<path d="M${m.points.map(at).join('L')}Z"/>`).join('')}</g>`);
  out.push('<g fill="currentColor" stroke="none" font-family="Helvetica, Arial, sans-serif">');
  for (const m of sheet.marks) {
    if (m.kind !== 'text') continue;
    const [x, y] = [n(m.at[0]), n(sheet.height - m.at[1])];
    out.push(`<text x="${x}" y="${y}" font-size="${n(m.size)}"${m.anchor ? ` text-anchor="${m.anchor}"` : ''}${m.bold ? ' font-weight="700"' : ''}${m.turn ? ` transform="rotate(${n(-m.turn)} ${x} ${y})"` : ''}>${escape(m.text)}</text>`);
  }
  out.push('</g>', '</svg>');
  return out.join('\n');
}
