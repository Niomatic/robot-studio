import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, Mesh, MeshBasicMaterial, QuadraticBezierCurve3, TubeGeometry, Vector3, type Group } from 'three';
import { useApp } from '@/state/store';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';
import { bandColor, bandRadius, bandSag, pullWords, tensionOf } from './grabModel';
import { heldPoint } from './PhysicsGrab';
import './grab.css';

const nothing = () => null;

/**
 * The elastic band the robot is held by (brief 198), drawn over everything: a glowing tube from the held point to the
 * hand, thinning as it stretches, sagging while slack, warming from blue to amber to red as it pulls harder; a ring
 * where it holds the robot, a ring where the hand is, and beside the hand how hard it pulls.
 */
export function GrabBand({ robot }: { robot: RefObject<Group | null> }) {
  const grab = useApp((s) => s.simGrab);
  const pull = useApp((s) => s.simFrame?.grab);
  const layer = usePoseLayer();
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const core = useRef<Mesh>(null);
  const glow = useRef<Mesh>(null);
  const anchor = useRef<Group>(null);
  const hand = useRef<Group>(null);
  const label = useRef<Group>(null);
  const colour = useMemo(() => new Color(), []);
  const [from, to, mid] = useMemo(() => [new Vector3(), new Vector3(), new Vector3()], []);

  // The tubes are made again every frame: the last ones are let go when the band goes.
  const tubes = useRef<TubeGeometry[]>([]);
  const held = !!grab;
  useEffect(() => () => {
    tubes.current.forEach((g) => g.dispose());
    tubes.current = [];
  }, [held]);

  useFrame(({ clock }) => {
    const group = robot.current;
    if (!grab || !group || !core.current || !glow.current) return;
    if (!heldPoint(group, layer, grab.part, grab.local, from)) return;
    const frame = useApp.getState().simFrame;
    to.set(grab.target[0] - (frame?.position[0] ?? 0), grab.target[1] - (frame?.position[1] ?? 0), grab.target[2]);
    const length = from.distanceTo(to);
    const tension = pull ? tensionOf(pull.force, pull.weight) : 0;
    mid.copy(from).add(to).multiplyScalar(0.5);
    mid.z -= bandSag(length, tension);
    const curve = new QuadraticBezierCurve3(from, mid, to);
    const radius = bandRadius(length);
    tubes.current.forEach((g) => g.dispose());
    tubes.current = [new TubeGeometry(curve, 28, radius, 10, false), new TubeGeometry(curve, 28, radius * 2.8, 10, false)];
    [core.current.geometry, glow.current.geometry] = tubes.current;
    colour.setRGB(...bandColor(tension));
    for (const mesh of [core.current, glow.current]) (mesh.material as MeshBasicMaterial).color.copy(colour);
    // The rings face the camera, and the hand's breathes while it is held.
    const breathe = 1 + 0.08 * Math.sin(clock.elapsedTime * 5);
    anchor.current?.position.copy(from);
    anchor.current?.quaternion.copy(camera.quaternion);
    hand.current?.position.copy(to);
    hand.current?.quaternion.copy(camera.quaternion);
    hand.current?.scale.setScalar(breathe);
    label.current?.position.copy(to);
    for (const ring of [anchor.current, hand.current]) ring?.children.forEach((c) => c.name !== 'dot' && ((c as Mesh).material as MeshBasicMaterial).color.copy(colour));
    invalidate();
  });

  if (!grab) return null;
  const words = pull ? pullWords(pull.force, pull.weight) : null;
  const tension = pull ? tensionOf(pull.force, pull.weight) : 0;
  return (
    <group raycast={nothing}>
      <mesh ref={glow} renderOrder={40} raycast={nothing}>
        <meshBasicMaterial transparent opacity={0.2} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={core} renderOrder={41} raycast={nothing}>
        <meshBasicMaterial transparent opacity={0.95} depthTest={false} depthWrite={false} />
      </mesh>
      <group ref={anchor}>
        <mesh renderOrder={42} raycast={nothing}>
          <circleGeometry args={[3.2, 24]} />
          <meshBasicMaterial transparent opacity={0.95} depthTest={false} depthWrite={false} />
        </mesh>
        <mesh renderOrder={42} raycast={nothing}>
          <ringGeometry args={[5.5, 7, 32]} />
          <meshBasicMaterial transparent opacity={0.55} depthTest={false} depthWrite={false} />
        </mesh>
      </group>
      <group ref={hand}>
        <mesh renderOrder={42} raycast={nothing}>
          <ringGeometry args={[7, 9.4, 40]} />
          <meshBasicMaterial transparent opacity={0.9} depthTest={false} depthWrite={false} />
        </mesh>
        <mesh renderOrder={42} raycast={nothing}>
          <ringGeometry args={[12, 13, 40]} />
          <meshBasicMaterial transparent opacity={0.3} depthTest={false} depthWrite={false} />
        </mesh>
        <mesh name="dot" renderOrder={42} raycast={nothing}>
          <circleGeometry args={[2, 16]} />
          <meshBasicMaterial color="#ffffff" depthTest={false} depthWrite={false} />
        </mesh>
      </group>
      <group ref={label}>
        {words && (
          <Html zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div className="grab-chip" style={{ ['--pull' as string]: `rgb(${bandColor(tension).map((c) => Math.round(c * 255)).join(' ')})` }}>
              <b>{words.force}</b>
              <span>{words.share}</span>
              <i>
                <em style={{ width: `${Math.min(100, (tension / 2.5) * 100)}%` }} />
              </i>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
