import { describe, expect, it } from 'vitest';
import { decodeMesh, encodeMesh, type SolidMesh } from './meshCodec';

const triangle: SolidMesh = {
  positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  indices: new Uint32Array([0, 1, 2]),
  edges: new Float32Array([0, 0, 0, 10, 0, 0]),
};

describe('the binary form of a mesh', () => {
  it('comes back as it went in', () => {
    const back = decodeMesh(encodeMesh(triangle));
    expect(Array.from(back.positions)).toEqual(Array.from(triangle.positions));
    expect(Array.from(back.indices)).toEqual([0, 1, 2]);
    expect(Array.from(back.edges)).toEqual(Array.from(triangle.edges));
  });

  it('is read from a Node Buffer that is a piece of a larger one: a small mesh file read from disk sits in the shared pool', () => {
    // A mesh under 4 kB read with readFileSync starts somewhere inside Node's pool; `slice` of such a Buffer is a view, not a copy.
    const pooled = Buffer.concat([Buffer.alloc(8), Buffer.from(encodeMesh(triangle))]).subarray(8);
    expect(pooled.byteOffset).toBeGreaterThan(0);
    const back = decodeMesh(pooled);
    expect(Array.from(back.positions)).toEqual(Array.from(triangle.positions));
    expect(Array.from(back.indices)).toEqual([0, 1, 2]);
  });

  it('refuses what is not a mesh', () => {
    expect(() => decodeMesh(new Uint8Array(40))).toThrow('Not a Robot Studio mesh.');
    expect(() => decodeMesh(new Uint8Array(4))).toThrow('Mesh data is too short.');
  });
});
