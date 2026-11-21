import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plane, Vector3, type Points } from 'three';
import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import { dimensionStep, snapDimension, type DimensionSnap } from '../preview/dimensionSnap';
import { handlesOf, reshape } from './sketchGeometry';
import { onSketchPlane, inSketchPlane } from './modelProfile';
import { ProjectedOverlay } from '@/three/ProjectedOverlay';

type Chain = Extract<Sketch, { type: 'polygon' | 'spline' }>;

/** One GPU point cloud keeps even a long spline editable. Pick tolerance is constant in screen pixels. */
export function SketchPointDrag({ profile, plane, offset, snap, onDrag, onChange }: {
  profile: Chain; plane: PlaneName; offset: number; snap: DimensionSnap; onDrag(active: boolean): void; onChange(profile: Sketch): void;
}) {
  const { camera, size, viewport } = useThree();
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const [active, setActive] = useState<number | null>(null);
  const [edgeOn, setEdgeOn] = useState<number | null>(null);
  const points = useMemo(() => handlesOf(profile).map((p) => onSketchPlane(plane, p, offset)), [profile, plane, offset]);
  const positions = useMemo(() => new Float32Array(points.flat()), [points]);
  const workplane = useMemo(() => new Plane(new Vector3(...onSketchPlane(plane, [0, 0], 1)), -offset), [plane, offset]);
  const drag = useRef<{ index: number; correction: Vec2; step: number; controlsEnabled?: boolean } | null>(null);
  const projected = useMemo(() => new Vector3(), []);
  const hit = useMemo(() => new Vector3(), []);
  useFrame(() => {
    if (edgeOn !== null && points[edgeOn] && Math.abs(projected.set(...points[edgeOn]).sub(camera.position).normalize().dot(workplane.normal)) >= .025) setEdgeOn(null);
  });
  const raycast: Points['raycast'] = function (this: Points, raycaster, hits) {
    const pointer = raycaster.ray.at(1, hit).project(camera);
    let closest = -1, threshold = 81;
    points.forEach((p, i) => {
      projected.set(...p).project(camera);
      const dx = (projected.x - pointer.x) * size.width / 2, dy = (projected.y - pointer.y) * size.height / 2;
      const distance = dx * dx + dy * dy;
      if (Math.abs(projected.z) <= 1 && distance < threshold) { closest = i; threshold = distance; }
    });
    if (closest >= 0) {
      const point = new Vector3(...points[closest]);
      hits.push({ point, distance: camera.position.distanceTo(point), object: this, index: closest });
    }
  };
  function down(e: ThreeEvent<PointerEvent>) {
    if (e.button !== 0 || e.index == null) return;
    if (Math.abs(e.ray.direction.dot(workplane.normal)) < .025) { setEdgeOn(e.index); return; }
    if (!e.ray.intersectPlane(workplane, hit)) return;
    e.stopPropagation();
    const [u, v] = inSketchPlane(plane, hit.toArray()), [a, b] = inSketchPlane(plane, points[e.index]);
    drag.current = { index: e.index, correction: [a - u, b - v], controlsEnabled: controls?.enabled,
      step: dimensionStep(snap, viewport.getCurrentViewport(camera, hit).width / size.width) };
    if (controls) controls.enabled = false;
    (e.target as Element).setPointerCapture(e.pointerId);
    setActive(e.index);
    onDrag(true);
  }
  function move(e: ThreeEvent<PointerEvent>) {
    const d = drag.current;
    if (!d || !e.ray.intersectPlane(workplane, hit)) return;
    e.stopPropagation();
    const [u, v] = inSketchPlane(plane, hit.toArray());
    const p: Vec2 = [snapDimension(u + d.correction[0], d.step), snapDimension(v + d.correction[1], d.step)];
    const current = inSketchPlane(plane, points[d.index]);
    if (current[0] === p[0] && current[1] === p[1]) return;
    const next = reshape(profile, d.index, p);
    if (next) onChange(next);
  }
  function release() {
    if (!drag.current) return;
    if (controls) controls.enabled = drag.current.controlsEnabled ?? true;
    drag.current = null;
    onDrag(false);
    setActive(null);
  }
  useEffect(() => () => { if (controls && drag.current) controls.enabled = drag.current.controlsEnabled ?? true; }, [controls]);
  return <>
    <points raycast={raycast} frustumCulled={false} renderOrder={18} onPointerDown={down} onPointerMove={move}
      onPointerUp={(e) => { if (drag.current) { e.stopPropagation(); release(); (e.target as Element).releasePointerCapture(e.pointerId); } }}
      onLostPointerCapture={release} onPointerCancel={release}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#2765ef" size={8} sizeAttenuation={false} depthTest={false} depthWrite={false} />
    </points>
    {active != null && points[active] && <ProjectedOverlay position={points[active]} front>
      <span className="cad-depth-label">{inSketchPlane(plane, points[active]).map((n, i) => plane[i] + ' ' + Number(n.toFixed(4))).join(' · ')} mm</span>
    </ProjectedOverlay>}
    {edgeOn != null && points[edgeOn] && <ProjectedOverlay position={points[edgeOn]} front>
      <span className="cad-depth-label">Use {plane === 'XY' ? 'Top' : plane === 'XZ' ? 'Front' : 'Right'} view to drag this point</span>
    </ProjectedOverlay>}
  </>;
}
