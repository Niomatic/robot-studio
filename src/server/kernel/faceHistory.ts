import type { Edge, Shape3D } from 'replicad';
import type { BRepBuilderAPI_MakeShape, TopoDS_Shape } from 'replicad-opencascadejs';
import type { Feature, Mode } from '@core/solid';
import type { Replicad } from './occt';

type Path = number[];
type Owners = Map<number, Path[]>;

/** Transient OCCT modification history for one pickable editor snapshot. */
export class FaceHistory {
  private tables = new WeakMap<Shape3D, Owners>();

  constructor(private r: Replicad) {}

  owners(body: Shape3D, faceId: number): Path[] {
    return this.tables.get(body)?.get(faceId) ?? [];
  }

  tag(body: Shape3D, path: Path): Shape3D {
    if (!this.tables.has(body)) {
      const table: Owners = new Map();
      for (const face of body.faces) {
        table.set(face.hashCode, [path]);
        face.delete();
      }
      this.tables.set(body, table);
    }
    return body;
  }

  include(body: Shape3D, faceId: number, path: Path) {
    const owners = this.tables.get(body)?.get(faceId);
    if (owners && !owners.includes(path)) this.tables.get(body)!.set(faceId, [...owners, path]);
  }

  /** makeCompound consumes the tool wrappers but preserves their individual face identities. */
  compound(tools: Shape3D[]): Shape3D {
    const table: Owners = new Map();
    for (const tool of tools) for (const [id, owners] of this.tables.get(tool)!) table.set(id, owners);
    const result = this.r.makeCompound(tools) as Shape3D;
    this.tables.set(result, table);
    return result;
  }

  combine(stock: Shape3D, tool: Shape3D, mode: Mode | undefined, path: Path): Shape3D {
    const oc = this.r.getOC();
    this.tag(tool, path);
    const Builder = mode === 'cut' ? oc.BRepAlgoAPI_Cut : mode === 'intersect' ? oc.BRepAlgoAPI_Common : oc.BRepAlgoAPI_Fuse;
    const builder = new Builder(stock.wrapped, tool.wrapped);
    try {
      builder.Build();
      // Same cleanup as replicad. Simplified coplanar faces can have more than one genuine owner.
      builder.SimplifyResult(true, true, 0.001);
      return this.result(builder, [stock, tool], path);
    } finally { builder.delete(); }
  }

  finish(stock: Shape3D, feature: Extract<Feature, { op: 'chamfer' | 'fillet' }>, edges: Edge[], path: Path): Shape3D {
    const oc = this.r.getOC();
    const builder = feature.op === 'fillet'
      ? new oc.BRepFilletAPI_MakeFillet(stock.wrapped, oc.ChFi3d_FilletShape.ChFi3d_Rational)
      : new oc.BRepFilletAPI_MakeChamfer(stock.wrapped);
    try {
      if (!edges.length) throw new Error(`Could not ${feature.op}, no edge was selected`);
      for (const edge of edges) builder.Add(feature.op === 'fillet' ? feature.radius : feature.distance, edge.wrapped);
      return this.result(builder, [stock], path);
    } finally { builder.delete(); edges.forEach((edge) => edge.delete()); }
  }

  shell(stock: Shape3D, result: Shape3D, path: Path): Shape3D {
    const table: Owners = new Map();
    for (const face of result.faces) {
      // The shell keeps surviving exterior faces and creates its offset walls and rim.
      table.set(face.hashCode, this.tables.get(stock)?.get(face.hashCode) ?? [path]);
      face.delete();
    }
    this.tables.set(result, table);
    return result;
  }

  move(stock: Shape3D, feature: Extract<Feature, { op: 'translate' | 'rotate' }>, path: Path): Shape3D {
    const transform = new this.r.Transformation();
    if (feature.op === 'translate') transform.translate(feature.by);
    else transform.rotate(feature.angle, feature.about, feature.axis);
    const builder = new (this.r.getOC()).BRepBuilderAPI_Transform(stock.wrapped, transform.wrapped, true, false);
    try {
      const result = this.result(builder, [stock], path);
      for (const id of this.tables.get(result)!.keys()) this.include(result, id, path);
      return result;
    } finally { builder.delete(); transform.delete(); }
  }

  private result(builder: BRepBuilderAPI_MakeShape, sources: Shape3D[], path: Path): Shape3D {
    const shape = builder.Shape();
    let result;
    try { result = this.r.cast(shape); } finally { shape.delete(); }
    if (!this.r.isShape3D(result)) { result.delete(); throw new Error('The operation did not produce a solid.'); }
    const table: Owners = new Map();
    for (const face of result.faces) { table.set(face.hashCode, []); face.delete(); }
    const inherit = (part: TopoDS_Shape, paths: Path[]) => {
      const out = table.get(this.r.getOC().ReplicadShapeHasher.HashCode(part, this.r.HASH_CODE_MAX));
      if (out) for (const owner of paths) if (!out.includes(owner)) out.push(owner);
    };
    for (const source of sources) for (const face of source.faces) {
      try {
        const owners = this.owners(source, face.hashCode);
        inherit(face.wrapped, owners);
        const changed = builder.Modified(face.wrapped);
        try {
          while (!changed.IsEmpty()) {
            const item = changed.First();
            try { inherit(item, owners); } finally { item.delete(); }
            changed.RemoveFirst();
          }
        } finally { changed.delete(); }
      } finally { face.delete(); }
    }
    // A blend surface, for example, is generated from an edge and has no input face.
    for (const owners of table.values()) if (!owners.length) owners.push(path);
    this.tables.set(result, table);
    return result;
  }
}
