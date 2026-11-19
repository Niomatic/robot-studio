import { describe, expect, it } from 'vitest';
import { distanceAt, distanceField } from './distanceField';
import { meshField, type MeshField } from './meshField';
import type { Vec3 } from './types';
import { wireClash } from './wireClash';
import { clashWires, layWires, type WireLayJob } from './wireLay';
import { buildChain, type Chain } from './wirePhysics';

/** A closed box as a triangle mesh, centred on the origin of its own frame. */
function boxMesh(size: Vec3) {
  const [x, y, z] = size.map((n) => n / 2);
  const corners = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
  const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]];
  return { positions: new Float32Array(corners.flat()), indices: new Uint32Array(faces.flat()) };
}

/** A wire laid straight from a to b with some slack, held at its two ends (on parts A and B). */
const straight = (a: Vec3, b: Vec3, slack = 0.25): Chain => buildChain([a, b], [{ at: a, partId: 'A' }, { at: b, partId: 'B' }], [true], Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * (1 + slack), 1.5, 6);

/** The same numbers in memory two threads can read: how the server hands a shape to the thread that lays the wires. */
function shared<T extends Float32Array | Uint32Array>(values: T): T {
  const out = new (values.constructor as new (buffer: SharedArrayBuffer) => T)(new SharedArrayBuffer(values.byteLength));
  out.set(values);
  return out;
}

/** Where the held points of a chain are while its parts stand as it was laid. */
const heldAt = (chain: Chain): Vec3[] => chain.pins.map((p) => [chain.rest[p * 3], chain.rest[p * 3 + 1], chain.rest[p * 3 + 2]]);

const A: Vec3 = [-60, 0, 30];
const B: Vec3 = [60, 0, 30];
const block = distanceField(boxMesh([30, 30, 30]));
/** A block standing in the wire's way, lifted in two steps until the wire has to go over it. */
const job = (field = block): WireLayJob => ({
  fields: [field],
  chains: [straight(A, B)],
  stages: [10, 20, 30].map((z) => ({ solids: [{ partId: 'BLOCK', shape: 0, position: [0, 0, z] as Vec3, rotation: [0, 0, 0] as Vec3 }], pins: [heldAt(straight(A, B))] })),
});

describe('laying wires as one job', () => {
  it('takes a wire through the poses and brings it to rest in the last: held at its ties, out of the solid', () => {
    const [lie] = layWires(job());
    const n = lie.points.length / 3;
    expect([lie.points[0], lie.points[1], lie.points[2]]).toEqual(A);
    expect([lie.points[(n - 1) * 3], lie.points[(n - 1) * 3 + 1], lie.points[(n - 1) * 3 + 2]]).toEqual(B);
    expect(lie.stretch_mm).toBe(0);
    expect(lie.moved_mm).toBeLessThan(0.2);
    // No point of it is inside the block where the block stands at the end (its centre at z = 30), beyond what the grid can be wrong.
    for (let i = 0; i < n; i++) expect(distanceAt(block, lie.points[i * 3], lie.points[i * 3 + 1], lie.points[i * 3 + 2] - 30)).toBeGreaterThan(0.5);
  });

  it('gives the same answer when the shapes lie in memory shared between threads', () => {
    const plain = layWires(job());
    const inShared = layWires(job({ ...block, data: shared(block.data) }));
    expect(Array.from(inShared[0].points)).toEqual(Array.from(plain[0].points));
  });

  it('lays every wire of the job, each from how it lay in the pose before', () => {
    const two = job();
    two.chains.push(straight([-60, 40, 30], [60, 40, 30]));
    two.stages.forEach((stage) => stage.pins.push(heldAt(two.chains[1])));
    const lies = layWires(two);
    expect(lies).toHaveLength(2);
    // The second wire runs clear of the block: it hangs, it does not climb.
    expect(Math.max(...Array.from({ length: lies[1].points.length / 3 }, (_, i) => lies[1].points[i * 3 + 2]))).toBeLessThanOrEqual(30.01);
  });
});

describe('testing wires against the solids as one job', () => {
  const mesh: MeshField = meshField(boxMesh([30, 30, 30]));
  const through = new Float32Array([-60, 0, 0, -20, 0, 0, 20, 0, 0, 60, 0, 0]);
  const clear = new Float32Array([-60, 0, 40, -20, 0, 40, 20, 0, 40, 60, 0, 40]);
  const wire = (points: Float32Array) => ({ points, length_mm: 120, radius: 1.5, ends: ['A', 'B'] as [string, string], skin: 0.5 });
  const solids = [{ partId: 'BLOCK', name: 'Block', shape: 0, position: [0, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3 }];

  it('finds the wire that runs through a solid and leaves the one that passes over it', () => {
    const [hit, free] = clashWires({ meshes: [mesh], solids, wires: [wire(through), wire(clear)] });
    expect(hit.hits).toHaveLength(1);
    expect(hit.hits[0]).toMatchObject({ part: 'BLOCK', name: 'Block', through: true });
    expect(free.hits).toHaveLength(0);
  });

  it('says what wireClash says, also from shared memory', () => {
    const sharedMesh = { ...mesh, positions: shared(mesh.positions), indices: shared(mesh.indices), boxes: shared(mesh.boxes) };
    const [got] = clashWires({ meshes: [sharedMesh], solids, wires: [wire(through)] });
    const samples: Vec3[] = [[-60, 0, 0], [-20, 0, 0], [20, 0, 0], [60, 0, 0]];
    const direct = wireClash({ samples, length_mm: 120, tightest_bend_mm: null }, 1.5, ['A', 'B'], [{ partId: 'BLOCK', name: 'Block', field: mesh, position: [0, 0, 0], rotation: [0, 0, 0] }], 0.5);
    expect(got).toEqual(direct);
  });
});
