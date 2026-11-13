import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Raycaster, Vector2, Vector3 } from 'three';
import type { JointMate } from '@core/joints';
import type { Vec3 } from '@core/types';
import { useApp } from '@/state/store';
import { continued, grabTravel } from '@/features/robot/bodyTravel';
import { useJointPose } from '@/features/robot/useJointPose';

/** Smaller cursor movements than this are a click, not a drag (px). */
const SLOP = 3;

interface BodyDrag {
  onPointerDown(e: ThreeEvent<PointerEvent>): void;
  onPointerOver(): void;
  onPointerOut(): void;
}

/**
 * Lets the parts a joint carries be dragged by their bodies: the point that was grabbed
 * follows the cursor, but only the way the joint allows. `taken` says the cursor is on
 * something that has the drag already (the joint's ring).
 */
export function useBodyDrag(mate: JointMate, anchor: Vec3, axis: Vec3, taken: () => boolean): BodyDrag {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const pose = useJointPose(mate);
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

  return {
    onPointerOver: () => !stop.current && cursorOn('grab'),
    onPointerOut: () => !stop.current && cursorOn(''),
    onPointerDown(e) {
      if (e.nativeEvent.button !== 0 || taken() || stop.current) return;
      e.stopPropagation();
      const { joint } = mate;
      const direction = new Vector3(...axis).normalize();
      const pivot = new Vector3(...anchor);
      const grabbed = e.point.clone();
      const from = new Vector2(e.nativeEvent.clientX, e.nativeEvent.clientY);
      const raycaster = new Raycaster();
      let travelled = 0;
      let dragging = false;
      // Orbiting would fight the drag; it comes back when the part is let go.
      if (controls) controls.enabled = false;
      cursorOn('grabbing');

      const move = (ev: PointerEvent) => {
        if (!dragging && from.distanceTo(new Vector2(ev.clientX, ev.clientY)) < SLOP) return;
        dragging = true;
        const box = gl.domElement.getBoundingClientRect();
        raycaster.setFromCamera(new Vector2(((ev.clientX - box.left) / box.width) * 2 - 1, 1 - ((ev.clientY - box.top) / box.height) * 2), camera);
        const now = grabTravel(joint.type, pivot, direction, grabbed, raycaster.ray);
        if (now === null) return;
        travelled = joint.type === 'revolute' ? continued(now, travelled) : now;
        pose.show(travelled, useApp.getState().snap ? 5 : 1);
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
        cursorOn('');
        stop.current = null;
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };
}
