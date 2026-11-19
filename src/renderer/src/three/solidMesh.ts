import { useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { decodeMesh } from '@core/meshCodec';
import { TEMPLATE_MATERIALS } from '@core/templates';
import type { MaterialKind, ModuleDef } from '@core/types';
import { client } from '@/state/api';
import type { BuiltMesh } from '@/three/build';

/**
 * Display geometry of solid parts. The CAD kernel lives in the server; the UI fetches
 * each mesh once by its hash and keeps the GPU buffers. Until a mesh has arrived (or
 * if it cannot be fetched) the caller draws the module's quick shape instead.
 */

export interface SolidGeometry {
  hash: string;
  faces: BuiltMesh;
  /** Feature edges as line segments — what makes a solid read as CAD rather than a blob. */
  edges: THREE.BufferGeometry;
}

const loaded = new Map<string, SolidGeometry>();
const requested = new Set<string>();
const failures = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

client.onStatus(() => {
  requested.clear();
  failures.clear();
  version++;
  listeners.forEach((fn) => fn());
});

/** Metals look like metal; everything else (prints, acrylic, unknown) like plastic. */
const lookOf = (def: ModuleDef): MaterialKind => def.solid?.material ?? TEMPLATE_MATERIALS.find((m) => m.name === def.manufacturing?.material)?.kind ?? (def.manufacturing ? 'plastic' : def.geometry.primitives[0]?.material ?? 'metal');

async function load(key: string, hash: string, color: string, material: MaterialKind): Promise<void> {
  const res = await fetch(`http://127.0.0.1:${client.port}/mesh/${hash}`);
  if (!res.ok) throw new Error(`The geometry mesh could not be loaded (${res.status}).`);
  const mesh = decodeMesh(await res.arrayBuffer());

  const faces = new THREE.BufferGeometry();
  faces.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  faces.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
  faces.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  // The shared part materials read vertex colours, so one colour is written to every vertex.
  const c = new THREE.Color(color);
  const colors = new Float32Array(mesh.positions.length);
  for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
  faces.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  faces.computeBoundingSphere();

  const edges = new THREE.BufferGeometry();
  edges.setAttribute('position', new THREE.BufferAttribute(mesh.edges, 3));

  loaded.set(key, { hash, faces: { material, geometry: faces }, edges });
  version++;
  listeners.forEach((fn) => fn());
}

/** The loads on their way, so that whoever waits for a mesh waits for the one request there is. */
const pending = new Map<string, Promise<void>>();

/** Asks for the kernel mesh of a module once; the key it is kept under, or null when the module has none. */
function request(def: ModuleDef, snapshotHash?: string | null): string | null {
  const hash = snapshotHash === undefined ? def.solid?.derived?.hash : snapshotHash;
  if (!hash) return null;
  const color = def.solid?.color ?? def.geometry.primitives[0]?.color ?? '#aeb4be';
  const material = lookOf(def);
  const key = `${hash}|${color}|${material}`;
  if (!loaded.has(key) && !requested.has(key)) {
    requested.add(key);
    const done = load(key, hash, color, material).catch((error: Error) => {
      failures.set(hash, error.message);
      version++;
      listeners.forEach((fn) => fn());
    });
    pending.set(key, done);
  }
  return key;
}

/** The kernel mesh of a module, or null while it is on its way / when the module has none. */
export function useSolid(def: ModuleDef, snapshotHash?: string | null): SolidGeometry | null {
  useSyncExternalStore(subscribe, () => version);
  const key = request(def, snapshotHash);
  return key ? loaded.get(key) ?? null : null;
}

/** The kernel mesh of a module once it has arrived; null when the module has none or it cannot be fetched. For code outside React. */
export async function solidOf(def: ModuleDef): Promise<SolidGeometry | null> {
  const key = request(def);
  if (!key) return null;
  await pending.get(key);
  return loaded.get(key) ?? null;
}

export const solidFailure = (hash: string): string | undefined => failures.get(hash);

export const EDGE_MATERIAL = new THREE.LineBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.6 });
