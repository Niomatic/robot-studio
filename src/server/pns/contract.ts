import type { RoutedTrace, RoutedVia } from '@core/boardCircuit';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Vec2 } from '@core/types';
import type { NativeRouteMeasurements, NativeRouteMode } from '@core/pcbNativeRouting';

/** Integer nanometres, board top-left origin, +Y down. */
export type PnsPoint = [number, number];

export interface PnsTrace {
  id: string;
  sourceId?: string;
  netId: string;
  layer: PcbCopperLayer;
  widthNm: number;
  pointsNm: [PnsPoint, PnsPoint];
}

/** All vias in the current canonical model span every enabled copper layer. */
export interface PnsVia {
  id: string;
  sourceId?: string;
  netId: string;
  atNm: PnsPoint;
  drillNm: number;
  diameterNm: number;
}

export interface PnsHead {
  layer: PcbCopperLayer;
  netId: string;
  widthNm: number;
  pointsNm: PnsPoint[];
}

export interface PnsCandidate {
  status: 'routing' | 'idle' | 'blocked';
  activeLayer?: PcbCopperLayer;
  traces: PnsTrace[];
  vias: PnsVia[];
  heads?: PnsHead[];
  metrics?: PnsMetrics;
  connections?: PnsPadConnection[];
}
export interface PnsPadConnection { netId: string; fromPadId: string; toPadId: string }

export interface PnsMetrics {
  mode: NativeRouteMode;
  positiveNetId?: string;
  negativeNetId?: string;
  lengthNm?: number;
  positiveLengthNm?: number;
  negativeLengthNm?: number;
  skewNm?: number;
  targetNm?: number;
  toleranceNm?: number;
  tuningStatus?: 'too-short' | 'too-long' | 'tuned';
}
export interface PnsPair { positiveNetId: string; negativeNetId: string; gapNm: number; viaGapNm: number }
export interface PnsTuning { targetNm: number; toleranceNm: number; spacingNm: number; minAmplitudeNm: number; maxAmplitudeNm: number }
export interface PnsActiveRoute { mode: NativeRouteMode; netIds: string[]; widthNm: number; pair?: PnsPair; tuning?: PnsTuning }

export interface PnsSnapshot {
  sizeNm: PnsPoint;
  layerZNm?: number[];
  layers: PcbCopperLayer[];
  nets: { id: string; name: string; minWidthNm: number; preferredWidthNm?: number; maxWidthNm?: number; clearanceNm?: number; viaDrillNm?: number; viaDiameterNm?: number }[];
  pads: {
    id: string;
    key: string;
    netId: string | null;
    atNm: PnsPoint;
    sizeNm: PnsPoint;
    drillNm: number;
    shape: 'circle' | 'rect' | 'oval';
    rotation: number;
  }[];
  holes: { id: string; atNm: PnsPoint; diameterNm: number }[];
  traces: PnsTrace[];
  vias: PnsVia[];
  keepouts?: { id: string; layers: PcbCopperLayer[]; polygonNm: { outer: PnsPoint[]; holes: PnsPoint[][] }; tracks: boolean; vias: boolean; pads: boolean; pours: boolean }[];
  rules: { clearanceNm: number; edgeClearanceNm: number; viaDrillNm: number; viaDiameterNm: number };
}

export interface ValidatedPnsCandidate {
  status: PnsCandidate['status'];
  activeLayer?: PcbCopperLayer;
  traces: (RoutedTrace & { id: string; sourceId?: string; netId: string })[];
  vias: (RoutedVia & { id: string; sourceId?: string; netId: string })[];
  heads?: { layer: PcbCopperLayer; netId: string; width: number; points: Vec2[] }[];
  measurements?: NativeRouteMeasurements;
  connections?: PnsPadConnection[];
}

export const NM_PER_MM = 1_000_000;
export const lengthToNm = (value: number): number => {
  const nm = Math.round(value * NM_PER_MM);
  if (!Number.isSafeInteger(nm)) throw new Error('PNS length must fit safe integer nanometres.');
  return nm;
};
export const toNm = (value: number): number => {
  const nm = lengthToNm(value);
  if (nm < -2_147_483_648 || nm > 2_147_483_647) throw new Error('PNS geometry exceeds signed 32-bit native nanometre coordinates.');
  return nm;
};
export const pointToNm = (point: Vec2): PnsPoint => [toNm(point[0]), toNm(point[1])];
