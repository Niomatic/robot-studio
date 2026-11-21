import { useCallback, useMemo, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { poseMatrix } from '@core/math';
import type { ModuleDef, Vec3 } from '@core/types';
import { MATERIALS, buildModule, moduleEdges } from './build';
import { solidOf } from './solidMesh';

/**
 * Small pictures of parts, for lists (the Build place's Buy and Make sheets): the part alone, from the front-right
 * and a little above, on a clear ground so it sits on either theme. One WebGL context draws them all, one picture a
 * task so a list never stalls the window, and each is kept as a PNG for the session: a list of fifty parts is
 * fifty images, not fifty 3D views. The same renderer draws a scene of parts where they stand in the robot — a
 * sub-assembly, or a step of putting it together with where its parts go faded round them (brief 214).
 */

/** The picture's side in pixels: twice the largest tile it is shown in. */
const SIZE = 128;
/** From where a part is looked at: the front-right, a little from above — as its Details show it first. */
const FROM = new THREE.Vector3(1, -1.25, 0.8).normalize();
const UP = new THREE.Vector3(0, 0, 1);
/** How much of the picture the part may fill. */
const FILL = 0.84;

interface Job {
  key: string;
  size: [number, number];
  /** What is drawn, and the box it is framed on. */
  build(p: Painter): Promise<{ group: THREE.Group; frame: THREE.Box3 }>;
}

const pictures = new Map<string, string>();
const queue: Job[] = [];
const listeners = new Map<string, Set<() => void>>();
let drawing: string | undefined;

interface Painter {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  edges: THREE.LineBasicMaterial;
  /** Where a step's parts go, in a scene: there, but out of the way — a breath of a body and its edges. */
  ghost: THREE.MeshStandardMaterial;
  ghostEdges: THREE.LineBasicMaterial;
  /** The edges of what a scene is about, when something is faded round it: so it stands out in any colour. */
  focusEdges: THREE.LineBasicMaterial;
}
let painter: Painter | null | undefined;

function usePictureUrl(key: string | undefined): string | null {
  const subscribe = useCallback((notify: () => void) => {
    if (key === undefined) return () => {};
    const subscribed = listeners.get(key) ?? new Set();
    listeners.set(key, subscribed);
    subscribed.add(notify);
    return () => {
      subscribed.delete(notify);
      if (!subscribed.size) listeners.delete(key);
    };
  }, [key]);
  return useSyncExternalStore(subscribe, () => key === undefined ? '' : pictures.get(key) ?? null);
}

/** The one renderer, made the first time a picture is asked for; null where the window cannot draw (no WebGL). */
function paint(): Painter | null {
  if (painter !== undefined) return painter;
  try {
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, canvas: document.createElement('canvas') });
    gl.setPixelRatio(1);
    gl.setSize(SIZE, SIZE, false);
    gl.setClearColor(0x000000, 0);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    // A room to reflect: without it metal parts read black.
    const pmrem = new THREE.PMREMGenerator(gl);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(300, -400, 600);
    scene.add(key);
    painter = {
      gl,
      scene,
      camera: new THREE.PerspectiveCamera(24, 1, 1, 1000),
      edges: new THREE.LineBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.4 }),
      ghost: new THREE.MeshStandardMaterial({ color: 0x8a94a6, transparent: true, opacity: 0.07, depthWrite: false, roughness: 0.9 }),
      ghostEdges: new THREE.LineBasicMaterial({ color: 0x8a94a6, transparent: true, opacity: 0.32, depthWrite: false }),
      focusEdges: new THREE.LineBasicMaterial({ color: 0x2f7dff }),
    };
  } catch (e) {
    console.warn('[robot-studio] no pictures of parts:', e);
    painter = null;
  }
  return painter;
}

/** Stands the camera where the box fills the picture: every corner inside it, across and up. */
function frame(camera: THREE.PerspectiveCamera, box: THREE.Box3): void {
  const center = box.getCenter(new THREE.Vector3());
  const right = new THREE.Vector3().crossVectors(UP, FROM).normalize();
  const up = new THREE.Vector3().crossVectors(FROM, right);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * FILL;
  let distance = 0;
  for (let i = 0; i < 8; i++) {
    const corner = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(center);
    distance = Math.max(distance, corner.dot(FROM) + Math.max(Math.abs(corner.dot(right)) / camera.aspect, Math.abs(corner.dot(up))) / tan);
  }
  distance = Math.max(distance, 1);
  camera.position.copy(center).addScaledVector(FROM, distance);
  camera.up.copy(UP);
  camera.near = distance / 50;
  camera.far = distance * 50;
  camera.lookAt(center);
  camera.updateProjectionMatrix();
}

/** One part as drawn: its kernel solid when it has one, else its simple shapes; faded when it is a ghost. */
async function partObject(def: ModuleDef, p: Painter, look: 'plain' | 'ghost' | 'focus' = 'plain'): Promise<THREE.Group> {
  const solid = await solidOf(def);
  const group = new THREE.Group();
  const edges = look === 'ghost' ? p.ghostEdges : look === 'focus' ? p.focusEdges : p.edges;
  // The geometry is the module's own, kept by build.ts and solidMesh.ts: only the group is made here.
  if (solid) {
    group.add(new THREE.Mesh(solid.faces.geometry, look === 'ghost' ? p.ghost : MATERIALS[solid.faces.material]));
    group.add(new THREE.LineSegments(solid.edges, edges));
  } else {
    for (const m of buildModule(def)) group.add(new THREE.Mesh(m.geometry, look === 'ghost' ? p.ghost : MATERIALS[m.material]));
    group.add(new THREE.LineSegments(moduleEdges(def), edges));
  }
  return group;
}

