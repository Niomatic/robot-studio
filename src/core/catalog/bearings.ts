import { popularBearings } from '../library/bearings';
import type { ModuleDef } from '../types';

/**
 * The bearings the catalogue lists before anything is searched: the popular sizes. They are
 * made by the standard library like every other bearing (library/mechanical/bearings,
 * core/library/bearings.ts) — a bearing is never written into the catalogue by hand; any other
 * one is found by its designation.
 */
export const BEARINGS: ModuleDef[] = popularBearings();
