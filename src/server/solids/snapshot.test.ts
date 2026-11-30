import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeMesh, encodeMesh } from '@core/meshCodec';
import type { Feature, Topology } from '@core/solid';
import type { ModuleDef } from '@core/types';
import { localKernel, type KernelApi } from '../kernel/Kernel';
import { ProjectStore } from '../store';
import { SolidService, type GeometrySnapshot } from './SolidService';

const fixtures: { dir: string; store: ProjectStore }[] = [];
const plate = (width = 60): ModuleDef => ({
  id: 'test.snapshot.plate', name: 'Snapshot plate', domain: 'mechanical', category: 'custom', specs: {},
  geometry: { primitives: [{ shape: { type: 'box', size: [width, 40, 10] } }] },
  solid: { features: [{ op: 'box', size: [width, 40, 10] }, { op: 'hole', diameter: 8, at: [10, 0, 0] }] },
});
function setup(kernel: KernelApi = localKernel) {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-snapshot-'));
  const store = new ProjectStore(dir);
  fixtures.push({ dir, store });
  const solids = new SolidService(store, kernel, dir);
  return { dir, store, solids };
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const { dir, store } of fixtures.splice(0)) {
    store.flush();
    if (!dir.startsWith(join(tmpdir(), 'robot-studio-snapshot-'))) throw new Error('Unexpected test cleanup path.');
    rmSync(dir, { recursive: true, force: true });
  }
});

function aligned(snapshot: GeometrySnapshot, bytes: Uint8Array) {
  const mesh = decodeMesh(bytes);
  expect(snapshot.derived.hash).toBe(snapshot.hash);
  expect(snapshot.topology.indices).toBe(mesh.indices.length);
  expect(snapshot.topology.faceRanges.reduce((sum, [, count]) => sum + count, 0)).toBe(mesh.indices.length);
  expect(snapshot.topology.edgeRanges.reduce((sum, [, count]) => sum + count, 0)).toBe(mesh.edges.length / 6);
  // Check each face's actual vertices against the corresponding analytic surface, not just array sizes.
  snapshot.topology.faces.forEach((face, index) => {
    const [start, count] = snapshot.topology.faceRanges[index];
    for (let i = start; i < start + count; i++) {
      const offset = mesh.indices[i] * 3;
      const delta = [0, 1, 2].map((axis) => mesh.positions[offset + axis] - face.center[axis]);
      const normal = delta.reduce((sum, value, axis) => sum + value * face.axis[axis], 0);
      if (face.kind === 'plane') expect(Math.abs(normal)).toBeLessThan(0.01);
      if (face.kind === 'cylinder') expect(Math.sqrt(Math.max(0, delta.reduce((sum, value) => sum + value * value, 0) - normal * normal))).toBeCloseTo(face.radius!, 2);
    }
  });
  expect(snapshot.topology.faceRanges).toHaveLength(snapshot.topology.faces.length);
  expect(snapshot.topology.edgeRanges).toHaveLength(snapshot.topology.edges.length);
}

