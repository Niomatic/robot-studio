import { createHash } from 'node:crypto';
import type { CircuitElement, DrcFinding } from '@core/boardCircuit';
import type { Vec2 } from '@core/types';

export interface GeometryFinding extends DrcFinding {
  /** Physical object geometry, independent of generated interchange IDs. */
  identity: string;
}

const physical = /^pcb_(trace|via|plated_hole|smtpad|hole)$/;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const geometryOf = (value: unknown): unknown => Array.isArray(value) ? value.map(geometryOf) : value && typeof value === 'object'
  ? Object.fromEntries(Object.entries(value).filter(([key]) => !/_ids?$/.test(key)).map(([key, field]) => [key, geometryOf(field)])) : value;

/** Keeps upstream diagnostics tied to physical objects when generated IDs change. */
export function geometryFindings(found: CircuitElement[], circuit: CircuitElement[], size: { width: number; height: number }): GeometryFinding[] {
  const objects = circuit.filter((element) => physical.test(element.type)).map((element) => {
    const id = element[`${element.type}_id`] as string;
    const geometry = geometryOf(element);
    return { element, geometry, matches: new RegExp(`(^|[^a-zA-Z0-9])${escape(id)}($|[^a-zA-Z0-9])`) };
  });
  return found.map((finding) => {
    const raw = JSON.stringify(finding);
    const involved = objects.filter((object) => object.matches.test(raw));
    const point = (finding.center ?? finding.pcb_center) as { x: number; y: number } | undefined;
    const fallback = involved.find(({ element }) => typeof element.x === 'number' && typeof element.y === 'number')?.element;
    const center = point ?? (fallback ? { x: fallback.x as number, y: fallback.y as number } : undefined);
    const geometry = involved.map((object) => JSON.stringify(object.geometry)).sort();
    const identity = createHash('sha256').update(JSON.stringify({ type: finding.type, geometry, center, minimum: finding.minimum_clearance, actual: finding.actual_clearance, ...(!geometry.length ? { message: finding.message } : {}) })).digest('hex');
    return {
      identity,
      kind: finding.type.replace(/^pcb_/, '').replace(/_error$/, ''),
      message: String(finding.message ?? finding.type).replace(/^PCB trace trace /, 'The trace ').replace(/pcb_plated_hole|pcb_smtpad/g, 'pad').replace(/pcb_via/g, 'via').replace(/pcb_trace/g, 'trace'),
      ...(center ? { at: [+(center.x + size.width / 2).toFixed(3), +(size.height / 2 - center.y).toFixed(3)] as Vec2 } : {}),
    };
  });
}
