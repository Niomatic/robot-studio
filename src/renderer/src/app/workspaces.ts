import { Boxes, CircuitBoard, CodeXml, Play, Workflow, Wrench, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { Workspace } from '@core/types';
import { BoardView } from '@/features/board/BoardView';
import { FirmwareView } from '@/features/code/FirmwareView';
import { MotionView } from '@/features/motion/MotionView';
import { Mechanical } from '@/features/parts/MechanicalView';
import { Assembly3D } from '@/features/robot/Assembly3D';
import { WiringView } from '@/features/wiring/WiringView';

export interface WorkspaceInfo {
  id: Workspace;
  /** What it is called in the window: the plain word for what you do there. */
  label: string;
  /** What an engineer calls it — shown as the tooltip. */
  formal: string;
  icon: LucideIcon;
  view: ComponentType;
}

/** The places of the studio, in the order of the top bar (and of the keys 1–6). A new place is added here. */
export const WORKSPACE_LIST: WorkspaceInfo[] = [
  { id: 'assembly', label: 'Robot', formal: '3D assembly', icon: Boxes, view: Assembly3D },
  { id: 'motion', label: 'Motion', formal: 'Motion studio', icon: Play, view: MotionView },
  { id: 'schematic', label: 'Wiring', formal: 'Schematic', icon: Workflow, view: WiringView },
  { id: 'pcb', label: 'Board', formal: 'Circuit board (PCB)', icon: CircuitBoard, view: BoardView },
  { id: 'code', label: 'Code', formal: 'Firmware', icon: CodeXml, view: FirmwareView },
  { id: 'mechanical', label: 'Parts', formal: 'Mechanical design', icon: Wrench, view: Mechanical },
];

export const workspaceInfo = (id: Workspace): WorkspaceInfo => WORKSPACE_LIST.find((w) => w.id === id) ?? WORKSPACE_LIST[0];
