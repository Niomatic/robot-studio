import { Line } from '@react-three/drei';
import { useMemo } from 'react';
import { Quaternion, Vector3 } from 'three';
import { parseThread } from '@core/drawing/thread';
import type { Vec3 } from '@core/types';
import type { ShaftThread } from './types';

/** Display convention on the nominal shaft. Only a modeled thread changes the exported solid. */
export function CosmeticThread({ feature }: { feature: ShaftThread }) {
  const points = useMemo(() => {
    if (feature.representation === 'modeled' || !feature.length) return null;
    let spec;
    try { spec = parseThread(feature.thread); } catch { return null; }
    const turns = feature.length / spec.pitch;
    // Dense cosmetic threads read better as end rings than as aliased strokes.
    const rings = turns > 80;
    const steps = rings ? 40 : Math.max(12, Math.ceil(turns * 24));
    const radius = spec.nominal / 2 + Math.min(.025, spec.pitch * .025);
    return (rings ? [0, feature.length] : [0]).map((end) => Array.from({ length: steps + 1 }, (_, i): Vec3 => {
      const t = i / steps;
      const angle = t * (rings ? 1 : turns) * 2 * Math.PI;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius, rings ? end : t * feature.length];
    }));
  }, [feature.thread, feature.length, feature.representation]);
  if (!points) return null;
  return <group position={feature.at} quaternion={new Quaternion().setFromUnitVectors(new Vector3(0,0,1), new Vector3(...feature.axis).normalize())}>
    {points.map((line, i) => <Line key={i} points={line} color="#536f8d" lineWidth={1.1} transparent opacity={.85} raycast={() => {}} />)}
  </group>;
}
