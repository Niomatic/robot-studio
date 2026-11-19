import { ArrowDownToDot, ArrowDownToLine, Bolt, Circle, CircleDot, CornerDownRight, Disc3, Drill, Eraser, Layers, Scissors, SprayCan, Wrench, Zap, type LucideIcon } from 'lucide-react';
import type { MakingOp } from '@core/types';

/** The icon of each kind of step a part's route is made of (brief 203): what is done to it, at a glance. */
export const OP_ICON: Record<MakingOp, LucideIcon> = {
  print: Layers,
  laser: Zap,
  mill: Drill,
  turn: Disc3,
  saw: Scissors,
  bend: CornerDownRight,
  drill: Drill,
  ream: CircleDot,
  bore: Circle,
  thread: Bolt,
  countersink: ArrowDownToDot,
  counterbore: ArrowDownToLine,
  insert: ArrowDownToLine,
  deburr: Eraser,
  finish: SprayCan,
  other: Wrench,
};
