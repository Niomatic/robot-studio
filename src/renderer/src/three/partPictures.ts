import { useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ModuleDef } from '@core/types';
import { MATERIALS, buildModule, moduleEdges } from './build';
import { solidOf } from './solidMesh';

/**
 * Small pictures of parts, for lists (the Build place's Buy and Make sheets): the part alone, from the front-right
 * and a little above, on a clear ground so it sits on either theme. One WebGL context draws them all, one picture a
 * task so a list never stalls the window, and each is kept as a PNG for the session: a list of fifty parts is
 * fifty images, not fifty 3D views.
 */

/** The picture's side in pixels: twice the largest tile it is shown in. */
const SIZE = 128;
/** From where a part is looked at: the front-right, a little from above — as its Details show it first. */
const FROM = new THREE.Vector3(1, -1.25, 0.8).normalize();
const UP = new THREE.Vector3(0, 0, 1);
/** How much of the picture the part may fill. */
const FILL = 0.84;

const pictures = new Map<string, string>();
const queue: { key: string; def: ModuleDef }[] = [];
const listeners = new Set<() => void>();
let version = 0;
let working = false;

interface Painter {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  edges: THREE.LineBasicMaterial;
}
let painter: Painter | null | undefined;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const told = () => {
  version++;
  listeners.forEach((fn) => fn());
};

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
    painter = { gl, scene, camera: new THREE.PerspectiveCamera(24, 1, 1, 1000), edges: new THREE.LineBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.4 }) };
  } catch (e) {
    console.warn('[robot-studio] no pictures of parts:', e);
    painter = null;
  }
  return painter;
}

/** Stands the camera where the part's box fills the picture: every corner inside it, across and up. */
function frame(camera: THREE.PerspectiveCamera, box: THREE.Box3): void {
  const center = box.getCenter(new THREE.Vector3());
  const right = new THREE.Vector3().crossVectors(UP, FROM).normalize();
  const up = new THREE.Vector3().crossVectors(FROM, right);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * FILL;
  let distance = 0;
  for (let i = 0; i < 8; i++) {
    const corner = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(center);
    distance = Math.max(distance, corner.dot(FROM) + Math.max(Math.abs(corner.dot(right)), Math.abs(corner.dot(up))) / tan);
  }
  distance = Math.max(distance, 1);
  camera.position.copy(center).addScaledVector(FROM, distance);
  camera.up.copy(UP);
  camera.near = distance / 50;
  camera.far = distance * 50;
  camera.lookAt(center);
  camera.updateProjectionMatrix();
}

/** Draws one part: its kernel solid when it has one, else its simple shapes. */
async function draw(def: ModuleDef): Promise<string> {
  const p = paint();
  if (!p) return '';
  const solid = await solidOf(def);
  const group = new THREE.Group();
  if (solid) {
    group.add(new THREE.Mesh(solid.faces.geometry, MATERIALS[solid.faces.material]));
    group.add(new THREE.LineSegments(solid.edges, p.edges));
  } else {
    for (const m of buildModule(def)) group.add(new THREE.Mesh(m.geometry, MATERIALS[m.material]));
    group.add(new THREE.LineSegments(moduleEdges(def), p.edges));
  }
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return '';
  frame(p.camera, box);
  p.scene.add(group);
  try {
    p.gl.render(p.scene, p.camera);
    return p.gl.domElement.toDataURL('image/png');
  } finally {
    // The geometry is the module's own, kept by build.ts and solidMesh.ts: only the group goes.
    p.scene.remove(group);
  }
}

/** Draws what is waiting, one picture a task. */
function work(): void {
  if (working) return;
  const next = queue.shift();
  if (!next) return;
  working = true;
  void draw(next.def)
    .catch((e: Error) => {
      console.warn(`[robot-studio] no picture of ${next.def.id}:`, e);
      return '';
    })
    .then((url) => {
      pictures.set(next.key, url);
      working = false;
      told();
      setTimeout(work, 0);
    });
}

/** A picture is kept by the part and the exact solid it shows: a part that changes gets a new one. */
const keyOf = (def: ModuleDef) => `${def.id}|${def.solid?.derived?.hash ?? 'shape'}|${def.solid?.color ?? ''}`;

/** The picture of a part as a data URL; null while it is being drawn, '' when it cannot be. */
export function partPicture(def: ModuleDef): string | null {
  const key = keyOf(def);
  const url = pictures.get(key);
  if (url !== undefined) return url;
  if (!queue.some((q) => q.key === key)) {
    queue.push({ key, def });
    setTimeout(work, 0);
  }
  return null;
}

/** The picture of a part in a component: drawn when first shown, then kept. */
export function usePartPicture(def: ModuleDef | undefined): string | null {
  useSyncExternalStore(subscribe, () => version);
  return def ? partPicture(def) : '';
}
