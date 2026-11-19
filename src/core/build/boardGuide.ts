import { projectForBoard } from '../boards';
import { padPosition } from '../pcb';
import { resolvedFootprint } from '../pcbFootprint';
import { boardShape } from '../pcbOutline';
import type { ModuleLookup, PcbSide, Project, Vec2 } from '../types';
import { MOUNT_LABEL, type BoardPartLine, type BoardPlan, type Mount } from './boards';

/**
 * What goes where on a board, for whoever solders it by hand (brief 214): the board as a map, each side as it is looked
 * at — the bottom seen from below —, every part placed on it with its courtyard, silkscreen and pads, and its
 * designator. The Build place draws it in the board's window, and the build folder writes it as a page of its own
 * (assembly-guide.html) beside the parts list and the positions an assembly house takes.
 */

export interface MapPad {
  at: Vec2;
  size: Vec2;
  shape: 'circle' | 'rect' | 'oval';
  /** Counter-clockwise, as the board's placement turns it. */
  rotation: number;
  drill: number;
  /** Pad 1: how a part is turned the right way. */
  first: boolean;
}

export interface MapPart {
  ref: string;
  moduleId: string;
  side: PcbSide;
  centre: Vec2;
  courtyard: Vec2[];
  silk: Vec2[][];
  pads: MapPad[];
  /** Copper of the board itself — a test pad —: nothing is soldered there. */
  land: boolean;
}

export interface BoardMap {
  width: number;
  height: number;
  outline: Vec2[];
  cutouts: Vec2[][];
  holes: { at: Vec2; diameter: number }[];
  parts: MapPart[];
}

/** One board as the map of its parts, in board millimetres (+Y down, from its top-left corner). */
export function boardMap(project: Project, lookup: ModuleLookup, boardId: string): BoardMap {
  const own = projectForBoard(project, boardId);
  const { pcb } = own;
  const shape = boardShape(pcb);
  const parts: MapPart[] = [];
  for (const part of own.parts) {
    const at = pcb.placements[part.id];
    const def = at && lookup(part.moduleId);
    if (!at || !def) continue;
    const f = resolvedFootprint(def);
    const place = (point: Vec2) => padPosition(at, point);
    parts.push({
      ref: part.id,
      moduleId: part.moduleId,
      side: at.side,
      centre: [at.x, at.y],
      courtyard: f.courtyard.map(place),
      silk: (f.silk ?? []).map((line) => line.map(place)),
      pads: f.pads.map((pad) => ({ at: place(pad.at), size: pad.size, shape: pad.shape, rotation: at.rotation, drill: pad.drill, first: pad.number === '1' })),
      land: !!def.boardLand,
    });
  }
  return { width: pcb.width, height: pcb.height, outline: shape.outer, cutouts: shape.holes, holes: (pcb.holes ?? []).map((h) => ({ at: h.at, diameter: h.diameter })), parts };
}

/** The sides that have something on them, top first. */
export const mapSides = (map: BoardMap): PcbSide[] => (['top', 'bottom'] as PcbSide[]).filter((side) => map.parts.some((p) => p.side === side && !p.land));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const n = (v: number) => +v.toFixed(3);

/**
 * One side of the board as SVG, in millimetres: the board, its holes, and every part of that side — a group with
 * `data-ref`, its courtyard, silkscreen, pads (pad 1 marked) and designator. The bottom is drawn as it is seen from
 * below, mirrored. Only classes, no colours: the page that shows it styles it (bm-board, bm-part, bm-court, bm-silk,
 * bm-pad, bm-first, bm-drill, bm-ref, bm-hole, land).
 */
