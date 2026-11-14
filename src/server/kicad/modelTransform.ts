import { Euler } from 'three';
import { poseMatrix, RAD2DEG } from '@core/math';
import type { PcbFootprintModel } from '@core/pcbFootprint';
import type { Vec3 } from '@core/types';

export const MODEL_ADAPTER_VERSION = '10.0.8';
export function modelPlacementCapability(version?: string) {
  return { supported: version === MODEL_ADAPTER_VERSION, verifiedVersion: MODEL_ADAPTER_VERSION, reason: version === MODEL_ADAPTER_VERSION ? undefined : `Attached-component 3D placement is verified with KiCad ${MODEL_ADAPTER_VERSION}; install that version or validate an adapter for KiCad ${version ?? 'unknown'}. Boards without attached component models can still be exported.` };
}

/**
 * KiCad10.0.8 getModelLocation uses Rz(-z)Ry(-y)Rx(-x), and adds a0.05mm
 * presentation lift above outer copper. Our shared pose is XYZ at the actual
 * copper contact surface. Convert the adapter tokens, never the canonical pose.
 * https://github.com/KiCad/kicad-source-mirror/blob/10.0.8/pcbnew/exporters/step/step_pcb_model.cpp#L3405-L3464
 */
export function nativeModelTransform(model: PcbFootprintModel): { offset: Vec3; rotation: Vec3 } {
  const angles = new Euler().setFromRotationMatrix(poseMatrix([0, 0, 0], model.rotation), 'ZYX');
  return { offset: [model.offset[0], model.offset[1], model.offset[2] - .05], rotation: [-angles.x * RAD2DEG, -angles.y * RAD2DEG, -angles.z * RAD2DEG] };
}
