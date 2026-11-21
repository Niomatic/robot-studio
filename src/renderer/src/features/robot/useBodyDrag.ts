import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { chainTo, reach } from '@core/ik';
import { clampJointValue, type JointMate } from '@core/joints';
import type { Vec3 } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { partOfHit } from '@/features/robot/batch/hit';
import { continued, grabTravel } from '@/features/robot/bodyTravel';
import { usePosePreview } from '@/features/robot/useJointPose';
import { settingNow } from '@/state/settings';

/** Smaller cursor movements than this are a click, not a drag (px). */
const SLOP = 3;

export interface BodyDrag {
  onPointerDown(e: ThreeEvent<PointerEvent>): void;
  onPointerOver(e: ThreeEvent<PointerEvent>): void;
  onPointerOut(e: ThreeEvent<PointerEvent>): void;
}

/**
 * Lets the parts a joint carries be dragged by their bodies. A plain drag moves the one
 * joint the selection hangs on: the grabbed point follows the cursor around (or along)
 * that joint's axis. A Shift-drag moves the whole limb: every joint between the grabbed
 * part and the body turns so that the grabbed point follows the cursor (inverse
 * kinematics). Either way nothing leaves its joints or their limits. `carried` are the parts
 * the joint moves: the events of every part of the view come here, and only theirs count.
 * `taken` says the cursor is on something that has the drag already (the joint's ring).
 */
export function useBodyDrag(mate: JointMate, anchor: Vec3, axis: Vec3, carried: ReadonlySet<string>, taken: () => boolean): BodyDrag {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const setEvents = useThree((s) => s.setEvents);
  const lookup = useLookup();
  const pose = usePosePreview();
  const stop = useRef<(() => void) | null>(null);
  const cursorOn = (style: string) => {
    gl.domElement.style.cursor = style;
  };
  // Leaving the view (another selection, another place) ends a drag and gives the cursor back.
  useEffect(
    () => () => {
      stop.current?.();
      gl.domElement.style.cursor = '';
    },
    [gl],
  );

  const mine = (e: ThreeEvent<PointerEvent>) => carried.has(partOfHit(e) ?? '');
  return {
    onPointerOver: (e) => !stop.current && mine(e) && cursorOn('grab'),
    onPointerOut: (e) => !stop.current && mine(e) && cursorOn(''),
    onPointerDown(e) {
      if (e.nativeEvent.button !== 0 || taken() || stop.current || !mine(e)) return;
      e.stopPropagation();
      const { joint } = mate;
      const direction = new Vector3(...axis).normalize();
      const pivot = new Vector3(...anchor);
      const grabbed = e.point.clone();
      const from = new Vector2(e.nativeEvent.clientX, e.nativeEvent.clientY);
      const raycaster = new Raycaster();
      // Shift: the limb. Its joints, and the plane the grabbed point is dragged in (facing the camera).
      const part = e.nativeEvent.shiftKey ? partOfHit(e) : undefined;
      const limb = part ? chainTo(useApp.getState().project!, lookup, part) : [];
      const facing = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), grabbed);
      let reached: number[] | undefined;
      let travelled = 0;
      let dragging = false;
      // Orbiting would fight the drag; it comes back when the part is let go.
      if (controls) controls.enabled = false;
      cursorOn('grabbing');

      const move = (ev: PointerEvent) => {
        if (!dragging && from.distanceTo(new Vector2(ev.clientX, ev.clientY)) < SLOP) return;
        // The drag follows the pointer by itself: until the part is let go the view need not look for what is under it at every move.
        if (!dragging) setEvents({ enabled: false });
        dragging = true;
        const box = gl.domElement.getBoundingClientRect();
        raycaster.setFromCamera(new Vector2(((ev.clientX - box.left) / box.width) * 2 - 1, 1 - ((ev.clientY - box.top) / box.height) * 2), camera);
        if (limb.length > 1) {
          const target = raycaster.ray.intersectPlane(facing, new Vector3());
          if (!target) return;
          reached = reach(limb, grabbed, target, reached).values;
          pose.show(Object.fromEntries(limb.map((link, i) => [link.mate.id, Math.round(reached![i] * 10) / 10])));
          return;
        }
        const now = grabTravel(joint.type, pivot, direction, grabbed, raycaster.ray);
        if (now === null) return;
        travelled = joint.type === 'prismatic' ? now : continued(now, travelled);
        // Snap steps are the person's settings — or the project's (brief 180): degrees for a turning joint, mm for a sliding one.
        const step = useApp.getState().snap ? settingNow(joint.type === 'prismatic' ? 'robot.snapMove' : 'robot.snapJoint') : 1;
        pose.show({ [mate.id]: clampJointValue(joint, Math.round((joint.value + travelled) / step) * step) });
      };
      const up = () => {
        stop.current?.();
        if (dragging) pose.store();
      };
      stop.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (controls) controls.enabled = true;
        setEvents({ enabled: true });
        cursorOn('');
        stop.current = null;
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };
}