export function boardMapSvg(map: BoardMap, side: PcbSide): string {
  const from = side === 'bottom';
  const x = (v: number) => (from ? map.width - v : v);
  const pt = ([px, py]: Vec2) => `${n(x(px))},${n(py)}`;
  const ring = (points: Vec2[]) => `M${points.map(pt).join('L')}Z`;
  const margin = Math.max(2, Math.min(map.width, map.height) * 0.04);
  const out: string[] = [`<svg class="bm" data-side="${side}" viewBox="${n(-margin)} ${n(-margin)} ${n(map.width + 2 * margin)} ${n(map.height + 2 * margin)}" xmlns="http://www.w3.org/2000/svg">`];
  out.push(`<path class="bm-board" fill-rule="evenodd" d="${ring(map.outline)}${map.cutouts.map(ring).join('')}"/>`);
  for (const hole of map.holes) out.push(`<circle class="bm-hole" cx="${n(x(hole.at[0]))}" cy="${n(hole.at[1])}" r="${n(hole.diameter / 2)}"/>`);
  for (const part of map.parts.filter((p) => p.side === side)) {
    out.push(`<g class="bm-part${part.land ? ' land' : ''}" data-ref="${esc(part.ref)}">`);
    out.push(`<path class="bm-court" d="${ring(part.courtyard)}"/>`);
    for (const line of part.silk) if (line.length > 1) out.push(`<polyline class="bm-silk" points="${line.map(pt).join(' ')}"/>`);
    for (const pad of part.pads) {
      const [cx, cy] = [n(x(pad.at[0])), n(pad.at[1])];
      const turn = from ? pad.rotation : -pad.rotation;
      const cls = `bm-pad${pad.first ? ' bm-first' : ''}`;
      const [w, h] = pad.size;
      out.push(
        pad.shape === 'circle'
          ? `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${n(w / 2)}"/>`
          : `<rect class="${cls}" x="${n(cx - w / 2)}" y="${n(cy - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${pad.shape === 'oval' ? n(Math.min(w, h) / 2) : 0}" transform="rotate(${n(turn)} ${cx} ${cy})"/>`,
      );
      if (pad.drill > 0) out.push(`<circle class="bm-drill" cx="${cx}" cy="${cy}" r="${n(pad.drill / 2)}"/>`);
    }
    const xs = part.courtyard.map(([px]) => px), ys = part.courtyard.map(([, py]) => py);
    const size = Math.max(0.7, Math.min(2.6, Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.32));
    out.push(`<text class="bm-ref" x="${n(x(part.centre[0]))}" y="${n(part.centre[1])}" font-size="${n(size)}" text-anchor="middle" dominant-baseline="central">${esc(part.ref)}</text>`);
    out.push('</g>');
  }
  out.push('</svg>');
  return out.join('');
}

/** The order a board is soldered in: the lowest parts first, so the board lies flat on the bench while they go on. */
export const SOLDER_ORDER: Mount[] = ['smd', 'tht', 'module'];
export const SOLDER_HOW: Record<Mount, string> = {
  smd: 'Paste and reflow, or a fine iron: these lie flattest, so they go on first.',
  tht: 'Leads through the holes, soldered from the other side, the lowest first.',
  module: 'Bought modules seated on their headers: solder the headers, then seat the modules once the board is checked.',
};

/** The lines of a board in the order they are soldered, each kind of mounting as one group. */
export function solderGroups(board: BoardPlan): { mount: Mount; lines: BoardPartLine[] }[] {
  return SOLDER_ORDER.map((mount) => ({ mount, lines: board.parts.filter((p) => p.mount === mount) })).filter((g) => g.lines.length);
}

const GUIDE_CSS = `
:root{--ink:#1d2330;--mute:#667085;--line:#d9dee7;--accent:#2563eb;--lit:#f59e0b;--ok:#16a34a;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink)}
body{margin:0;background:#f5f6f8}
header{padding:22px 28px 14px;background:#fff;border-bottom:1px solid var(--line)}
h1{margin:0 0 4px;font-size:20px}header p{margin:0;color:var(--mute);font-size:13px}
main{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(320px,1fr);gap:20px;padding:20px 28px}
.views{display:flex;flex-direction:column;gap:14px}
figure{margin:0;background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 12px}
figcaption{font-size:12px;font-weight:650;color:var(--mute);margin-bottom:6px;text-transform:uppercase;letter-spacing:.04em}
.bm{width:100%;height:auto;display:block}
.bm-board{fill:#1f6f4a;stroke:#0e3a26;stroke-width:.3}.bm-hole{fill:#f5f6f8;stroke:#0e3a26;stroke-width:.2}
.bm-court{fill:rgba(255,255,255,.06);stroke:rgba(255,255,255,.35);stroke-width:.15;stroke-dasharray:.6 .4}
.bm-silk{fill:none;stroke:#f3f4f6;stroke-width:.15}.bm-pad{fill:#d6b25e}.bm-first{stroke:#fff;stroke-width:.18}.bm-drill{fill:#1d2330}
.bm-ref{fill:#fff;font-weight:700;pointer-events:none;paint-order:stroke;stroke:#0e3a26;stroke-width:.25}
.bm-part{cursor:pointer}.bm-part.land{opacity:.55}
.bm-part.lit .bm-court{fill:rgba(245,158,11,.55);stroke:#fff;stroke-width:.35;stroke-dasharray:none}
.bm-part.done .bm-court{fill:rgba(22,163,74,.45)}
.list{background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 0;align-self:start}
.group{padding:10px 16px 4px;font-size:12px;color:var(--mute)}.group b{display:block;color:var(--ink);font-size:13px}
table{width:100%;border-collapse:collapse;font-size:13px}td{padding:7px 10px;border-top:1px solid var(--line);vertical-align:top}
tr.line{cursor:pointer}tr.line:hover,tr.line.lit{background:#fff7e6}tr.line.done td{color:var(--mute);text-decoration:line-through}
td.q{width:36px;text-align:right;font-weight:700}td.refs{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:var(--mute)}
.note{margin:12px 16px;font-size:12px;color:var(--mute)}
@media print{main{grid-template-columns:1fr}body{background:#fff}tr.line.lit{background:none}}
`;

