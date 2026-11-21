import type { MakingOp, Manufacturing, ManufacturingProcess } from './types';

const PROCESS_FOR_STEP: Partial<Record<MakingOp, ManufacturingProcess>> = {
  print: '3d-print',
  laser: 'laser-cut',
  mill: 'cnc',
  turn: 'cnc',
  bend: 'sheet-metal',
};

/** A part belongs to its primary process and to each explicitly planned workshop process. */
export function manufacturingProcesses(made?: Pick<Manufacturing, 'process' | 'steps'>): ManufacturingProcess[] {
  if (!made) return [];
  const processes = new Set([made.process]);
  for (const { op } of made.steps ?? []) {
    const process = PROCESS_FOR_STEP[op];
    if (process) processes.add(process);
  }
  return [...processes];
}

/** The completed solid alone cannot supply the cutting profile for these routes. */
export function outlineUnavailable(made?: Pick<Manufacturing, 'process' | 'steps'>): string | undefined {
  const operations = made?.steps?.map(({ op }) => op) ?? [];
  if (operations.includes('bend')) return 'This route includes bending. An explicit flat pattern with bend allowance is needed for a cutting outline.';
  if (operations.includes('laser') && operations.some((op) => ['print', 'mill', 'turn', 'drill', 'ream', 'bore', 'thread', 'counterbore', 'countersink'].includes(op)))
    return 'This laser stage needs its own cutting profile before or after the other machining steps. The finished solid alone cannot supply it.';
  return undefined;
}
