import { DEG2RAD } from '@core/math';
import type { ModuleDef, PartInstance, Vec3 } from '@core/types';
import { useApp } from '@/state/store';
import { MATERIALS, MATERIALS_AGENT, MATERIALS_FADED, MATERIALS_GHOST, MATERIALS_PROBLEM, MATERIALS_SELECTED } from '@/three/build';
import { ModuleMeshes, PortMarkers } from '@/three/Scene';
import { EDGE_MATERIAL } from '@/three/solidMesh';
import { FaceHighlight, useFacePick } from '@/features/robot/facePick';
import { openRobotMenu } from '@/features/robot/RobotMenu';

/** normal · selected · agent (just changed by an agent) · problem (collides with another part) · ghost (outside the sub-assembly being looked at) · faded (its group was made see-through). */
export type PartLook = 'normal' | 'selected' | 'agent' | 'problem' | 'ghost' | 'faded';

export const LOOK = { normal: MATERIALS, selected: MATERIALS_SELECTED, agent: MATERIALS_AGENT, problem: MATERIALS_PROBLEM, ghost: MATERIALS_GHOST, faded: MATERIALS_FADED };

interface PartObjectProps {
  part: PartInstance;
  def: ModuleDef;
  look: PartLook;
  showPorts: boolean;
  /** Subtracted from the part's position when it is drawn inside a group that sits at this point. */
  origin?: Vec3;
}

/** One part in the 3D scene. Ghosts have no click handler, so they never block what is behind them. */
export function PartObject({ part, def, look, showPorts, origin = [0, 0, 0] }: PartObjectProps) {
  const select = useApp((s) => s.select);
  // A see-through part is context, like a ghost: it is not clicked, so what is behind it can be.
  const ghost = look === 'ghost' || look === 'faded';
  const faces = useFacePick(part.id, def, !ghost);
  const exact = faces?.solid;
  return (
    <group
      position={[part.position[0] - origin[0], part.position[1] - origin[1], part.position[2] - origin[2]]}
      rotation={[part.rotation[0] * DEG2RAD, part.rotation[1] * DEG2RAD, part.rotation[2] * DEG2RAD]}
      visible={part.visible !== false}
      userData={{ part: part.id }}
      onClick={
        ghost
          ? undefined
          : (e) => {
              // The cursor travelled between press and release: that was a drag, not a pick.
              if (e.delta > 3) return;
              e.stopPropagation();
              // In pick mode the click also picks the face it landed on.
              faces?.pick(e);
              select([part.id], e.shiftKey || e.ctrlKey);
            }
      }
      // A double-click asks for its details; a right-click (not the end of a right-drag, which moves the view) for its menu.
      onDoubleClick={
        ghost
          ? undefined
          : (e) => {
              e.stopPropagation();
              // Control mode shows the robot but not the panel: nothing to open there.
              if (useApp.getState().workspace === 'controls') return;
              select([part.id]);
              useApp.getState().setDetails(true);
            }
      }
      onContextMenu={
        ghost
          ? undefined
          : (e) => {
              if (e.delta > 3) return;
              e.stopPropagation();
              openRobotMenu(e.nativeEvent.clientX, e.nativeEvent.clientY, { part: part.id });
            }
      }
      onPointerMove={ghost ? undefined : faces?.onPointerMove}
      onPointerOut={ghost ? undefined : faces?.onPointerOut}
    >
      {exact ? (
        <>
          <mesh geometry={exact.faces.geometry} material={LOOK[look][exact.faces.material]} />
          {!ghost && <lineSegments geometry={exact.edges} material={EDGE_MATERIAL} />}
        </>
      ) : <ModuleMeshes def={def} materials={LOOK[look]} />}
      {faces?.snapshot && exact && faces.hover !== null && <FaceHighlight snapshot={faces.snapshot} solid={exact} face={faces.hover} strong={false} />}
      {faces?.snapshot && exact && faces.picked !== null && <FaceHighlight snapshot={faces.snapshot} solid={exact} face={faces.picked} strong />}
      {showPorts && <PortMarkers def={def} />}
    </group>
  );
}
