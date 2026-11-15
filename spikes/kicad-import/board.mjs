// A typed view on the generic tree (sexpr.mjs): the footprints of a board and their pads where they
// lie on the board. This is the part of an importer that interprets KiCad, so it is checked against
// KiCad's own answer, its IPC-D-356 export (ipcd356.mjs).
import { first, head, lists, number, value, values } from './sexpr.mjs';

const RAD = Math.PI / 180;

/** KiCad turns a point by an angle that is counter-clockwise on a screen whose Y runs down. */
function turn([x, y], degrees) {
  if (!degrees) return [x, y];
  const c = Math.cos(degrees * RAD), s = Math.sin(degrees * RAD);
  return [x * c + y * s, -x * s + y * c];
}

function at(list) {
  const node = first(list, 'at');
  return node ? { x: number(node, 1), y: number(node, 2), angle: node.items.length > 3 ? number(node, 3) : 0 } : { x: 0, y: 0, angle: 0 };
}

function reference(footprint) {
  const property = lists(footprint, 'property').find((p) => value(p.items[1]) === 'Reference');
  if (property) return value(property.items[2]);
  const text = lists(footprint, 'fp_text').find((t) => value(t.items[1]) === 'reference');
  return text ? value(text.items[2]) : '';
}

/** A pad's net: `(net 3 "GND")` before KiCad 10, `(net "GND")` from it. */
function net(pad) {
  const node = first(pad, 'net');
  if (!node) return '';
  return value(node.items[node.items.length - 1]);
}

function drill(pad) {
  const node = first(pad, 'drill');
  if (!node) return 0;
  const parts = values(node).filter((v) => v !== 'oval' && v !== undefined);
  return Number(parts[0] ?? 0);
}

/** The origin a board's drill and IPC-D-356 files are written from (`aux_axis_origin`). */
export function auxOrigin(root) {
  const node = first(first(root.items[0], 'setup') ?? { items: [] }, 'aux_axis_origin');
  return node ? { x: number(node, 1), y: number(node, 2) } : { x: 0, y: 0 };
}

export function footprints(root) {
  const board = root.items[0];
  if (head(board) !== 'kicad_pcb') throw new Error('Not a KiCad board');
  return lists(board, 'footprint').map((footprint) => {
    const place = at(footprint);
    const layer = value(first(footprint, 'layer')?.items[1]) ?? 'F.Cu';
    const pads = lists(footprint, 'pad').map((pad) => {
      const local = at(pad);
      const [dx, dy] = turn([local.x, local.y], place.angle);
      return {
        number: value(pad.items[1]) ?? '', type: value(pad.items[2]), shape: value(pad.items[3]),
        x: place.x + dx, y: place.y + dy, drill: drill(pad), net: net(pad),
        layers: values(first(pad, 'layers') ?? { items: [] }),
      };
    });
    return { ref: reference(footprint), layer, ...place, pads };
  });
}
