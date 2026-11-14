import { Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { routeLine } from '@core/routes';
import type { ModuleDef, PartInstance, Vec3 } from '@core/types';
import { wireLook } from '@core/wires';
import { useApp } from '@/state/store';
import type { PartLook } from '@/features/robot/PartObject';
import { WIRE_TINT } from '@/three/theme';

/** The dashes of a wire, along it, in mm. */
const DASH_MM = 5;
const GAP_MM = 3;
/** The dashed line down the middle is this wide on the screen, whatever the zoom: a wire far away is still seen. */
const CORE_PX = 1.6;

/** The wire as it lies: a smooth line through the points of its chain. */
function lying(lie: number[]): Vec3[] {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < lie.length; i += 3) points.push(new THREE.Vector3(lie[i], lie[i + 1], lie[i + 2]));
  // The band is drawn in flat pieces: a few to each link, so that it turns its corners without notches.
  return new THREE.CatmullRomCurve3(points, false, 'centripetal').getPoints(points.length * 3).map((p): Vec3 => [p.x, p.y, p.z]);
}

interface WireObjectProps {
  part: PartInstance;
  def: ModuleDef;
  /** Its ties where the parts stand right now, in the frame the parts are drawn in. */
  points: Vec3[];
  /** How it lies there, when that is known (useWireShapes): flat xyz. */
  lie?: number[];
  look: PartLook;
}

/**
 * A wire in the 3D scene (brief 70). Not a solid like the parts but a drawn line: a dashed
 * line down its middle, and round it a soft band as wide as the wire is thick. Both are flat
 * ribbons that face the camera — next to nothing to draw or to move, unmistakably not a part,
 * and its dashes can be made to run. Until its shape is known it is drawn along its route.
 */
export function WireObject({ part, def, points, lie, look }: WireObjectProps) {
  const select = useApp((s) => s.select);
  const { diameter, bend, color } = useMemo(() => wireLook(def), [def]);
  const known = lie && lie.length >= 6 ? lie : null;
  const key = known ? '' : points.map((p) => p.join(',')).join(';');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const path = useMemo(() => (known ? lying(known) : routeLine(points, bend).samples), [known, key, bend]);
  if (path.length < 2 || part.visible === false) return null;
  // Context only (outside the opened sub-assembly, or its group made see-through): fainter, and not clicked.
  const context = look === 'ghost' || look === 'faded';
  const tint = look === 'selected' || look === 'agent' || look === 'problem' ? WIRE_TINT[look] : color;
  const pick = (e: ThreeEvent<MouseEvent>) => {
    // The cursor travelled between press and release: that was a drag, not a pick.
    if (e.delta > 3) return;
    e.stopPropagation();
    select([part.id], e.shiftKey || e.ctrlKey);
  };
  return (
    <group userData={{ part: part.id }}>
      <Line points={path} color={tint} lineWidth={diameter} worldUnits transparent opacity={context ? 0.08 : look === 'normal' ? 0.3 : 0.45} depthWrite={false} onClick={context ? undefined : pick} />
      <Line points={path} color={tint} lineWidth={CORE_PX} dashed dashSize={DASH_MM} gapSize={GAP_MM} transparent opacity={context ? 0.3 : 1} />
    </group>
  );
}
