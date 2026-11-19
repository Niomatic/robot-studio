import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { boardCarriers } from '@core/boardModule';
import { geometryBounds } from '@core/geometry';
import { pickedAs } from '@/features/robot/partEvents';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';
import { useApp, useLookup } from '@/state/store';
import { useAnnotate } from './annotateStore';

/**
 * The notes for the agent in a 3D view of the robot (brief 209): while annotating, the part a click would pick is lit purple under
 * the pointer; while a note on a part is opened from the queue, a leader rises from that part to a rippling purple ring, so it is
 * plain which part the note is about.
 */

/** What a hit of the 3D view's pointer is drawn by: a part by itself, or one copy of a batch. */
interface Drawn { mesh: THREE.Mesh; instance?: number }

/** A part (or a copy in a batch) that answers a click: one made see-through or hidden does not, and is passed through. */
const clickable = (o: THREE.Object3D): boolean => !!(o as THREE.Object3D & { __r3f?: { handlers?: Record<string, unknown> } }).__r3f?.handlers?.onClick;

/** The part a ray meets first among those a click would pick, as a click would pick it: a part on a circuit board is its board. */
function partUnder(robot: THREE.Object3D, raycaster: THREE.Raycaster): string | null {
  for (const hit of raycaster.intersectObject(robot, true)) {
    for (let o: THREE.Object3D | null = hit.object; o && o !== robot; o = o.parent) {
      const part = o.userData.part as string | undefined, parts = o.userData.parts as { id: string }[] | undefined;
      if (!part && !parts) continue;
      if (!clickable(o)) break;
      const id = part ?? (hit.instanceId !== undefined ? parts?.[hit.instanceId]?.id : undefined);
      if (id) return pickedAs(id).id;
      break;
    }
  }
  return null;
}

/** Every mesh the view draws for these parts: their own meshes, or their copy in a batch. */
function drawnOf(robot: THREE.Object3D, ids: Set<string>): Drawn[] {
  const out: Drawn[] = [];
  robot.traverse((o) => {
    const part = o.userData.part as string | undefined, parts = o.userData.parts as { id: string }[] | undefined;
    if (part && ids.has(part)) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) out.push({ mesh: m as THREE.Mesh }); });
    else if (parts) parts.forEach((p, i) => { if (ids.has(p.id)) for (const m of o.children) if ((m as THREE.InstancedMesh).isInstancedMesh) out.push({ mesh: m as THREE.Mesh, instance: i }); });
  });
  return out;
}

/**
 * The part under the pointer, lit purple: the same shapes drawn over it, see-through, wherever the part is drawn now. Drawn
 * without React: what draws a part changes as it is picked (a batch, or by itself), so its meshes are found again each frame.
 */
function HoverHalo({ robot }: { robot: RefObject<THREE.Group | null> }) {
  const { gl, camera, raycaster, invalidate } = useThree();
  const project = useApp((s) => s.project);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: .38, depthTest: false, depthWrite: false }), []);
  const group = useMemo(() => new THREE.Group(), []);
  const pool = useRef<THREE.Mesh[]>([]);
  const lit = useRef<Set<string> | null>(null);
  const instance = useMemo(() => new THREE.Matrix4(), []);
  useEffect(() => () => material.dispose(), [material]);

  // What is lit: the part a click would pick; a circuit board with all it carries — a click picks them as one (brief 189).
  const light = (id: string | null) => {
    const was = lit.current;
    if ((was ? [...was][0] : null) === id) return;
    const set = id ? new Set([id]) : null;
    if (id && project) for (const [carried, board] of boardCarriers(project)) if (board === id) set!.add(carried);
    lit.current = set;
    invalidate();
  };

  useEffect(() => {
    const el = gl.domElement;
    let frame = 0, at: { x: number; y: number } | null = null;
    const look = () => {
      frame = 0;
      if (!at || !robot.current) return;
      const rect = el.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((at.x - rect.left) / rect.width) * 2 - 1, -((at.y - rect.top) / rect.height) * 2 + 1), camera);
      light(partUnder(robot.current, raycaster));
    };
    const move = (e: PointerEvent) => {
      // While a button is held the view is turned or a part dragged: nothing is lit.
      if (e.buttons) { at = null; light(null); return; }
      at = { x: e.clientX, y: e.clientY };
      frame ||= requestAnimationFrame(look);
    };
    const leave = () => { at = null; light(null); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(frame); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); light(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, raycaster, robot, project]);

  useFrame(() => {
    const drawn = lit.current && robot.current ? drawnOf(robot.current, lit.current) : [];
    while (pool.current.length < drawn.length) {
      const halo = new THREE.Mesh(undefined, material);
      halo.matrixAutoUpdate = false;
      halo.renderOrder = 15;
      halo.raycast = () => {};
      group.add(halo);
      pool.current.push(halo);
    }
    pool.current.forEach((halo, k) => {
      const one = drawn[k];
      halo.visible = !!one;
      if (!one) return;
      halo.geometry = one.mesh.geometry;
      halo.matrix.copy(one.mesh.matrixWorld);
      if (one.instance !== undefined) {
        (one.mesh as THREE.InstancedMesh).getMatrixAt(one.instance, instance);
        halo.matrix.multiply(instance);
      }
    });
  });
  return <primitive object={group} />;
}

/** A note on this part is open from the queue: a leader up and to the right of the part, ending in a ring that ripples. */
function NotePin3D({ id }: { id: string }) {
  const layer = usePoseLayer();
  const lookup = useLookup();
  const part = useApp((s) => s.project?.parts.find((p) => p.id === id));
  const own = useMemo(() => {
    const def = part && lookup(part.moduleId);
    if (!def) return null;
    const box = geometryBounds(def.geometry);
    return new THREE.Box3(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max));
  }, [part, lookup]);
  const anchor = useRef<THREE.Group>(null);
  const box = useMemo(() => new THREE.Box3(), []), stands = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({ invalidate }) => {
    const at = anchor.current;
    if (!at || !own || !layer.standsOf(id, stands)) return;
    box.copy(own).applyMatrix4(stands);
    const x = (box.min.x + box.max.x) / 2, y = (box.min.y + box.max.y) / 2, z = box.max.z;
    if (Math.abs(at.position.x - x) + Math.abs(at.position.y - y) + Math.abs(at.position.z - z) > .01) { at.position.set(x, y, z); invalidate(); }
  });
  if (!own) return null;
  return (
    <group ref={anchor}>
      <Html zIndexRange={[25, 0]} style={{ pointerEvents: 'none' }}>
        <svg className="note-pin3d" width="96" height="84" viewBox="0 0 96 84" aria-hidden>
          <circle className="dot" cx="4" cy="80" r="3.5" />
          <path className="leader" d="M4 80 L46 38 L70 38" />
          <circle className="ripple" cx="78" cy="38" r="8" />
          <circle className="ripple late" cx="78" cy="38" r="8" />
          <circle className="ring" cx="78" cy="38" r="8" />
          <path className="mark" d="M74.5 35.5h7M74.5 38.5h5" />
        </svg>
      </Html>
    </group>
  );
}

/** Mounted in the canvas of every 3D view of the robot, beside its parts. */
export function AnnotateScene3D({ robot }: { robot: RefObject<THREE.Group | null> }) {
  const mode = useAnnotate((s) => s.mode);
  const editing = useAnnotate((s) => (s.composer?.at === 'tray' && s.composer.target.kind === 'part' ? s.composer.target.ids?.[0] ?? null : null));
  return (
    <>
      {mode && <HoverHalo robot={robot} />}
      {editing && <NotePin3D key={editing} id={editing} />}
    </>
  );
}
