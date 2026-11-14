import { Boxes, CircuitBoard, CodeXml, Gamepad2, Play, Workflow, Wrench, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { Workspace } from '@core/types';
import { BoardView } from '@/features/board/BoardView';
import { FirmwareView } from '@/features/code/FirmwareView';
import { ControlsView } from '@/features/controls/ControlsView';
import { MotionView } from '@/features/motion/MotionView';
import { Mechanical } from '@/features/parts/MechanicalView';
import { Assembly3D } from '@/features/robot/Assembly3D';
import { WiringView } from '@/features/wiring/WiringView';

export interface WorkspaceInfo {
  id: Workspace;
  /** What it is called in the window, always shown beside its icon. The electrical places carry their real names (brief 40). */
  label: string;
  /** A line that says what the place is — shown as the tooltip. */
  formal: string;
  icon: LucideIcon;
  view: ComponentType;
}

/** The places of the studio, in the order of the top bar (and of the keys 1–7). A new place is added here. */
export const WORKSPACE_LIST: WorkspaceInfo[] = [
  { id: 'assembly', label: 'Robot', formal: '3D assembly', icon: Boxes, view: Assembly3D },
  { id: 'motion', label: 'Motion', formal: 'What the robot does, as flows', icon: Play, view: MotionView },
  { id: 'controls', label: 'Controls', formal: 'Keys and sticks that drive the robot', icon: Gamepad2, view: ControlsView },
  { id: 'schematic', label: 'Schematic', formal: 'How the parts are wired', icon: Workflow, view: WiringView },
  { id: 'pcb', label: 'PCB', formal: 'The circuit board', icon: CircuitBoard, view: BoardView },
  { id: 'code', label: 'Code', formal: 'Firmware', icon: CodeXml, view: FirmwareView },
  { id: 'mechanical', label: 'Parts', formal: 'Mechanical design', icon: Wrench, view: Mechanical },
];

export const workspaceInfo = (id: Workspace): WorkspaceInfo => WORKSPACE_LIST.find((w) => w.id === id) ?? WORKSPACE_LIST[0];
