import type { DistanceResult } from '@core/clearance';
import type { Vec3 } from '@core/types';
import type { PairQuery } from './Kernel';
import type { Replicad } from './occt';

type Body = import('replicad').Shape3D;

/** OCCT's geometric confusion is 1e-7 mm; shared volume below 1e-6 mm³ counts as touching. */
const TOUCH_MM = 1e-7;
const OVERLAP_MM3 = 1e-6;

function pointTuple(point: { X(): number; Y(): number; Z(): number; delete(): void }): Vec3 {
  try {
    return [point.X(), point.Y(), point.Z()];
  } finally {
    point.delete();
  }
}

/** OCCT supplies the distance and points; a boolean intersection distinguishes contact from shared volume. */
export function pairDistance(r: Replicad, a: Body, b: Body, move: PairQuery['move']): DistanceResult {
  let placed = b.clone();
  const tool = new r.DistanceTool();
  let common: Body | null = null;
  try {
    if (Math.abs(move.angle) > 1e-9) placed = placed.rotate(move.angle, [0, 0, 0], move.axis);
    placed = placed.translate(move.by);
    const query = tool.wrapped;
    query.LoadS1(a.wrapped);
    query.LoadS2(placed.wrapped);
    if (!query.Perform() || !query.IsDone() || query.NbSolution() < 1) throw new Error('The geometry kernel did not find a minimum distance.');
    const distance = query.Value();
    if (!Number.isFinite(distance) || distance < 0) throw new Error('The geometry kernel returned an invalid minimum distance.');
    const pointA = pointTuple(query.PointOnShape1(1));
    const pointB = pointTuple(query.PointOnShape2(1));
    if (![...pointA, ...pointB].every(Number.isFinite)) throw new Error('The geometry kernel returned invalid closest points.');
    if (distance > TOUCH_MM) return { status: 'separated', distance_mm: distance, pointA, pointB };
    common = a.intersect(placed);
    const properties = r.measureShapeVolumeProperties(common);
    let volume: number;
    try {
      volume = properties.volume;
    } finally {
      properties.delete();
    }
    if (!Number.isFinite(volume)) throw new Error('The geometry kernel could not distinguish touching from overlap.');
    return volume > OVERLAP_MM3
      ? { status: 'overlap', distance_mm: 0, pointA, pointB, volume_mm3: volume }
      : { status: 'touching', distance_mm: 0, pointA, pointB };
  } finally {
    common?.delete();
    tool.delete();
    placed.delete();
  }
}
