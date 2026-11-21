import { useState } from 'react';
import type { FaceInfo, Feature } from '@core/solid';
import type { Bounds } from '@core/types';
import { DimensionGrip } from './DimensionGrip';
import { AngleGrip } from './AngleGrip';
import { featureDimensions } from './featureDimensions';
import type { DimensionSnap } from './dimensionSnap';

export function FeatureGrips({ feature, bounds, stockBounds, faces, snap, allowFaceDrag = true, onChange, onDrag }: {
  feature: Feature; bounds?: Bounds; snap: DimensionSnap; allowFaceDrag?: boolean; onChange(feature: Feature): void; onDrag(active: boolean): void;
  stockBounds?: Bounds; faces?: FaceInfo[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  if (feature.op === 'rotate' || feature.op === 'revolve') return <AngleGrip feature={feature} stockBounds={stockBounds} onChange={onChange} onDrag={onDrag} />;
  const dimensions = featureDimensions(feature, bounds, stockBounds, faces);
  return <>{dimensions.map(({ change, ...dimension }) =>
    <DimensionGrip key={dimension.label} {...dimension} faceSize={allowFaceDrag ? dimension.faceSize : undefined} snap={snap}
      alwaysShow={dimensions.length === 1} selected={selected === dimension.label}
      onSelect={() => setSelected(dimension.label)} onDrag={onDrag} onChange={(value) => onChange(change(value))} />)}</>;
}
