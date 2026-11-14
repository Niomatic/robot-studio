import { Cable, Cog, Cpu, Frame, Shield, type LucideIcon } from 'lucide-react';
import type { PartGroup } from '@core/types';

/** One picture per standard group: a frame, a gear, a chip, a cable, a shield. */
export const GROUP_ICON: Record<PartGroup, LucideIcon> = {
  structure: Frame,
  motion: Cog,
  electronics: Cpu,
  wiring: Cable,
  cover: Shield,
};

/** A group's icon in the group's own colour (the --group-* tokens). */
export function GroupIcon({ group, size = 14, className }: { group: PartGroup; size?: number; className?: string }) {
  const Icon = GROUP_ICON[group];
  return <Icon size={size} className={className} style={{ color: `var(--group-${group})`, flex: 'none' }} />;
}
