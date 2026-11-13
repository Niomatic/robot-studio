import type { PinRef, PortRef } from '@core/types';

/** Agents address pins as "PART.PIN" and mechanical ports as "PART.PORT"; these turn that text into references. */

function parseRef(text: string, what: 'pin' | 'port'): { partId: string; name: string } {
  const i = text.indexOf('.');
  if (i <= 0 || i === text.length - 1) throw new Error(`"${text}" is not a valid ${what} reference. Use "PART.${what.toUpperCase()}", e.g. ${what === 'pin' ? '"U1.D13"' : '"M1.shaft"'}.`);
  return { partId: text.slice(0, i), name: text.slice(i + 1) };
}
export const pinRef = (t: string): PinRef => {
  const r = parseRef(t, 'pin');
  return { partId: r.partId, pinId: r.name };
};
export const portRef = (t: string): PortRef => {
  const r = parseRef(t, 'port');
  return { partId: r.partId, portId: r.name };
};
