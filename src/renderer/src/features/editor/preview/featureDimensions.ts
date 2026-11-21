import { round, v3 } from '@core/math';
import type { FaceInfo, Feature } from '@core/solid';
import type { Bounds, Vec3 } from '@core/types';

export interface FeatureDimension {
  label: string;
  origin: Vec3;
  axis: Vec3;
  value: number;
  color?: string;
  signed?: boolean;
  zeroAllowed?: boolean;
  faceSize?: [number, number];
  change(value: number): Feature;
}

const BASIS: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const COLORS = ['#bd4356', '#247946', '#2465c6'];

export function featureDimensions(feature: Feature, bounds?: Bounds, stockBounds?: Bounds, faces?: FaceInfo[]): FeatureDimension[] {
  switch (feature.op) {
    case 'box': {
      const center = v3(feature.center ?? [0, 0, 0]);
      return BASIS.flatMap((basis, i) => [1, -1].map((side) => {
        const axis = v3(basis).multiplyScalar(side);
        const value = feature.size[i];
        const origin = center.clone().addScaledVector(axis, -value / 2);
        // The plane used for picking is rotated from +Z onto the selected box face.
        const faceSize: [number, number] = i === 0 ? [feature.size[2], feature.size[1]] :
          i === 1 ? [feature.size[0], feature.size[2]] : [feature.size[0], feature.size[1]];
        return { label: `${side === 1 ? '+' : '-'}${'XYZ'[i]} face`, color: COLORS[i], origin: origin.toArray(),
          axis: axis.toArray(), value, faceSize, change(size: number): Feature {
            const dimensions: Vec3 = [...feature.size];
            dimensions[i] = size;
            const nextCenter = center.toArray();
            nextCenter[i] = round(origin.getComponent(i) + side * size / 2, 9);
            return { ...feature, size: dimensions, center: nextCenter };
          } };
      }));
    }
    case 'cylinder': {
      const origin = feature.base ?? [0, 0, 0], axis = v3(feature.axis ?? [0, 0, 1]).normalize();
      const end = v3(origin).addScaledVector(axis, feature.height);
      const radial = v3(Math.abs(axis.x) < .8 ? BASIS[0] : BASIS[1]);
      radial.addScaledVector(axis, -radial.dot(axis)).normalize();
      return [{ label: 'Height', origin, axis: axis.toArray(), value: feature.height, change: (height) => ({ ...feature, height }) },
        { label: 'Radius', origin: end.toArray(), axis: radial.toArray(), value: feature.radius, change: (radius) => ({ ...feature, radius }) }];
    }
    case 'sphere':
      return [{ label: 'Radius', origin: feature.center ?? [0, 0, 0], axis: BASIS[0], value: feature.radius, change: (radius) => ({ ...feature, radius }) }];
    case 'extrude': {
      if (!bounds) return [];
      const i = feature.plane === 'YZ' ? 0 : feature.plane === 'XZ' ? 1 : 2;
      const origin = v3(bounds.min).lerp(v3(bounds.max), .5).setComponent(i, feature.offset ?? 0);
      return [{ label: 'Extrude depth', axis: BASIS[i], origin: origin.toArray(), value: feature.height, signed: true, change: (height) => ({ ...feature, height }) }];
    }
    case 'translate': {
      if (!stockBounds) return [];
      const center = v3(stockBounds.min).lerp(v3(stockBounds.max), .5);
      return BASIS.map((axis, i) => {
        const origin = center.clone().add(v3(feature.by)).setComponent(i, stockBounds.max[i]);
        return { label: `Move ${'XYZ'[i]}`, color: COLORS[i], axis, origin: origin.toArray(), value: feature.by[i],
          signed: true, zeroAllowed: true, change(value: number): Feature {
            const by: Vec3 = [...feature.by]; by[i] = value;
            return { ...feature, by };
          } };
      });
    }
    case 'shell': {
      const normal = feature.open === 'YZ' ? 0 : feature.open === 'XZ' ? 1 : 2;
      const remaining = faces?.filter((f) => f.kind === 'plane' &&
        !(Math.abs(f.axis[normal]) > .99999 && Math.abs(f.center[normal] - feature.at) < .0001));
      // Place the measure on a retained face, from the original outside surface towards its offset wall.
      const face = remaining?.reduce<FaceInfo | undefined>((largest, f) => !largest || f.area_mm2 > largest.area_mm2 ? f : largest, undefined);
      return face ? [{ label: 'Wall thickness', origin: face.center, axis: v3(face.axis).normalize().negate().toArray(),
        value: feature.thickness, change: (thickness) => ({ ...feature, thickness }) }] : [];
    }
    default: return [];
  }
}
