import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { isInside } from '@core/assembly';
import { boardCarriers } from '@core/boardModule';
import { groupOf } from '@core/groups';
import { DEG2RAD } from '@core/math';
import { dispatch, useApp, useLookup } from '@/state/store';
import { knownFace } from '@/three/topology';
import { partOfHit } from '@/features/robot/batch/hit';
import { FOV, standAt, standoff } from '@/features/robot/projection';
import { faceOn, nearestSquare, panned, turned, viewable, viewDirection } from './orient';
import { viewPointer, type ViewOp } from './viewBus';

/** Where the view stands: what it looks at, the direction toward the camera, and how far a perspective camera would be. */
interface Pose {
  target: THREE.Vector3;
  dir: THREE.Vector3;
  dist: number;
}

const HALF = Math.tan((FOV * DEG2RAD) / 2);
/** How long the camera takes to get there (ms): a new view is followed with the eye, a step is quick. */
// A view chosen on the cube is quick: one view after another is looked at (brief 195).
const MS: Record<Exclude<ViewOp['kind'], 'hide' | 'show'>, number> = { view: 320, look: 200, normal: 320, turn: 180, pan: 140, zoom: 140 };
/** Nearer than this (mm) the view does not zoom. */
const NEAREST = 5;

/** Whether a thing of the scene is drawn (a hidden part is in the scene, not shown). */
const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));

/**
 * What the keys of the 3D view do to it (brief 144): standard views, Normal To, turning, moving and zooming the
 * camera — eased, so the eye can follow — and hiding or showing the part under the pointer. Lives in the canvas;
 * the keys reach it as `rs:view` events. It also keeps where the pointer is over the view, for menus and Tab.
 */
