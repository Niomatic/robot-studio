import type * as THREE from 'three';
import { DEG2RAD } from '@core/math';
import type { ModuleDef, PartInstance, Vec3 } from '@core/types';
import { useApp } from '../../store';
import { MATERIALS, MATERIALS_AGENT, MATERIALS_GHOST, MATERIALS_PROBLEM, MATERIALS_SELECTED } from '../../three/build';
import { ModuleMeshes, PortMarkers } from '../../three/Scene';

/** normal · selected · agent (just changed by an agent) · problem (collides with another part) · ghost (outside the sub-assembly being looked at). */
export type PartLook = 'normal' | 'selected' | 'agent' | 'problem' | 'ghost';

const LOOK = { normal: MATERIALS, selected: MATERIALS_SELECTED, agent: MATERIALS_AGENT, problem: MATERIALS_PROBLEM, ghost: MATERIALS_GHOST };

interface PartObjectProps {
  part: PartInstance;
  def: ModuleDef;
  look: PartLook;
  showPorts: boolean;
  /** Subtracted from the part's position when it is drawn inside a group that sits at this point. */
  origin?: Vec3;
  register(id: string, obj: THREE.Group | null): void;
}

/** One part in the 3D scene. Ghosts have no click handler, so they never block what is behind them. */
export function PartObject({ part, def, look, showPorts, origin = [0, 0, 0], register }: PartObjectProps) {
  const select = useApp((s) => s.select);
  return (
    <group
      ref={(obj) => register(part.id, obj)}
      position={[part.position[0] - origin[0], part.position[1] - origin[1], part.position[2] - origin[2]]}
      rotation={[part.rotation[0] * DEG2RAD, part.rotation[1] * DEG2RAD, part.rotation[2] * DEG2RAD]}
      visible={part.visible !== false}
      onClick={
        look === 'ghost'
          ? undefined
          : (e) => {
              e.stopPropagation();
              select([part.id], e.shiftKey || e.ctrlKey);
            }
      }
    >
      <ModuleMeshes def={def} materials={LOOK[look]} />
      {showPorts && <PortMarkers def={def} />}
    </group>
  );
}