async function draw(job: Job): Promise<string> {
  const p = paint();
  if (!p) return '';
  const { group, frame: box } = await job.build(p);
  if (box.isEmpty()) return '';
  const [w, h] = job.size;
  p.gl.setSize(w, h, false);
  p.camera.aspect = w / h;
  frame(p.camera, box);
  p.scene.add(group);
  try {
    p.gl.render(p.scene, p.camera);
    return p.gl.domElement.toDataURL('image/png');
  } finally {
    p.scene.remove(group);
  }
}

/** Draws what is waiting, one picture a task. */
function work(): void {
  if (drawing !== undefined) return;
  const next = queue.shift();
  if (!next) return;
  drawing = next.key;
  void draw(next)
    .catch((e: Error) => {
      console.warn(`[robot-studio] no picture of ${next.key}:`, e);
      return '';
    })
    .then((url) => {
      pictures.set(next.key, url);
      drawing = undefined;
      listeners.get(next.key)?.forEach((notify) => notify());
      setTimeout(work, 0);
    });
}

/** The picture a job draws, as a data URL; null while it is waiting or being drawn, '' when it cannot be. */
function pictureOf(job: Job): string | null {
  const url = pictures.get(job.key);
  if (url !== undefined) return url;
  if (drawing !== job.key && !queue.some((q) => q.key === job.key)) {
    queue.push(job);
    if (drawing === undefined && queue.length === 1) setTimeout(work, 0);
  }
  return null;
}

/** A short name for a long one (djb2): a scene's key names every solid in it. */
export function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Edited solids and parts built from primitives each get a fresh picture. */
const partKeys = new WeakMap<ModuleDef, string>();
function keyOf(def: ModuleDef): string {
  const cached = partKeys.get(def);
  if (cached !== undefined) return cached;
  const shape = def.solid?.derived?.hash ?? hash(JSON.stringify(def.geometry));
  const key = `${def.id}|${shape}|${def.solid?.color ?? ''}|${def.solid?.material ?? def.manufacturing?.material ?? ''}`;
  partKeys.set(def, key);
  return key;
}

/** The picture of a part as a data URL; null while it is being drawn, '' when it cannot be. */
export function partPicture(def: ModuleDef): string | null {
  return pictureOf({
    key: keyOf(def),
    size: [SIZE, SIZE],
    build: async (p) => {
      const group = await partObject(def, p);
      return { group, frame: new THREE.Box3().setFromObject(group) };
    },
  });
}

/** The picture of a part in a component: drawn when first shown, then kept. */
export function usePartPicture(def: ModuleDef | undefined): string | null {
  const url = usePictureUrl(def && keyOf(def));
  return def && url === null ? partPicture(def) : url;
}

/** A part of a scene: its module, where it stands in the robot, and whether it is only there to say where (faded). */
export interface ScenePart {
  def: ModuleDef;
  position: Vec3;
  rotation: Vec3;
  ghost?: boolean;
}

const scenePictureKey = (key: string, parts: ScenePart[], size: [number, number]) =>
  `scene|${key}|${size.join('x')}|${hash(parts.map((part) => keyOf(part.def)).join(','))}`;

/**
 * Parts where they stand in the robot, drawn together from the front-right: a sub-assembly, or a step of putting the
 * robot together — its parts in their colours with blue edges, where they go faded round them. Framed on what is not faded.
 * `size` is the picture's in pixels (twice what it is shown at). Kept under `key`, which says what it shows.
 */
export function scenePicture(key: string, parts: ScenePart[], size: [number, number]): string | null {
  return pictureOf({
    key: scenePictureKey(key, parts, size),
    size,
    build: async (p) => {
      const group = new THREE.Group();
      const focus = new THREE.Box3();
      const faded = parts.some((s) => s.ghost);
      for (const part of parts) {
        const object = await partObject(part.def, p, part.ghost ? 'ghost' : faded ? 'focus' : 'plain');
        // As a position and a turn, not a matrix set by hand: three carries a hand-set matrix into the world only when told to.
        poseMatrix(part.position, part.rotation).decompose(object.position, object.quaternion, object.scale);
        // What is faded is drawn after what it is round, so that it never hides it.
        if (part.ghost) object.traverse((o) => (o.renderOrder = 1));
        group.add(object);
        if (!part.ghost) focus.union(new THREE.Box3().setFromObject(object));
      }
      return { group, frame: focus.isEmpty() ? new THREE.Box3().setFromObject(group) : focus };
    },
  });
}

/** A scene picture in a component; null while it is drawn. */
export function useScenePicture(key: string, parts: ScenePart[] | null, size: [number, number]): string | null {
  const [width, height] = size;
  const pictureKey = useMemo(() => parts?.length ? scenePictureKey(key, parts, [width, height]) : undefined, [key, parts, width, height]);
  const url = usePictureUrl(pictureKey);
  return parts?.length && url === null ? scenePicture(key, parts, size) : url;
}
