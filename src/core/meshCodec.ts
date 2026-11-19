/**
 * Binary form of a display mesh, used between the kernel, the mesh cache on disk and
 * the UI. Layout (little endian): "RSM1", four uint32 element counts, then the arrays:
 * positions (xyz float32), normals (xyz float32), triangle indices (uint32) and
 * edge line segments (xyz xyz float32 per segment).
 */

export interface SolidMesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** Feature edges as line segments: six numbers per segment. */
  edges: Float32Array;
}

const MAGIC = 0x314d5352; // "RSM1"
const HEADER = 20;

export function encodeMesh(mesh: SolidMesh): Uint8Array {
  const parts = [mesh.positions, mesh.normals, mesh.indices, mesh.edges];
  const out = new Uint8Array(HEADER + parts.reduce((n, p) => n + p.byteLength, 0));
  new Uint32Array(out.buffer, 0, 5).set([MAGIC, ...parts.map((p) => p.length)]);
  let offset = HEADER;
  for (const p of parts) {
    out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), offset);
    offset += p.byteLength;
  }
  return out;
}

export function decodeMesh(data: ArrayBuffer | Uint8Array): SolidMesh {
  // Copy into a buffer of its own: a Node Buffer or a network chunk may start at any offset of a larger one. (Not
  // `slice`: of a Node Buffer that is a view of the same memory — a small mesh read from disk sits in Node's shared pool.)
  const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0));
  if (bytes.byteLength < HEADER) throw new Error('Mesh data is too short.');
  const [magic, nPos, nNorm, nIdx, nEdge] = new Uint32Array(bytes.buffer, 0, 5);
  if (magic !== MAGIC) throw new Error('Not a Robot Studio mesh.');
  if (bytes.byteLength !== HEADER + 4 * (nPos + nNorm + nIdx + nEdge)) throw new Error('Mesh data is truncated.');
  let offset = HEADER;
  const take = <T>(make: (buffer: ArrayBuffer, offset: number, length: number) => T, length: number): T => {
    const view = make(bytes.buffer as ArrayBuffer, offset, length);
    offset += 4 * length;
    return view;
  };
  return {
    positions: take((b, o, n) => new Float32Array(b, o, n), nPos),
    normals: take((b, o, n) => new Float32Array(b, o, n), nNorm),
    indices: take((b, o, n) => new Uint32Array(b, o, n), nIdx),
    edges: take((b, o, n) => new Float32Array(b, o, n), nEdge),
  };
}
