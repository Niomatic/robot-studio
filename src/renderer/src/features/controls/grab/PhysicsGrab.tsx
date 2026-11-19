import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { Matrix4, Plane, Raycaster, Vector2, Vector3, type Group } from 'three';
import type { Vec3 } from '@core/types';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { partOfHit } from '@/features/robot/batch/hit';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';

/** What the robot's group hands the grab while it may be held. */
export interface GrabHandle {
  onPointerDown(e: ThreeEvent<PointerEvent>): void;
  onPointerOver(e: ThreeEvent<PointerEvent>): void;
  onPointerOut(e: ThreeEvent<PointerEvent>): void;
}

/** The band's far end is never pulled further into the ground than this, mm. */
const FLOOR = -15;
/** The band is told where the hand is at most this often, ms. */
const SEND_MS = 16;

/** Where a point of the scene is in the engine's world: the view keeps the robot in the middle and slides the ground instead. */
const toWorld = (p: Vector3): Vec3 => {
  const frame = useApp.getState().simFrame;
  return [p.x + (frame?.position[0] ?? 0), p.y + (frame?.position[1] ?? 0), Math.max(FLOOR, p.z)];
};

/** Where the held point of `part` is in the scene now: the part as it is drawn, the point in its own frame. */
export function heldPoint(robot: Group, layer: ReturnType<typeof usePoseLayer>, part: string, local: Vec3, out: Vector3): boolean {
  const stands = new Matrix4();
  if (!layer.standsOf(part, stands)) return false;
  out.set(local[0], local[1], local[2]).applyMatrix4(stands).applyMatrix4(robot.matrixWorld);
  return true;
}

/**
 * The robot held with the mouse under physics (brief 198): a press on any part takes hold of the point under the
 * pointer, and a drag pulls that point by an elastic band towards the pointer — in the plane facing the camera
 * through the point — while the engine does the rest; let go, the band is gone and the robot falls. Orbiting stops
 * while the robot is held. Lives in the canvas: it hands the robot's group its handlers through `handle`.
 */
export function PhysicsGrab({ handle, robot }: { handle: MutableRefObject<GrabHandle | null>; robot: RefObject<Group | null> }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const setEvents = useThree((s) => s.setEvents);
  const layer = usePoseLayer();
  const stop = useRef<(() => void) | null>(null);

  // Leaving (Physics off, Grab off, control mode left) lets go.
  useEffect(
    () => () => {
      stop.current?.();
      handle.current = null;
      gl.domElement.style.cursor = '';
    },
    [gl, handle],
  );
  // The physics ending by itself lets go too.
  useEffect(() => useApp.subscribe((s) => !s.simFrame && stop.current?.()), []);

  handle.current = {
    onPointerOver: (e) => !stop.current && partOfHit(e) && (gl.domElement.style.cursor = 'grab'),
    onPointerOut: () => !stop.current && (gl.domElement.style.cursor = ''),
    onPointerDown(e) {
      const part = partOfHit(e);
      const group = robot.current;
      if (e.nativeEvent.button !== 0 || stop.current || !part || !group || !useApp.getState().simFrame) return;
      e.stopPropagation();
      const stands = new Matrix4();
      if (!layer.standsOf(part, stands)) return;
      const p = e.point.clone().applyMatrix4(group.matrixWorld.clone().invert()).applyMatrix4(stands.invert());
      const local: Vec3 = [p.x, p.y, p.z];
      const held = { part, local };
      let target = toWorld(e.point);
      let timer = 0;
      const send = () => {
        timer = 0;
        void client.call('sim.grab', { ...held, target }).catch(() => stop.current?.());
      };
      useApp.setState({ simGrab: { ...held, target } });
      send();
      if (controls) controls.enabled = false;
      // The hand follows the pointer by itself: until it lets go the view need not look for what is under it.
      setEvents({ enabled: false });
      gl.domElement.style.cursor = 'grabbing';

      const raycaster = new Raycaster();
      const at = new Vector3();
      const move = (ev: PointerEvent) => {
        const box = gl.domElement.getBoundingClientRect();
        raycaster.setFromCamera(new Vector2(((ev.clientX - box.left) / box.width) * 2 - 1, 1 - ((ev.clientY - box.top) / box.height) * 2), camera);
        // The plane facing the camera through the held point as it is now: the pointer pulls in the screen's directions.
        if (!heldPoint(group, layer, part, local, at)) return;
        const facing = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), at);
        const hit = raycaster.ray.intersectPlane(facing, new Vector3());
        if (!hit) return;
        target = toWorld(hit);
        useApp.setState({ simGrab: { ...held, target } });
        if (!timer) timer = window.setTimeout(send, SEND_MS);
      };
      const up = () => stop.current?.();
      stop.current = () => {
        window.clearTimeout(timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        void client.call('sim.grab', null).catch(() => undefined);
        useApp.setState({ simGrab: null });
        if (controls) controls.enabled = true;
        setEvents({ enabled: true });
        gl.domElement.style.cursor = '';
        stop.current = null;
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };
  return null;
}
