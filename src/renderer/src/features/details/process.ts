import { CircuitBoard, Drill, FoldVertical, Layers, Wrench, Zap, type LucideIcon } from 'lucide-react';
import { TEMPLATE_MATERIALS } from '@core/templates';
import type { ManufacturingProcess, ModuleDef } from '@core/types';

/** A picture for each way a part is made, and what that way is in a line a beginner understands. */
export const PROCESS_ICON: Record<ManufacturingProcess, LucideIcon> = {
  '3d-print': Layers,
  cnc: Drill,
  'laser-cut': Zap,
  'sheet-metal': FoldVertical,
  pcb: CircuitBoard,
  other: Wrench,
};

export const PROCESS_WHAT: Record<ManufacturingProcess, string> = {
  '3d-print': 'Built up layer by layer',
  cnc: 'Cut from a solid block',
  'laser-cut': 'Cut out of a flat sheet',
  'sheet-metal': 'Cut from sheet and bent',
  pcb: 'Made by a board house',
  other: 'Made its own way',
};

/** What is known of a material by its name: its density (g/cm³) and whether it is a metal or a plastic. */
export function materialFacts(material: string | undefined): { density: string; kind: string } | null {
  const key = material?.trim().toLowerCase();
  const known = key ? TEMPLATE_MATERIALS.find((m) => m.id === key || m.name.toLowerCase() === key) : undefined;
  return known ? { density: `${(known.density * 1000).toFixed(2)} g/cm³`, kind: known.kind } : null;
}

/** The colour a part is drawn in: its own solid's, else its first shape's. */
export const partColor = (def: ModuleDef): string | undefined => def.solid?.color ?? def.geometry.primitives[0]?.color;
