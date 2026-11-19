import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Box3, Matrix4, Vector3, type Group } from 'three';
import type { Bounds } from '@core/types';
import { CircuitBoard, Code2, PanelRight, Workflow } from 'lucide-react';
import { useApp } from '@/state/store';
import { Callout, type CalloutAction } from '@/three/Callout';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';
import type { PartCallout as Content } from '@/features/robot/partCalloutModel';

/**
 * An electrical part selected in the robot, called out as on the PCB's 3D board (brief 183): a line rises from the top of the
 * part, and its card leads to where else it is drawn — its schematic page, its PCB, its code — and to its details. The line
 * stands on the part where the view draws it now — its own bounds `local`, put where the pose layer has it — so it follows a
 * joint dragged, a motion or the gizmo.
 */
export function PartCallout({ callout, local, rise, onDetails, onClose }: { callout: Content; local: Bounds; rise: number; onDetails(): void; onClose(): void }) {
  const layer = usePoseLayer();
  const anchor = useRef<Group>(null);
  const own = useMemo(() => new Box3(new Vector3(...local.min), new Vector3(...local.max)), [local]);
  const box = useMemo(() => new Box3(), []), stands = useMemo(() => new Matrix4(), []);
  useFrame(({ invalidate }) => {
    const at = anchor.current;
    if (!at || !layer.standsOf(callout.id, stands)) return;
    box.copy(own).applyMatrix4(stands);
    const x = (box.min.x + box.max.x) / 2, y = (box.min.y + box.max.y) / 2, z = box.max.z;
    // Moved: the card is placed in this frame by its own hook, which may have run already — one more frame puts it there.
    if (Math.abs(at.position.x - x) + Math.abs(at.position.y - y) + Math.abs(at.position.z - z) > .01) { at.position.set(x, y, z); invalidate(); }
  });
  const { revealOnSchematic, revealOnPcb, openCode, openPcb, openSchematic } = useApp.getState();
  const board = callout.board;
  const actions: CalloutAction[] = board ? [
    // A circuit board is designed in the PCB and the schematic: the card leads there (brief 189).
    { label: 'PCB', icon: <CircuitBoard size={12} />, title: `Open ${board.id} in the PCB place, where it is designed`, strong: true, run: () => openPcb(board.id) },
    { label: 'Schematic', icon: <Workflow size={12} />, title: board.pages > 1 ? `Its ${board.pages} schematic pages` : 'Its schematic', run: () => openSchematic(board.id) },
    { label: 'Details', icon: <PanelRight size={12} />, title: 'Its details on the right', run: onDetails },
  ] : [
    { label: 'Schematic', icon: <Workflow size={12} />, title: 'Its page on the schematic, with a ring round it', strong: true, run: () => revealOnSchematic(callout.id) },
    ...(callout.pcb ? [{ label: 'PCB', icon: <CircuitBoard size={12} />, title: 'Its footprint on the PCB, with a ring round it', run: () => revealOnPcb(callout.id) }] : []),
    ...(callout.code ? [{ label: 'Code', icon: <Code2 size={12} />, title: `Open its code: ${callout.code.path}${callout.code.files > 1 ? ` (${callout.code.files} files)` : ''}`, run: () => openCode({ partId: callout.id, path: callout.code!.path, line: 1 }) }] : []),
    { label: 'Details', icon: <PanelRight size={12} />, title: 'Its details on the right', run: onDetails },
  ];
  return <group ref={anchor}><Callout start={.5} end={rise} content={callout} actions={actions} onClose={onClose} /></group>;
}
