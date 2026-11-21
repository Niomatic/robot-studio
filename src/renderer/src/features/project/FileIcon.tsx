import { BookOpen, Box, Boxes, Cable, CircuitBoard, Cpu, File, FileCode, FileJson, Gamepad2, Image, LayoutGrid, Link2, Package, Play, Wifi, Workflow, Wrench, type LucideIcon } from 'lucide-react';

/** The icon of a file of the package, by what the manifest says it is. A kind this window does not know is a plain file. */
const ICONS: Record<string, LucideIcon> = {
  manifest: Package,
  assembly: Boxes,
  mates: Link2,
  wires: Cable,
  motion: Play,
  nets: Workflow,
  schematic: LayoutGrid,
  pcb: CircuitBoard,
  targets: Cpu,
  code: FileCode,
  controls: Gamepad2,
  connections: Wifi,
  custom: Wrench,
  library: Box,
  model: Box,
  picture: Image,
  'project-cover': Image,
  guide: BookOpen,
  'guide-image': Image,
  extensions: LayoutGrid,
  data: FileJson,
};

export function FileIcon({ kind, size = 14 }: { kind: string; size?: number }) {
  const Icon = ICONS[kind] ?? File;
  return <Icon size={size} className={`file-icon kind-${kind}`} />;
}