const GUIDE_JS = `
const lines=[...document.querySelectorAll('tr.line')],parts=[...document.querySelectorAll('.bm-part')];
const refs=(r)=>r.dataset.refs.split(' ');let held=null;
const light=(set)=>{parts.forEach(p=>p.classList.toggle('lit',set.has(p.dataset.ref)));lines.forEach(l=>l.classList.toggle('lit',refs(l).some(r=>set.has(r))))};
const rest=()=>light(new Set(held?refs(held):[]));
lines.forEach(l=>{l.onmouseenter=()=>light(new Set(refs(l)));l.onmouseleave=rest;l.onclick=(e)=>{if(e.target.type==='checkbox')return;held=held===l?null:l;rest()};
const box=l.querySelector('input');box.onchange=()=>{l.classList.toggle('done',box.checked);parts.forEach(p=>{if(refs(l).includes(p.dataset.ref))p.classList.toggle('done',box.checked)})}});
parts.forEach(p=>{p.onmouseenter=()=>{const l=lines.find(l=>refs(l).includes(p.dataset.ref));light(new Set(l?refs(l):[p.dataset.ref]));if(l)l.scrollIntoView({block:'nearest'})};p.onmouseleave=rest});
`;

/**
 * What goes where, as a page of its own (assembly-guide.html): both sides of the board, and the parts in the order
 * they are soldered — a line lights its places on the board, a part on the board lights its line, a box ticks it off.
 * Plain HTML, nothing loaded from anywhere: it opens in any browser and prints.
 */
export function boardGuideHtml(robot: string, board: BoardPlan, map: BoardMap, date: string): string {
  const f = board.facts;
  const sides = mapSides(map);
  const lands = map.parts.filter((p) => p.land).map((p) => p.ref);
  const views = sides.map((side) => `<figure><figcaption>${side === 'top' ? 'Top side — as you look at it' : 'Bottom side — seen from below'}</figcaption>${boardMapSvg(map, side)}</figure>`).join('');
  const groups = solderGroups(board)
    .map(({ mount, lines }, i) => {
      const rows = lines.map((l) => `<tr class="line" data-refs="${esc(l.refs.join(' '))}"><td><input type="checkbox" aria-label="Soldered"></td><td class="q">${l.quantity}×</td><td>${esc(l.name)}<br><span class="refs">${esc(l.refs.join(', '))}</span></td><td>${l.side}</td></tr>`).join('');
      return `<div class="group"><b>${i + 1}. ${MOUNT_LABEL[mount]}</b>${SOLDER_HOW[mount]}</div><table>${rows}</table>`;
    })
    .join('');
  const facts = f ? `${f.width} × ${f.height} mm · ${f.layers} ${f.layers === 1 ? 'layer' : 'layers'} · ${board.parts.reduce((s, p) => s + p.quantity, 0)} parts to solder` : 'Nothing is placed on it yet';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(board.name)} — what goes where</title><style>${GUIDE_CSS}</style></head>
<body><header><h1>${esc(board.name)} — what goes where</h1><p>${esc(robot)} · ${esc(board.id)} · ${facts} · written by Robot Studio on ${date}. Point at a line to see where its parts go; click it to keep it lit; tick it once it is soldered.</p></header>
<main><div class="views">${views}</div><div class="list">${groups}${lands.length ? `<p class="note">${esc(lands.join(', '))} ${lands.length === 1 ? 'is a test pad' : 'are test pads'} of the board itself: nothing is soldered there.</p>` : ''}<p class="note">Pad 1 of each part is ringed white. The parts list and the positions an assembly house takes are bom.csv and positions.csv beside this page.</p></div></main>
<script>${GUIDE_JS}</script></body></html>
`;
}
