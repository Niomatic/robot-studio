import type { Mark, Stroke } from './types';

/**
 * Marks as a DXF file of the oldest common kind (R12, plain ASCII), which every CAM and
 * laser program reads: lines, circles, arcs and polylines on a layer per kind of line,
 * text and filled arrowheads. Used for a whole sheet (mm on paper) and for the outline a
 * laser cuts (mm of the part, 1 : 1).
 */

type Layers = Record<Stroke | 'text', string>;

export const SHEET_LAYERS: Layers = { visible: 'VISIBLE', hidden: 'HIDDEN', centre: 'CENTRE', thin: 'DIMENSION', frame: 'FRAME', text: 'TEXT' };

/** Layer → [colour number, line type]. Colours are AutoCAD's index: 7 black/white, 8 grey, 1 red, 5 blue. */
const LOOK: Record<string, [number, string]> = { VISIBLE: [7, 'CONTINUOUS'], HIDDEN: [8, 'HIDDEN'], CENTRE: [1, 'CENTER'], DIMENSION: [5, 'CONTINUOUS'], FRAME: [7, 'CONTINUOUS'], TEXT: [7, 'CONTINUOUS'], CUT: [7, 'CONTINUOUS'] };

const n = (value: number): string => String(Math.round(value * 1e4) / 1e4);

/** R12 text is ASCII: the signs a drawing needs have codes of their own, the rest is spelled out. */
const dxfText = (text: string): string =>
  text.replace(/Ø/g, '%%c').replace(/±/g, '%%p').replace(/°/g, '%%d').replace(/[−–—]/g, '-').replace(/×/g, 'x').replace(/…/g, '...').replace(/µ/g, 'u').replace(/[^\x20-\x7e]/g, '?');

export function marksDxf(marks: Mark[], layers: Layers = SHEET_LAYERS): string {
  const out: (string | number)[] = [];
  const add = (...pairs: (string | number)[]) => out.push(...pairs);
  const names = [...new Set(Object.values(layers))];
  add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 0, 'ENDSEC');
  add(0, 'SECTION', 2, 'TABLES');
  add(0, 'TABLE', 2, 'LTYPE', 70, 3);
  add(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0);
  add(0, 'LTYPE', 2, 'HIDDEN', 70, 0, 3, 'Hidden', 72, 65, 73, 2, 40, 4.5, 49, 3, 49, -1.5);
  add(0, 'LTYPE', 2, 'CENTER', 70, 0, 3, 'Centre', 72, 65, 73, 4, 40, 12, 49, 8, 49, -1.5, 49, 1, 49, -1.5);
  add(0, 'ENDTAB', 0, 'TABLE', 2, 'LAYER', 70, names.length);
  for (const name of names) add(0, 'LAYER', 2, name, 70, 0, 62, LOOK[name]?.[0] ?? 7, 6, LOOK[name]?.[1] ?? 'CONTINUOUS');
  add(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  for (const m of marks) {
    if (m.kind === 'line') add(0, 'LINE', 8, layers[m.stroke], 10, n(m.a[0]), 20, n(m.a[1]), 11, n(m.b[0]), 21, n(m.b[1]));
    else if (m.kind === 'arc' && m.to - m.from >= 360) add(0, 'CIRCLE', 8, layers[m.stroke], 10, n(m.c[0]), 20, n(m.c[1]), 40, n(m.r));
    else if (m.kind === 'arc') add(0, 'ARC', 8, layers[m.stroke], 10, n(m.c[0]), 20, n(m.c[1]), 40, n(m.r), 50, n(m.from), 51, n(m.to % 360));
    else if (m.kind === 'poly') {
      add(0, 'POLYLINE', 8, layers[m.stroke], 66, 1, 70, 0);
      for (const p of m.points) add(0, 'VERTEX', 8, layers[m.stroke], 10, n(p[0]), 20, n(p[1]));
      add(0, 'SEQEND');
    } else if (m.kind === 'fill') {
      // A SOLID takes its third and fourth corner crosswise; a triangle repeats its last.
      const [a, b, c] = m.points;
      add(0, 'SOLID', 8, layers.thin, 10, n(a[0]), 20, n(a[1]), 11, n(b[0]), 21, n(b[1]), 12, n(c[0]), 22, n(c[1]), 13, n(c[0]), 23, n(c[1]));
    } else {
      const align = m.anchor === 'middle' ? 1 : m.anchor === 'end' ? 2 : 0;
      add(0, 'TEXT', 8, layers.text, 10, n(m.at[0]), 20, n(m.at[1]), 40, n(m.size), 1, dxfText(m.text), 50, n(m.turn ?? 0));
      // Centred or right-aligned text is placed by its second point.
      if (align) add(72, align, 11, n(m.at[0]), 21, n(m.at[1]));
    }
  }
  add(0, 'ENDSEC', 0, 'EOF');
  return `${out.join('\n')}\n`;
}
