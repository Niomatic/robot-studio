import { createHash } from 'node:crypto';
import { kicadBusLabel, type BusEntry, type SchematicBus } from '@core/schematicBuses';
import type { Project } from '@core/types';

const mm = (value: number) => Math.round(value * 1000) / 1000;
const quoted = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** A UUID that stays the same for the same item, so a KiCad diff of two exports shows what changed. */
function uuidOf(key: string): string {
  const hex = createHash('sha1').update(`robot-studio-bus:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${(8 | parseInt(hex[16], 16) & 3).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * A page's buses as KiCad holds them (brief 166, S3b): each stretch of a bus a `bus`, each member's entry a `bus_entry` from
 * the end of its wire to the bus, and a group bus label NAME{A B C} on the bus's first point, which tells KiCad its members.
 * Only the entries of members drawn to it are written (a member with pins on other pages keeps its labels instead).
 * `toKicad` places a point of the sheet on the KiCad page (mm).
 */
export function busItems(project: Project, buses: readonly SchematicBus[], entries: Map<string, BusEntry[]>, key: string, toKicad: (x: number, y: number) => [number, number]): string[] {
  const items: string[] = [];
  const xy = (x: number, y: number) => { const [kx, ky] = toKicad(x, y); return `(xy ${mm(kx)} ${mm(ky)})`; };
  for (const bus of buses) {
    bus.points.slice(1).forEach(([x, y], i) => {
      const [px, py] = bus.points[i];
      items.push(`(bus (pts ${xy(px, py)} ${xy(x, y)}) (stroke (width 0) (type default)) (uuid "${uuidOf(`${key}/${bus.id}/${i}`)}"))`);
    });
    for (const id of bus.nets) for (const [i, entry] of (entries.get(id) ?? []).entries()) {
      const [ax, ay] = toKicad(entry.at.x, entry.at.y), [bx, by] = toKicad(entry.on.x, entry.on.y);
      items.push(`(bus_entry (at ${mm(ax)} ${mm(ay)}) (size ${mm(bx - ax)} ${mm(by - ay)}) (stroke (width 0) (type default)) (uuid "${uuidOf(`${key}/${bus.id}/${id}/${i}`)}"))`);
    }
    const [lx, ly] = toKicad(bus.points[0][0], bus.points[0][1]);
    items.push(`(label ${quoted(kicadBusLabel(bus, project.nets))} (at ${mm(lx)} ${mm(ly)} 0) (fields_autoplaced yes) (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid "${uuidOf(`${key}/${bus.id}/label`)}"))`);
  }
  return items;
}

/** A KiCad page with items the EDA core cannot hold put in before its closing parenthesis. */
export function withRaw(text: string, items: readonly string[] | undefined): string {
  if (!items?.length) return text;
  const end = text.lastIndexOf(')');
  if (end < 0) throw new Error('A KiCad page without its closing parenthesis: nothing was exported.');
  return `${text.slice(0, end)}  ${items.join('\n  ')}\n${text.slice(end)}`;
}
