import {
  Battery,
  Bolt,
  Box,
  Cable,
  CircleDot,
  Cog,
  Cpu,
  Disc,
  Monitor,
  Radio,
  Ruler,
  ScanEye,
  Shapes,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Category } from '@core/types';

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  bearing: CircleDot,
  motor: Cog,
  controller: Cpu,
  driver: Zap,
  sensor: ScanEye,
  power: Battery,
  passive: Zap,
  connector: Workflow,
  comms: Radio,
  display: Monitor,
  fastener: Bolt,
  structure: Box,
  transmission: Workflow,
  linear: Ruler,
  wheel: Disc,
  wire: Cable,
  custom: Shapes,
};

export function CategoryIcon({ category, size = 15 }: { category: Category; size?: number }) {
  const Icon = CATEGORY_ICON[category] ?? Shapes;
  return <Icon size={size} />;
}
