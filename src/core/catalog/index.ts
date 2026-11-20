import type { Category, Domain, ModuleDef } from '../types';
import { BEARINGS } from './bearings';
import { WIRES } from './wires';
import { ELECTRONICS } from './electronics';
import { FASTENERS } from './fasteners';
import { HARDWARE } from './hardware';
import { MOTORS } from './motors';
import { PASSIVES } from './passives';
import { TEST_POINTS } from './testPoints';
import { PCB_MODULES } from './pcbModules';
import { COMPUTE } from './compute';

/** The built-in module library. Order here is the order shown in the UI. */
export const BUILTIN_CATALOG: ModuleDef[] = [...ELECTRONICS, ...COMPUTE, ...PCB_MODULES, ...PASSIVES, ...TEST_POINTS, ...MOTORS, ...BEARINGS, ...FASTENERS, ...HARDWARE, ...WIRES];

const seen = new Set<string>();
for (const m of BUILTIN_CATALOG) {
  if (seen.has(m.id)) throw new Error(`Duplicate catalog module id: ${m.id}`);
  seen.add(m.id);
}

export interface CatalogQuery {
  query?: string;
  category?: Category;
  domain?: Domain;
}

/** Case-insensitive search over id, name, tags, subcategory and spec values. Every word must match. */
export function searchModules(modules: ModuleDef[], q: CatalogQuery): ModuleDef[] {
  const words = (q.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return modules.filter((m) => {
    if (q.category && m.category !== q.category) return false;
    if (q.domain && m.domain !== q.domain) return false;
    if (!words.length) return true;
    const hay = [
      m.id,
      m.name,
      m.category,
      m.subcategory ?? '',
      m.standard ?? '',
      ...(m.tags ?? []),
      ...Object.entries(m.specs).map(([k, v]) => `${k} ${v}`),
    ]
      .join(' ')
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
