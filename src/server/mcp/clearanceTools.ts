import { z } from 'zod';
import type { ToolRegistrar } from '../mcp';
import type { ClearanceService } from '../solids/ClearanceService';
import { settleWithin } from './settle';

export function registerClearanceTools(tool: ToolRegistrar, clearance: ClearanceService): void {
  tool('measure_clearance', {
    description: 'Measure the exact minimum distance between two placed parts with Open CASCADE, including catalog parts. Returns closest points in world millimetres, separated/touching/overlap/failed status and issues if the optional minimum_mm gap is not met. Does not move parts or modify the project. A stale result describes an older project revision; measure again.',
    input: { a: z.string().min(1), b: z.string().min(1), minimum_mm: z.number().nonnegative().optional() },
  }, (args) => settleWithin(clearance.measure(args.a, args.b, args.minimum_mm), 'Measuring the clearance', 'measure_clearance again'));
}
