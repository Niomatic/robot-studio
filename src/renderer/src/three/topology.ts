import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { FaceInfo, SolidDerived, Topology } from '@core/solid';
import { moduleFeatures } from '@core/solidShape';
import type { ModuleDef } from '@core/types';
import { client } from '@/state/api';

export interface GeometrySnapshot {
  moduleId: string;
  featureIdentity: string;
  hash: string;
  derived: SolidDerived;
  topology: Topology;
}

export interface FaceSelection {
  partId: string;
  face: number;
  hash?: string;
}

interface GeometryState {
  snapshot: GeometrySnapshot | null;
  error?: string;
}

const known = new Map<string, GeometryState>();
const listeners = new Set<() => void>();
let version = 0;
let generation = 0;
const changed = () => { version++; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const identity = (def: ModuleDef) => `${def.id}|${JSON.stringify(moduleFeatures(def))}`;

client.onStatus(() => {
  generation++;
  known.clear();
  changed();
});

/** One immutable mesh/topology identity for catalog and custom parts; old replies cannot fill a new connection's cache. */
export function useGeometry(def: ModuleDef, enabled = true): GeometrySnapshot | null {
  const revision = useSyncExternalStore(subscribe, () => version);
  const features = useMemo(() => JSON.stringify(moduleFeatures(def)), [def]);
  const key = `${def.id}|${features}`;
  useEffect(() => {
    if (!enabled || known.has(key) || !client.isOpen) return;
    const state: GeometryState = { snapshot: null };
    const current = generation;
    known.set(key, state);
    void client.call<GeometrySnapshot>('solid.geometry', { moduleId: def.id }).then(
      (snapshot) => {
        if (generation !== current || known.get(key) !== state) return;
        if (!geometryMatchesDefinition(snapshot, def.id, features)) {
          known.delete(key);
          changed();
          return;
        }
        state.snapshot = snapshot;
        changed();
      },
      (error: Error) => {
        if (generation !== current || known.get(key) !== state) return;
        state.error = error.message;
        changed();
      },
    );
  }, [key, features, enabled, def.id, revision]);
  return enabled ? known.get(key)?.snapshot ?? null : null;
}

export const geometryFailure = (def: ModuleDef): string | undefined => known.get(identity(def))?.error;

/** The face that was picked on a part of this module, as far as this window already knows its solid. */
export const knownFace = (def: ModuleDef, pick: FaceSelection): FaceInfo | null => faceFromPick(known.get(identity(def))?.snapshot ?? null, pick, pick.partId);

/** A module ID alone is not enough when another agent edits it before the request reaches the server. */
export function geometryMatchesDefinition(snapshot: GeometrySnapshot, moduleId: string, features: string): boolean {
  return snapshot.moduleId === moduleId && snapshot.featureIdentity === features && snapshot.derived.hash === snapshot.hash;
}

/** The face a real triangle of the matching display mesh belongs to. */
export function faceOfTriangle(topology: Topology, triangle: number): number {
  if (!Number.isInteger(triangle) || triangle < 0 || triangle * 3 >= topology.indices) return -1;
  const index = triangle * 3;
  return topology.faceRanges.findIndex(([start, count]) => index >= start && index + 3 <= start + count);
}

/** A saved array index is meaningful only for the exact snapshot on which the person picked it. */
export function faceFromPick(snapshot: GeometrySnapshot | null, pick: FaceSelection | null, partId: string): FaceInfo | null {
  if (!snapshot || !pick || pick.partId !== partId || pick.hash !== snapshot.hash || !Number.isInteger(pick.face) || pick.face < 0) return null;
  return snapshot.topology.faces[pick.face] ?? null;
}
