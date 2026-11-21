import { roundVec, v3 } from '@core/math';
import type { FaceInfo } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { WizardPosition } from './types';

/** A tessellated cylinder facet is a chord of the true face. Recover the radial entry and drill normal. */
export function drillPosition(face: FaceInfo | undefined, point: Vec3, normal: Vec3): WizardPosition {
  let outward = v3(normal);
  let at = v3(point);
  if (face?.kind === 'plane') outward = v3(face.axis);
  if (face?.kind === 'cylinder' && face.radius) {
    const axis = v3(face.axis).normalize();
    const radial = at.clone().sub(v3(face.center));
    const onAxis = v3(face.center).addScaledVector(axis, radial.dot(axis));
    radial.copy(at).sub(onAxis).normalize();
    at = onAxis.addScaledVector(radial, face.radius);
    outward = radial.multiplyScalar(face.hole ? -1 : 1);
  }
  return { at: roundVec(at.toArray(), 6), axis: roundVec(outward.normalize().negate().toArray(), 8) };
}
