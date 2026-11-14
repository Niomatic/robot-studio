import { Boxes, CircuitBoard, CodeXml, Factory, FolderTree, Play, Workflow, Wrench, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { Workspace } from '@core/types';
import { BoardView } from '@/features/board/BoardView';
import { BuildView } from '@/features/build/BuildView';
import { FirmwareView } from '@/features/code/FirmwareView';
import { ControlsView } from '@/features/controls/ControlsView';
import { MotionView } from '@/features/motion/MotionView';
import { Mechanical } from '@/features/parts/MechanicalView';
import { ProjectView } from '@/features/project/ProjectView';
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

/** The places of the studio, in the order of the top bar (and of the number keys). A new place is added here. */
export const WORKSPACE_LIST: WorkspaceInfo[] = [
  { id: 'assembly', label: 'Robot', formal: '3D assembly', icon: Boxes, view: Assembly3D },
  { id: 'motion', label: 'Motion', formal: 'What the robot does, as flows', icon: Play, view: MotionView },
  { id: 'schematic', label: 'Schematic', formal: 'How the parts are wired', icon: Workflow, view: WiringView },
  { id: 'pcb', label: 'PCB', formal: 'The circuit board', icon: CircuitBoard, view: BoardView },
  { id: 'code', label: 'Code', formal: 'Firmware', icon: CodeXml, view: FirmwareView },
  { id: 'mechanical', label: 'Parts', formal: 'Mechanical design', icon: Wrench, view: Mechanical },
  { id: 'project', label: 'Project', formal: 'Everything the project is made of, as its files', icon: FolderTree, view: ProjectView },
  { id: 'build', label: 'Build', formal: 'Everything it takes to build the robot: make, order the board, buy, program', icon: Factory, view: BuildView },
];

/**
 * Controls is not a place of its own (brief 78): it is the Robot place in control mode, entered from the Robot dock.
 * It keeps its name as a workspace, so the server and the agents can still ask for it.
 */
const CONTROL_MODE: WorkspaceInfo = { id: 'controls', label: 'Robot', formal: 'The robot, driven', icon: Boxes, view: ControlsView };

export const workspaceInfo = (id: Workspace): WorkspaceInfo => (id === 'controls' ? CONTROL_MODE : (WORKSPACE_LIST.find((w) => w.id === id) ?? WORKSPACE_LIST[0]));

/** The place a workspace belongs to in the top bar. */
export const placeOf = (id: Workspace): Workspace => (id === 'controls' ? 'assembly' : id);