describe('solid geometry snapshots', () => {
  it('shares the editor mesh and provenance across callers, independently of ordinary topology snapshots', async () => {
    const builds = vi.spyOn(localKernel, 'snapshot');
    const { store, solids } = setup();
    const part = plate();
    store.dispatch({ type: 'module.define', module: part }, 'test');
    const [normal, editor, repeated] = await Promise.all([
      solids.geometry(part.id), solids.geometry(part.id, true), solids.geometryFeatures(part.solid!.features, true),
    ]);
    expect(builds).toHaveBeenCalledTimes(2);
    expect(editor.hash).toBe(repeated.hash);
    expect(editor.hash).not.toBe(normal.hash);
    expect(normal.topology.faceOwners).toBeUndefined();
    const hole = editor.topology.faces.findIndex((face) => face.hole);
    expect(editor.topology.faceOwners?.[hole]).toEqual([[1]]);
    expect(await solids.topology(part.id, editor.hash, true)).toEqual(editor.topology);
    aligned(editor, (await solids.mesh(editor.hash))!);
  });

  it('picks the unpublished shaft before a feature without registering or changing any module', async () => {
    const { store, solids } = setup();
    const revision = store.rev;
    const shaft: Feature = { op: 'cylinder', radius: 3, height: 12 };
    const base = await solids.geometryFeatures([shaft]);
    expect(base.topology.faces.find((f) => f.kind === 'cylinder')?.rims).toHaveLength(2);
    expect(base.derived.volume_mm3).toBeCloseTo(Math.PI * 9 * 12, 2);
    const changed = await solids.geometryFeatures([{ ...shaft, radius: 4 }]);
    expect(changed.hash).not.toBe(base.hash);
    expect(decodeMesh((await solids.mesh(base.hash))!).indices.length).toBe(base.topology.indices);
    expect(store.rev).toBe(revision);
  });

  it('serves aligned geometry for a catalog bearing and a custom plate without changing either module', async () => {
    const { store, solids } = setup();
    store.dispatch({ type: 'module.define', module: plate() }, 'test');
    const project = JSON.stringify(store.project);
    const bearing = JSON.stringify(store.lookup('bearing.ball.608zz'));
    const rev = store.rev;
    for (const id of ['bearing.ball.608zz', 'test.snapshot.plate']) {
      const snapshot = await solids.geometry(id);
      const mesh = await solids.mesh(snapshot.hash);
      expect(mesh).not.toBeNull();
      aligned(snapshot, mesh!);
      expect(snapshot.topology.faces.some((face) => face.kind === 'cylinder' && face.hole)).toBe(true);
      expect(await solids.topology(id, snapshot.hash)).toEqual(snapshot.topology);
    }
    expect(store.rev).toBe(rev);
    expect(JSON.stringify(store.project)).toBe(project);
    expect(JSON.stringify(store.lookup('bearing.ball.608zz'))).toBe(bearing);
  });

  it('shares concurrent builds, keeps stable hashes across service restarts and serves the cached bytes', async () => {
    const snapshot = vi.spyOn(localKernel, 'snapshot');
    const { dir, store, solids } = setup();
    const [first, second] = await Promise.all([solids.geometry('bearing.ball.608zz'), solids.geometry('bearing.ball.608zz')]);
    expect(first).toEqual(second);
    expect(snapshot).toHaveBeenCalledTimes(1);
    const expected = structuredClone(second);
    first.topology.faces[0].center[0] += 1000;
    first.derived.bounds.min[0] -= 1000;
    expect(await solids.geometry('bearing.ball.608zz')).toEqual(expected);
    expect(snapshot).toHaveBeenCalledTimes(1);
    const bytes = await solids.mesh(second.hash);
    expect(bytes).toEqual(new Uint8Array(readFileSync(join(dir, 'cache', 'mesh', `${second.hash}.rsm`))));
    const restarted = new SolidService(store, localKernel, dir);
    expect(await restarted.geometry('bearing.ball.608zz')).toEqual(second);
    expect(await restarted.mesh(second.hash)).toEqual(bytes);
  });

  it('invalidates a changed shape and refuses stale topology even when the triangle counts match', async () => {
    const { store, solids } = setup();
    const part = plate();
    part.solid!.features = [{ op: 'box', size: [60, 40, 10] }];
    store.dispatch({ type: 'module.define', module: part }, 'test');
    const before = await solids.geometry(part.id);
    store.dispatch({ type: 'module.define', module: { ...part, solid: { features: [{ op: 'box', size: [80, 40, 10] }] } } }, 'test');
    const after = await solids.geometry(part.id);
    expect(before.topology.indices).toBe(after.topology.indices);
    expect(after.hash).not.toBe(before.hash);
    expect(before.derived.bounds.max[0]).toBe(30);
    expect(after.derived.bounds.max[0]).toBe(40);
    await expect(solids.topology(part.id, before.hash)).rejects.toThrow(/changed/);
  });

  it('binds the hash to mesh bytes and topology contents rather than only their counts', async () => {
    const { store, dir, solids } = setup();
    const baseline = await solids.geometry('bearing.ball.608zz');
    const changedMesh: KernelApi = { ...localKernel, snapshot: async (features, assets) => {
      const built = await localKernel.snapshot(features, assets);
      const mesh = decodeMesh(built.mesh);
      [mesh.indices[0], mesh.indices[1]] = [mesh.indices[1], mesh.indices[0]];
      return { ...built, mesh: encodeMesh(mesh) };
    } };
    const meshSnapshot = await new SolidService(store, changedMesh, dir).geometry('bearing.ball.608zz');
    expect(meshSnapshot.topology.indices).toBe(baseline.topology.indices);
    expect(meshSnapshot.hash).not.toBe(baseline.hash);
    const changedOrder: KernelApi = { ...localKernel, snapshot: async (features, assets) => {
      const built = await localKernel.snapshot(features, assets);
      const topology: Topology = { ...built.topology, faces: [...built.topology.faces].reverse(), faceRanges: [...built.topology.faceRanges].reverse() };
      return { ...built, topology };
    } };
    const topologySnapshot = await new SolidService(store, changedOrder, dir).geometry('bearing.ball.608zz');
    expect(topologySnapshot.topology.indices).toBe(baseline.topology.indices);
    expect(topologySnapshot.hash).not.toBe(baseline.hash);
  });

  it('rejects unknown modules and missing STEP assets, including after a snapshot was cached', async () => {
    const { dir, store, solids } = setup();
    await expect(solids.geometry('not.a.module')).rejects.toThrow(/not in the catalog/);
    const step = await localKernel.exportAs(plate().solid!.features, {}, 'step');
    const file = join(dir, 'plate.step');
    writeFileSync(file, step);
    await solids.importStep(file, { id: 'test.imported.plate' }, 'test');
    const geometry = await solids.geometry('test.imported.plate');
    aligned(geometry, (await solids.mesh(geometry.hash))!);
    const feature = store.lookup('test.imported.plate')!.solid!.features[0];
    if (feature.op !== 'step') throw new Error('Expected imported STEP geometry.');
    rmSync(join(store.folderPath, 'assets', 'models', feature.asset));
    await expect(solids.geometry('test.imported.plate')).rejects.toThrow(/cannot be rebuilt/);
  });

  it('imports an STL mesh as a faceted solid with the mesh volume', async () => {
    const { dir, solids, store } = setup();
    const file = join(dir, 'plate.stl');
    writeFileSync(file, await localKernel.exportAs(plate().solid!.features, {}, 'stl'));
    await solids.importStep(file, { id: 'test.imported.mesh' }, 'test');
    const feature = store.lookup('test.imported.mesh')!.solid!.features[0];
    expect(feature.op === 'step' && feature.asset.endsWith('.stl')).toBe(true);
    const { derived } = await solids.geometry('test.imported.mesh');
    // 60 × 40 × 10 less a Ø8 hole, within the hole's faceting.
    expect(derived.volume_mm3).toBeCloseTo(24000 - Math.PI * 16 * 10, -2);
  });

  it('retries after a failed kernel build without poisoning the snapshot cache', async () => {
    let calls = 0;
    const kernel: KernelApi = { ...localKernel, snapshot: async (features: Feature[], assets) => {
      if (++calls === 1) throw new Error('The geometry worker restarted.');
      return localKernel.snapshot(features, assets);
    } };
    const { solids } = setup(kernel);
    await expect(solids.geometry('bearing.ball.608zz')).rejects.toThrow(/worker restarted/);
    expect((await solids.geometry('bearing.ball.608zz')).derived.volume_mm3).toBeGreaterThan(0);
    expect(calls).toBe(2);
  });
});
