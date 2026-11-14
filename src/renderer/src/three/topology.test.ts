import { describe, expect, it, vi } from 'vitest';
import type { Topology } from '@core/solid';
import { faceFromPick, faceOfTriangle, geometryMatchesDefinition, type GeometrySnapshot } from './topology';

vi.mock('@/state/api', () => ({ client: { onStatus: () => () => undefined, isOpen: false } }));

const topology: Topology = {
  faces: [
    { kind: 'plane', center: [0, 0, 5], axis: [0, 0, 1], area_mm2: 100 },
    { kind: 'plane', center: [0, 0, -5], axis: [0, 0, -1], area_mm2: 100 },
  ],
  edges: [], faceRanges: [[0, 3], [3, 6]], edgeRanges: [], indices: 9,
};
const snapshot: GeometrySnapshot = {
  moduleId: 'bearing.test', featureIdentity: 'features-a', hash: 'snapshot-a', topology,
  derived: { hash: 'snapshot-a', bounds: { min: [-5, -5, -5], max: [5, 5, 5] }, volume_mm3: 1000, centerOfMass: [0, 0, 0], triangles: 3 },
};

describe('hash-bound CAD face selection', () => {
  it('refuses a reply for definition B when the caller captured A, so undo cannot reuse B under the A key', () => {
    const reply = { ...snapshot, featureIdentity: 'features-b', hash: 'snapshot-b', derived: { ...snapshot.derived, hash: 'snapshot-b' } };
    expect(geometryMatchesDefinition(reply, snapshot.moduleId, 'features-a')).toBe(false);
    expect(geometryMatchesDefinition(snapshot, snapshot.moduleId, 'features-a')).toBe(true);
    expect(geometryMatchesDefinition(snapshot, 'another.module', 'features-a')).toBe(false);
    expect(geometryMatchesDefinition({ ...snapshot, derived: { ...snapshot.derived, hash: 'another-mesh' } }, snapshot.moduleId, 'features-a')).toBe(false);
  });

  it('maps actual triangle offsets across face ranges and refuses missing or invalid triangles', () => {
    expect([0, 1, 2].map((triangle) => faceOfTriangle(topology, triangle))).toEqual([0, 1, 1]);
    for (const triangle of [-1, 0.5, 3, Infinity, NaN]) expect(faceOfTriangle(topology, triangle)).toBe(-1);
    expect(faceOfTriangle({ ...topology, faceRanges: [[0, 1]] }, 0)).toBe(-1);
  });

  it('accepts a face only on the same part and exact geometry snapshot', () => {
    const picked = { partId: 'B1', face: 1, hash: snapshot.hash };
    expect(faceFromPick(snapshot, picked, 'B1')).toEqual(topology.faces[1]);
    expect(faceFromPick(snapshot, picked, 'B2')).toBeNull();
    expect(faceFromPick(null, picked, 'B1')).toBeNull();
    expect(faceFromPick(snapshot, null, 'B1')).toBeNull();
    expect(faceFromPick(snapshot, { ...picked, hash: undefined }, 'B1')).toBeNull();
  });

  it('rejects stale hashes even when counts and array indices happen to match', () => {
    const picked = { partId: 'B1', face: 0, hash: 'snapshot-a' };
    const changed = { ...snapshot, hash: 'snapshot-b', topology: { ...topology, faces: [...topology.faces].reverse() } };
    expect(changed.topology.indices).toBe(snapshot.topology.indices);
    expect(faceFromPick(changed, picked, 'B1')).toBeNull();
    for (const face of [-1, 0.5, 2, Infinity]) expect(faceFromPick(snapshot, { ...picked, face }, 'B1')).toBeNull();
  });
});
