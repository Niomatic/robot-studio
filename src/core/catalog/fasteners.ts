import { popularFasteners } from '../library/fasteners';
import type { ModuleDef } from '../types';

/**
 * The fasteners the catalogue lists before anything is searched: the popular sizes. They are
 * made by the standard library like every other screw, nut, washer, ring and pin
 * (library/mechanical/fasteners, core/library/fasteners.ts) — a fastener of a standard is never
 * written into the catalogue by hand; any other one is found by its standard and size.
 */
export const FASTENERS: ModuleDef[] = popularFasteners();
