import type { ModuleDef } from '@core/types';

/** One-line technical summary shown under a module name. */
export function moduleSummary(m: ModuleDef): string {
  const s = m.specs;
  if (m.category === 'bearing' && s.bore_mm !== undefined) return `${m.subcategory} · Ø${s.bore_mm} bore`;
  if (m.category === 'motor' && s.holding_torque_Nm !== undefined) return `${m.subcategory} · ${s.holding_torque_Nm} N·m`;
  if (m.category === 'motor' && s.stall_torque_kgcm !== undefined) return `${m.subcategory} · ${s.stall_torque_kgcm} kg·cm`;
  if (m.category === 'controller' && s.mcu !== undefined) return `${s.mcu} · ${s.logic_V} V logic`;
  if (m.category === 'fastener' && m.standard) return `${m.subcategory} · ${m.standard}`;
  return m.subcategory ?? '';
}

export const specLabel = (key: string): string => {
  const units: [RegExp, string][] = [
    [/_mm$/, 'mm'], [/_V$/, 'V'], [/_A$/, 'A'], [/_Nm$/, 'N·m'], [/_N$/, 'N'], [/_rpm$/, 'rpm'], [/_kgcm$/, 'kg·cm'], [/_deg$/, '°'],
    [/_ohm$/, 'Ω'], [/_mAh$/, 'mAh'], [/_Wh$/, 'Wh'], [/_MHz$/, 'MHz'], [/_GHz$/, 'GHz'], [/_kB$/, 'kB'], [/_MB$/, 'MB'], [/_kg$/, 'kg'],
    [/_W$/, 'W'], [/_mA$/, 'mA'], [/_pct$/, '%'], [/_kHz$/, 'kHz'], [/_m$/, 'm'], [/_cm$/, 'cm'], [/_g$/, 'g'], [/_C$/, 'C'], [/_in$/, 'in'], [/_dps$/, '°/s'],
  ];
  for (const [re, unit] of units) {
    if (re.test(key)) return `${key.replace(re, '').replace(/_/g, ' ')} (${unit})`;
  }
  return key.replace(/_/g, ' ');
};
