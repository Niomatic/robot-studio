import type { RouteRequest, RouteResult } from '../../boardCircuit';
import reference from './pcbRouting.json';

const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)])) : value;
const referenceKey = JSON.stringify(canonical(reference.request));

/**
 * Reuse the reference robot's native-checked routed/edited copper only for its exact
 * physical request. A fresh install can open the sample without optional toolchains.
 * Its SERVO_EN via and connected run include checked native KiCad Drag and Slide.
 * This is design data, never a manufacturing approval: exports run current checks.
 */
export function h1ReferenceRouting(request: RouteRequest): RouteResult | null {
  if (JSON.stringify(canonical(request)) !== referenceKey) return null;
  return structuredClone(reference.result) as RouteResult;
}
