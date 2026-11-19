/**
 * A binary STL as a 3MF package (brief 211): the files of the zip, by name. 3MF is the mesh format slicers open
 * first — it says its unit (millimetres) and shares each vertex between the triangles that meet at it, where STL
 * repeats them. Written from the kernel's STL, so it is exactly the mesh a slicer would print from STL.
 */

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>
`;

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>
`;

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A coordinate as 3MF writes it: no more digits than a float holds. */
const n = (value: number): string => String(Math.round(value * 1e5) / 1e5 || 0);

export interface Mesh {
  vertices: [number, number, number][];
  triangles: [number, number, number][];
}

/** The triangles of a binary STL with each vertex once; a triangle whose corners meet (it has no area) is left out — 3MF forbids it. */
export function meshOfStl(stl: Uint8Array): Mesh {
  const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const count = stl.byteLength >= 84 ? view.getUint32(80, true) : -1;
  if (count < 0 || stl.byteLength < 84 + count * 50) throw new Error('Not a binary STL.');
  const index = new Map<string, number>();
  const vertices: Mesh['vertices'] = [];
  const triangles: Mesh['triangles'] = [];
  const vertex = (at: number): number => {
    const p: [number, number, number] = [view.getFloat32(at, true), view.getFloat32(at + 4, true), view.getFloat32(at + 8, true)];
    const key = p.join(',');
    let i = index.get(key);
    if (i === undefined) {
      i = vertices.length;
      vertices.push(p);
      index.set(key, i);
    }
    return i;
  };
  for (let t = 0; t < count; t++) {
    const at = 84 + t * 50 + 12;
    const tri: [number, number, number] = [vertex(at), vertex(at + 12), vertex(at + 24)];
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) triangles.push(tri);
  }
  return { vertices, triangles };
}

/** The files of a 3MF package holding one object, its name `name`. */
export function threeMfFiles(stl: Uint8Array, name: string): Record<string, string> {
  const { vertices, triangles } = meshOfStl(stl);
  if (!triangles.length) throw new Error('The mesh has no triangles.');
  const model = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `<metadata name="Title">${escape(name)}</metadata>`,
    '<metadata name="Application">Robot Studio</metadata>',
    '<resources>',
    `<object id="1" type="model" name="${escape(name)}"><mesh><vertices>`,
    ...vertices.map((p) => `<vertex x="${n(p[0])}" y="${n(p[1])}" z="${n(p[2])}"/>`),
    '</vertices><triangles>',
    ...triangles.map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`),
    '</triangles></mesh></object>',
    '</resources>',
    '<build><item objectid="1"/></build>',
    '</model>',
  ].join('\n');
  return { '[Content_Types].xml': CONTENT_TYPES, '_rels/.rels': RELS, '3D/3dmodel.model': model };
}
