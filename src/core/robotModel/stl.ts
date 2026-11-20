import type { ModelMesh } from './types';

/** A mesh as a binary STL: what MuJoCo (through its virtual file system), Isaac Lab's converter and ROS read. */
export function stlBytes(mesh: ModelMesh): Uint8Array {
  let bytes = written.get(mesh);
  if (!bytes) written.set(mesh, (bytes = stl(mesh)));
  return bytes;
}

const written = new WeakMap<ModelMesh, Uint8Array>();

function stl(mesh: ModelMesh): Uint8Array {
  const { vertices: v, indices: f } = mesh;
  const count = Math.floor(f.length / 3);
  const out = new Uint8Array(84 + count * 50);
  const view = new DataView(out.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t++) {
    const o = 84 + t * 50;
    const [a, b, c] = [f[t * 3] * 3, f[t * 3 + 1] * 3, f[t * 3 + 2] * 3];
    // The facet normal from its corners: readers that trust it see the face the way it is wound.
    const u = [v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]];
    const w = [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let i = 0; i < 3; i++) view.setFloat32(o + i * 4, n[i] / len, true);
    [a, b, c].forEach((k, j) => {
      for (let i = 0; i < 3; i++) view.setFloat32(o + 12 + j * 12 + i * 4, v[k + i], true);
    });
  }
  return out;
}
