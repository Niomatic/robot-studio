import { memo } from 'react';
import type { SchematicBus } from '@core/schematicBuses';
import type { Vec2 } from '@core/types';
import type { NetView } from '@/features/wiring/wiringModel';

const line = (points: readonly Vec2[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');

/**
 * The buses of a page (brief 166, S3b): each a thick line with its name at its start, and every member's 45° entry with the
 * member's name written beside it — as KiCad and Altium draw a bus. The bus is right-clicked for its members and its line.
 */
export const SheetBuses = memo(function SheetBuses({ buses, nets, strong }: { buses: readonly SchematicBus[]; nets: NetView[]; strong: string | null }) {
  const members = nets.filter((view) => view.bus);
  return <g className="sheet-buses">
    {buses.map((bus) => {
      const [x0, y0] = bus.points[0], [x1, y1] = bus.points[1];
      // Its name over its first stretch: beside a vertical one, above a horizontal one.
      const vertical = x0 === x1, up = y1 < y0, left = x1 < x0;
      return <g key={bus.id} className="sheet-bus" data-bus-id={bus.id}>
        <path className="sheet-bus-hit" d={line(bus.points)} />
        <path className="sheet-bus-line" d={line(bus.points)} />
        <text className="sheet-bus-name" x={vertical ? x0 + 8 : x0 + (left ? -6 : 6)} y={vertical ? y0 + (up ? 14 : -8) : y0 - 8} textAnchor={vertical || !left ? 'start' : 'end'}>{bus.name}</text>
        <title>{`Bus ${bus.name} · ${bus.nets.length} nets · right-click for its members`}</title>
      </g>;
    })}
    {members.map((view) => view.bus!.entries.map((entry, i) => {
      const toward = entry.vertical ? Math.sign(entry.on.x - entry.at.x) : 0;
      return <g key={`${view.net.id}:${i}`} className={'sheet-bus-entry' + (strong === view.net.id ? ' strong' : '')} pointerEvents="none" style={{ color: view.color }}>
        <line x1={entry.at.x} y1={entry.at.y} x2={entry.on.x} y2={entry.on.y} />
        {entry.vertical
          ? <text x={entry.at.x - toward * 4} y={entry.at.y - 4} textAnchor={toward > 0 ? 'end' : 'start'}>{view.net.name}</text>
          : <text x={entry.at.x + 4} y={entry.at.y + (entry.at.y < entry.on.y ? -4 : 13)} textAnchor="start">{view.net.name}</text>}
      </g>;
    }))}
  </g>;
});

/** A bus being drawn: its corners so far and the stretch to the pointer. */
export function BusPreview({ points }: { points: readonly Vec2[] }) {
  return points.length > 1 ? <path className="sheet-bus-preview" d={line(points)} /> : null;
}
