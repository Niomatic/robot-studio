import { Line } from '@react-three/drei';
import { useMemo } from 'react';
import type { Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import type { ProfileFeature } from '../profileFeature';
import { DimensionGrip } from '../preview/DimensionGrip';
import type { DimensionSnap } from '../preview/dimensionSnap';
import { rectangleEdgePoints, resizeSketchSide } from './sketchGeometry';
import { onSketchPlane, profileRing } from './modelProfile';
import { SketchPointDrag } from './SketchPointDrag';

export function ModelSketchGrips({ feature, snap, onChange, onDrag }: {
  feature: ProfileFeature; snap: DimensionSnap; onChange(sketch: Sketch): void; onDrag(active: boolean): void;
}) {
  const profile = feature.sketch;
  const plane = feature.op === 'extrude' ? feature.plane ?? 'XY' : 'XZ';
  const offset = feature.op === 'extrude' ? feature.offset ?? 0 : 0;
  const ring = useMemo(() => {
    const points = profileRing(profile).map((p) => onSketchPlane(plane, p, offset));
    return points.length ? [...points, points[0]] : [];
  }, [plane, offset, profile]);
  const sides = profile.type === 'rect' ? rectangleEdgePoints(profile) : [];
  return <>
    {ring.length > 1 && <Line points={ring} color="#4d8aff" lineWidth={2.5} depthTest={false} depthWrite={false} renderOrder={13} raycast={() => {}} />}
    {profile.type === 'rect' && sides.map((_, side) => {
      const axis: Vec2 = side === 0 ? [0, -1] : side === 1 ? [1, 0] : side === 2 ? [0, 1] : [-1, 0];
      const label = ['Bottom sketch edge', 'Right sketch edge', 'Top sketch edge', 'Left sketch edge'][side];
      return <DimensionGrip key={side} label={label} origin={onSketchPlane(plane, sides[(side + 2) % 4], offset)}
        axis={onSketchPlane(plane, axis)} value={side % 2 ? profile.width : profile.height} snap={snap} onDrag={onDrag}
        onChange={(d) => { const next = resizeSketchSide(profile, side, d); if (next) onChange(next); }} />;
    })}
    {profile.type === 'circle' && <DimensionGrip label="Sketch radius" origin={onSketchPlane(plane, profile.at ?? [0, 0], offset)}
      axis={onSketchPlane(plane, [1, 0])} value={profile.radius} snap={snap} onDrag={onDrag} onChange={(radius) => onChange({ ...profile, radius })} />}
    {(profile.type === 'polygon' || profile.type === 'spline') && <SketchPointDrag profile={profile} plane={plane} offset={offset} snap={snap} onDrag={onDrag} onChange={onChange} />}
  </>;
}
