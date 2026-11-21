import type { AnnotationTarget } from '@core/annotations';

/**
 * What lights up purple in a flat place while annotating (brief 209): for an element under the pointer, the thing a click there
 * would pick, as each place draws it — a box round what is boxy (a symbol, a footprint, a via, a line of code, a row), the very
 * shape of what is not (a track, a connection's wires).
 */
export type Halo = { box: DOMRect } | { shapes: SVGGraphicsElement[] };

const inPlace = (el: Element): boolean => !!el.closest('.stage .workspace');
const esc = (s: string): string => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s.replace(/["\\]/g, '\\$&'));
const boxOf = (el: Element | null | undefined): Halo | null => (el ? { box: el.getBoundingClientRect() } : null);

/** A footprint by its part: the body drawn on the board. */
const footprint = (id: string): Halo | null => boxOf(document.querySelector(`.stage g.fp[data-footprint="${esc(id)}"] .fp-body`) ?? document.querySelector(`.stage g.fp[data-footprint="${esc(id)}"]`));
/** A track by its id: its own line. */
const track = (id: string): Halo | null => {
  const trace = document.querySelector(`.stage [data-track-hit="${esc(id)}"]`)?.parentElement?.querySelector<SVGGraphicsElement>('polyline.trace');
  return trace ? { shapes: [trace] } : null;
};
/** A connection's wires on a sheet. */
const wires = (group: Element): Halo | null => {
  const paths = [...group.querySelectorAll<SVGGraphicsElement>('path.wire')];
  return paths.length ? { shapes: paths } : boxOf(group);
};

/** The line of a code editor at a height on screen, as wide as the editor shows it. */
function codeLine(el: Element, y: number): Halo | null {
  const editor = el.closest('.monaco-editor');
  if (!editor || !el.closest('.lines-content, .view-lines, .margin')) return null;
  const line = [...editor.querySelectorAll('.view-line')].find((item) => { const r = item.getBoundingClientRect(); return y >= r.top && y < r.bottom; });
  if (!line) return null;
  const r = line.getBoundingClientRect(), area = (editor.querySelector('.overflow-guard') ?? editor).getBoundingClientRect();
  return { box: new DOMRect(area.left, r.top, area.width, r.height) };
}

/** The rules, in turn: the first that knows the element says what lights. */
const RULES: ((el: Element, y: number) => Halo | null)[] = [
  (el) => { const id = el.closest('[data-track-hit]')?.getAttribute('data-track-hit'); return id ? track(id) : null; },
  (el) => { const via = el.closest('[data-via]'); return via ? boxOf(via.querySelector('.via-ring') ?? via) : null; },
  (el) => { const id = el.closest('[data-footprint]')?.getAttribute('data-footprint'); return id ? footprint(id) : null; },
  (el) => { const sym = el.closest('g.sym[data-part-id]'); return sym ? boxOf(sym.querySelector('.schematic-symbol-hit') ?? sym) : null; },
  (el) => { const net = el.closest('svg g[data-net-id]'); return net && net.querySelector('path.wire') ? wires(net) : null; },
  codeLine,
  (el) => boxOf(el.closest('.tree-item, .ide-row, .schematic-tree-row, [role="treeitem"], [data-annotatable]')),
];

/** What a click on this element would pick, lit; null where nothing of it would be. */
export function haloAt(el: Element | null, y: number): Halo | null {
  if (!el || !inPlace(el) || el.closest('.annotate-ui, .workspace-dock, [role="dialog"], [role="menu"], .ctx-menu, canvas')) return null;
  for (const rule of RULES) {
    const halo = rule(el, y);
    if (halo) return halo;
  }
  return null;
}

/** What a note's target is drawn as in the place on screen, lit while the note is open. */
export function haloOfTarget(target: AnnotationTarget): Halo | null {
  const id = target.ids?.[0];
  if (!id) return null;
  if (target.kind === 'part') return boxOf(document.querySelector(`.stage g.sym[data-part-id="${esc(id)}"] .schematic-symbol-hit`)) ?? footprint(id);
  if (target.kind === 'net') { const group = document.querySelector(`.stage svg g[data-net-id="${esc(id)}"]`); return group ? wires(group) : null; }
  if (target.kind === 'copper') return track(id) ?? boxOf(document.querySelector(`.stage [data-via="${esc(id)}"] .via-ring`));
  return null;
}

/** Two halos light the same thing at the same place: nothing to draw again. */
export function sameHalo(a: Halo | null, b: Halo | null): boolean {
  if (!a || !b) return a === b;
  if ('box' in a && 'box' in b) return a.box.x === b.box.x && a.box.y === b.box.y && a.box.width === b.box.width && a.box.height === b.box.height;
  if ('shapes' in a && 'shapes' in b) return a.shapes.length === b.shapes.length && a.shapes.every((el, i) => el === b.shapes[i]);
  return false;
}
