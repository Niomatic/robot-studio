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
  faces: BuiltMesh;
  /** Feature edges as line segments — what makes a solid read as CAD rather than a blob. */
  edges: THREE.BufferGeometry;
}

const loaded = new Map<string, SolidGeometry>();
const requested = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Metals look like metal; everything else (prints, acrylic, unknown) like plastic. */
const lookOf = (def: ModuleDef): MaterialKind => TEMPLATE_MATERIALS.find((m) => m.name === def.manufacturing?.material)?.kind ?? (def.manufacturing ? 'plastic' : 'metal');

async function load(key: string, hash: string, color: string, material: MaterialKind): Promise<void> {
  const res = await fetch(`http://127.0.0.1:${client.port}/mesh/${hash}`);
  if (!res.ok) return; // stays "requested": the quick shape keeps standing in, and we do not hammer the server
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

  loaded.set(key, { faces: { material, geometry: faces }, edges });
  version++;
  listeners.forEach((fn) => fn());
}

/** The kernel mesh of a module, or null while it is on its way / when the module has none. */
export function useSolid(def: ModuleDef): SolidGeometry | null {
  useSyncExternalStore(subscribe, () => version);
  const hash = def.solid?.derived?.hash;
  if (!hash) return null;
  const color = def.solid!.color ?? '#aeb4be';
  const material = lookOf(def);
  const key = `${hash}|${color}|${material}`;
  if (!requested.has(key)) {
    requested.add(key);
    void load(key, hash, color, material).catch(() => undefined);
  }
  return loaded.get(key) ?? null;
}

export const EDGE_MATERIAL = new THREE.LineBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.6 });
