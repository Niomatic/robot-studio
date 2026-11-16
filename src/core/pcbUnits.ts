import type { Pcb } from './types';

export const PCB_UNITS = ['mm', 'mil', 'in'] as const;
export type PcbUnits = typeof PCB_UNITS[number];
const MM_PER_UNIT: Record<PcbUnits, number> = { mm: 1, mil: .0254, in: 25.4 };

/** Units are presentation only; saved geometry and API dimensions remain millimetres. */
export function pcbUnits(pcb: Pick<Pcb, 'units'>): PcbUnits {
  if (pcb.units !== undefined && !PCB_UNITS.includes(pcb.units)) throw new Error('PCB units must be mm, mil or in.');
  return pcb.units ?? 'mm';
}
export const pcbToDisplay = (mm: number, units: PcbUnits, dimension: 1 | 2 = 1): number => mm / MM_PER_UNIT[units] ** dimension;
export const pcbFromDisplay = (value: number, units: PcbUnits, dimension: 1 | 2 = 1): number => value * MM_PER_UNIT[units] ** dimension;
export const pcbUnitLabel = (units: PcbUnits, dimension: 1 | 2 = 1): string => units + (dimension === 2 ? '²' : '');
export const pcbInputValue = (mm: number, units: PcbUnits, dimension: 1 | 2 = 1): string => Number.isFinite(mm) ? String(Number(pcbToDisplay(mm, units, dimension).toFixed(units === 'in' ? 9 : 6))) : '';
export const formatPcbValue = (mm: number, units: PcbUnits, dimension: 1 | 2 = 1): string => Number.isFinite(mm) ? String(Number(pcbToDisplay(mm, units, dimension).toFixed(units === 'in' ? 6 : 3))) : '—';
export const formatPcbLength = (mm: number, units: PcbUnits): string => Number.isFinite(mm) ? formatPcbValue(mm, units) + ' ' + units : '—';