export function ViewKeys() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const lookup = useLookup();
  const live = useRef({ camera, controls, scene, size, invalidate, lookup });
  live.current = { camera, controls, scene, size, invalidate, lookup };
  // The move under way: its goal, so that a key held down adds up from where the last press was going.
  const tween = useRef<{ goal: Pose; frame: number } | null>(null);

  useEffect(() => {
    const el = gl.domElement;
    const stop = () => {
      if (tween.current) cancelAnimationFrame(tween.current.frame);
      tween.current = null;
    };
    const move = (e: PointerEvent) => Object.assign(viewPointer, { x: e.clientX, y: e.clientY, over: true, rect: el.getBoundingClientRect() });
    const leave = () => void (viewPointer.over = false);
    viewPointer.rect = el.getBoundingClientRect();
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    // The person takes the view with the mouse, or asks for it to be fitted: the keys' move gives way.
    el.addEventListener('pointerdown', stop);
    window.addEventListener('rs:fit', stop);

    const now = (): Pose | null => {
      const { camera, controls, size } = live.current;
      if (!controls) return null;
      const target = controls.target.clone();
      const away = camera.position.clone().sub(target);
      return { target, dir: away.lengthSq() > 1e-9 ? away.normalize() : viewDirection('isometric'), dist: standoff(camera, target, size.height) };
    };
    const put = (pose: Pose) => {
      const { camera, controls, size, invalidate } = live.current;
      if (!controls) return;
      standAt(camera, pose.target, pose.dir, pose.dist, size.height);
      controls.target.copy(pose.target);
      controls.update();
      invalidate();
    };
    const animate = (from: Pose, goal: Pose, ms: number) => {
      stop();
      if (ms <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return put(goal);
      const turn = new THREE.Quaternion().setFromUnitVectors(from.dir, goal.dir);
      const start = performance.now();
      const step = () => {
        const t = Math.min(1, (performance.now() - start) / ms);
        if (t >= 1) {
          tween.current = null;
          return put(goal);
        }
        const e = 1 - (1 - t) ** 3;
        put({ target: from.target.clone().lerp(goal.target, e), dir: viewable(from.dir.clone().applyQuaternion(new THREE.Quaternion().slerp(turn, e))), dist: from.dist * (goal.dist / from.dist) ** e });
        tween.current = { goal, frame: requestAnimationFrame(step) };
      };
      tween.current = { goal, frame: requestAnimationFrame(step) };
    };

    // Normal To: straight at the face picked with Pick faces; with none, the nearest of the six square views.
    const normalTo = (dir: THREE.Vector3): THREE.Vector3 => {
      const s = useApp.getState();
      const pick = s.pickedFace;
      const part = pick && s.project?.parts.find((p) => p.id === pick.partId);
      const def = part && live.current.lookup(part.moduleId);
      const info = pick && def ? knownFace(def, pick) : null;
      let drawn: THREE.Object3D | undefined;
      if (info) live.current.scene.traverse((o) => void (drawn ??= o.userData.part === pick!.partId ? o : undefined));
      if (!info || !drawn) return viewDirection(nearestSquare(dir));
      const axis = new THREE.Vector3(...info.axis).applyQuaternion(drawn.getWorldQuaternion(new THREE.Quaternion()));
      return faceOn(axis, info.kind === 'cylinder', dir);
    };

    const goalOf = (op: Exclude<ViewOp, { kind: 'hide' | 'show' }>, at: Pose): Pose => {
      const base = { target: at.target.clone(), dir: at.dir.clone(), dist: at.dist };
      switch (op.kind) {
        case 'view':
          return { ...base, dir: viewDirection(op.view) };
        case 'look':
          return { ...base, dir: viewable(new THREE.Vector3(...op.from)) };
        case 'normal':
          return { ...base, dir: normalTo(base.dir) };
        case 'turn':
          return { ...base, dir: turned(base.dir, op.left, op.up) };
        case 'pan':
          return { ...base, target: panned(base.target, base.dir, op.right, op.up, 2 * base.dist * HALF) };
        case 'zoom':
          return { ...base, dist: Math.max(NEAREST, base.dist * op.factor) };
      }
    };

    // What lies under the pointer, nearest first — hidden parts too: they are in the scene, only not drawn.
    const ray = new THREE.Raycaster();
    const under = (): { id: string; drawn: boolean }[] => {
      const r = viewPointer.rect;
      if (!r || !viewPointer.over) return [];
      ray.setFromCamera(new THREE.Vector2(((viewPointer.x - r.left) / r.width) * 2 - 1, -((viewPointer.y - r.top) / r.height) * 2 + 1), live.current.camera);
      return ray.intersectObjects(live.current.scene.children, true).flatMap((hit) => {
        const id = partOfHit(hit);
        return id ? [{ id, drawn: shown(hit.object) }] : [];
      });
    };
    // Only what a click would reach: a part of the sub-assembly that is open, in a group that is not see-through. What sits on
    // a circuit board reaches its board: the two are one component (brief 189).
    const reachable = (id: string) => {
      const s = useApp.getState();
      const board = s.project && boardCarriers(s.project).get(id);
      const part = s.project?.parts.find((p) => p.id === (board ?? id));
      const def = part && live.current.lookup(part.moduleId);
      return part && def && isInside(s.project!, part, s.focusAssembly) && s.groupView[groupOf(part, def)] !== 'faded' ? part : undefined;
    };
    // SolidWorks' Tab hides the part under the pointer; Shift+Tab shows every hidden part there.
    const hide = () => {
      const hit = under().find((h) => h.drawn && reachable(h.id));
      if (hit) void dispatch({ type: 'part.update', id: reachable(hit.id)!.id, patch: { visible: false } });
    };
    const show = () => {
      for (const id of new Set(under().flatMap((h) => { const part = h.drawn ? undefined : reachable(h.id); return part?.visible === false ? [part.id] : []; }))) void dispatch({ type: 'part.update', id, patch: { visible: true } });
    };

    const onView = (e: Event) => {
      const op = (e as CustomEvent<ViewOp>).detail;
      if (op.kind === 'hide') return hide();
      if (op.kind === 'show') return show();
      const from = now();
      if (from) animate(from, goalOf(op, tween.current?.goal ?? from), op.kind === 'turn' && op.instant ? 0 : MS[op.kind]);
    };
    window.addEventListener('rs:view', onView);
    return () => {
      stop();
      window.removeEventListener('rs:view', onView);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointerdown', stop);
      window.removeEventListener('rs:fit', stop);
      Object.assign(viewPointer, { over: false, rect: null });
    };
  }, [gl]);

  return null;
}
