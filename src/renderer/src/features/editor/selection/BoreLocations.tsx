import { useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import type { Topology } from '@core/solid';

// Keep small openings legible in a full-part view. The locator fades away as the actual bore fills its place.
const vertex = `
  attribute vec3 otherEnd;
  attribute float radius;
  uniform float heightPx, dpr;
  varying float strength;
  void main() {
    vec4 a = modelViewMatrix * vec4(position, 1.), b = modelViewMatrix * vec4(otherEnd, 1.);
    gl_Position = projectionMatrix * (a.z > b.z ? a : b);
    float diameter = heightPx * projectionMatrix[1][1] * radius / gl_Position.w;
    strength = 1. - smoothstep(16., 24., diameter);
    gl_PointSize = 29. * dpr;
  }`;
const fragment = `
  varying float strength;
  void main() {
    vec2 p = abs(gl_PointCoord - .5);
    float d = length(p);
    float ring = 1. - smoothstep(.018, .049, abs(d - .405));
    float ticks = (1. - smoothstep(.015, .047, min(p.x, p.y))) * smoothstep(.43, .46, d);
    float a = max(ring, ticks) * strength;
    if (a < .02) discard;
    gl_FragColor = vec4(.12, .4, .97, a);
  }`;

export function BoreLocations({ topology, faces }: { topology: Topology; faces: number[] }) {
  const height = useThree((s) => s.size.height), dpr = useThree((s) => s.viewport.dpr);
  const attributes = useMemo(() => {
    const positions: number[] = [], ends: number[] = [], radii: number[] = [];
    for (const index of faces) {
      const face = topology.faces[index];
      if (!face.hole || !face.radius) continue;
      positions.push(...(face.rims?.[0] ?? face.center));
      ends.push(...(face.rims?.[1] ?? face.center));
      radii.push(face.radius);
    }
    return { positions: new Float32Array(positions), ends: new Float32Array(ends), radii: new Float32Array(radii) };
  }, [faces, topology]);
  const uniforms = useMemo(() => ({ heightPx: { value: height }, dpr: { value: dpr } }), [height, dpr]);
  if (!attributes.radii.length) return null;
  return <points raycast={() => {}} renderOrder={15} frustumCulled={false}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[attributes.positions, 3]} />
      <bufferAttribute attach="attributes-otherEnd" args={[attributes.ends, 3]} />
      <bufferAttribute attach="attributes-radius" args={[attributes.radii, 1]} />
    </bufferGeometry>
    <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthTest={false} depthWrite={false} />
  </points>;
}
