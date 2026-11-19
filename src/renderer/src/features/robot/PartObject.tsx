import { memo, useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import type { ModuleDef, PartInstance } from '@core/types';
import { useApp } from '@/state/store';
import type { Drawn, PartLook } from '@/three/display';
import { ModuleMeshes, PortMarkers } from '@/three/Scene';
import { FaceHighlight, useFacePick } from '@/features/robot/facePick';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';
import { openRobotMenu } from '@/features/robot/RobotMenu';

interface PartObjectProps {
  part: PartInstance;
  def: ModuleDef;
  look: PartLook;
  /** The materials of that look in the display style the view is in (brief 135). */
  style: Drawn;
  showPorts: boolean;
}

/**
 * One part in the 3D scene. Ghosts have no click handler, so they never block what is behind them.
 * It is drawn again only when what it is or how it looks changes: where it stands is the pose layer's
 * business, which moves its object without drawing anything (brief 175).
 */
export const PartObject = memo(function PartObject({ part, def, look, style, showPorts }: PartObjectProps) {
  const layer = usePoseLayer();
  const group = useRef<Group>(null);
  // A see-through part is context, like a ghost: it is not clicked, so what is behind it can be.
  const ghost = look === 'ghost' || look === 'faded';
  const faces = useFacePick(part.id, def, !ghost);
  const exact = faces?.solid;
  useLayoutEffect(() => layer.mount(part.id, group.current!), [layer, part.id]);
  useLayoutEffect(() => layer.stand(part.id, part), [layer, part.id, part.position, part.rotation]);
  return (
    <group
      ref={group}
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
              useApp.getState().select([part.id], e.shiftKey || e.ctrlKey);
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
              useApp.getState().select([part.id]);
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
          <mesh geometry={exact.faces.geometry} material={style.faces[exact.faces.material]} castShadow={style.shadows} receiveShadow={style.shadows} />
          {style.edges && <lineSegments geometry={exact.edges} material={style.edges} />}
        </>
      ) : <ModuleMeshes def={def} materials={style.faces} edges={style.edges} shadows={style.shadows} />}
      {faces?.snapshot && exact && faces.hover !== null && <FaceHighlight snapshot={faces.snapshot} solid={exact} face={faces.hover} strong={false} />}
      {faces?.snapshot && exact && faces.picked !== null && <FaceHighlight snapshot={faces.snapshot} solid={exact} face={faces.picked} strong />}
      {showPorts && <PortMarkers def={def} />}
    </group>
  );
});
