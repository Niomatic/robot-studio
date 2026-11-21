import { memo, useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import type { ModuleDef, PartInstance } from '@core/types';
import type { Drawn, PartLook } from '@/three/display';
import { ModuleMeshes, PortMarkers } from '@/three/Scene';
import { FaceHighlight, useFacePick } from '@/features/robot/facePick';
import { menuPart, openPart, pickPart } from '@/features/robot/partEvents';
import { usePoseLayer, type Put } from '@/features/robot/pose/PoseLayer';

interface PartObjectProps {
  part: PartInstance;
  def: ModuleDef;
  look: PartLook;
  /** The materials of that look in the display style the view is in (brief 135). */
  style: Drawn;
  showPorts: boolean;
}

/**
 * One part in the 3D scene, drawn by itself: the part that shows its mounting points, and the parts whose faces
 * are being picked. Every other part is a copy in a batch (PartBatch). Ghosts have no click handler, so they
 * never block what is behind them.
 * It is drawn again only when what it is or how it looks changes: where it stands is the pose layer's
 * business, which moves its object without drawing anything (brief 175).
 */
export const PartObject = memo(function PartObject({ part, def, look, style, showPorts }: PartObjectProps) {
  const layer = usePoseLayer();
  const group = useRef<Group>(null);
  // A see-through part is context, like a ghost, and a hidden part is not there: neither is clicked, so what is behind it can be.
  const ghost = look === 'ghost' || look === 'faded' || part.visible === false;
  const faces = useFacePick(part.id, def, !ghost);
  const exact = faces?.solid;
  useLayoutEffect(() => {
    const object = group.current!;
    const put: Put = (stands) => {
      object.matrix.copy(stands);
      object.matrixWorldNeedsUpdate = true;
    };
    layer.mount(part.id, put);
    return () => layer.unmount(part.id, put);
  }, [layer, part.id]);
  useLayoutEffect(() => layer.stand(part.id, part), [layer, part.id, part.position, part.rotation]);
  return (
    <group
      ref={group}
      // Where it stands is written as a matrix by the pose layer.
      matrixAutoUpdate={false}
      visible={part.visible !== false}
      userData={{ part: part.id }}
      // In pick mode the click also picks the face it landed on.
      onClick={ghost ? undefined : (e) => pickPart(e, part.id, () => faces?.pick(e))}
      onDoubleClick={ghost ? undefined : (e) => openPart(e, part.id)}
      onContextMenu={ghost ? undefined : (e) => menuPart(e, part.id)}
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
      {showPorts && <group userData={{ sectionCap: false }}><PortMarkers def={def} /></group>}
    </group>
  );
});
