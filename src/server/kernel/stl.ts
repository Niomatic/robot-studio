import type { Replicad } from './occt';

type Body = import('replicad').Shape3D;
let files = 0;

/**
 * An STL mesh as a faceted solid: triangles sewn into shells, coplanar triangles merged into
 * one face, each shell of 1 mm³ or more closed into a solid with its faces turned outward
 * (several shells make a compound). replicad's own
 * importSTL casts the merged shape to one shell, which fails for what OCCT hands back.
 */
export function importStl(r: Replicad, bytes: Uint8Array): Body {
  const oc = r.getOC();
  const file = `/mesh-${++files}.stl`;
  oc.FS.writeFile(file, bytes);
  const made: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(o: T): T => (made.push(o), o);
  try {
    const triangles = keep(new oc.TopoDS_Shape());
    if (!keep(new oc.StlAPI_Reader()).Read(triangles, file)) throw new Error('The STL file could not be read.');
    const sewing = keep(new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false));
    sewing.Add(triangles);
    sewing.Perform(keep(new oc.Message_ProgressRange()));
    const unify = keep(new oc.ShapeUpgrade_UnifySameDomain(keep(sewing.SewedShape()), true, true, false));
    unify.Build();
    const merged = keep(unify.Shape());
    const solids: Body[] = [];
    for (const shells = keep(new oc.TopExp_Explorer(merged, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE)); shells.More(); shells.Next()) {
      const solid = keep(new oc.BRepBuilderAPI_MakeSolid(oc.TopoDS.Shell(shells.Current()))).Solid();
      const fix = keep(new oc.ShapeFix_Solid(solid));
      fix.Perform(keep(new oc.Message_ProgressRange()));
      const body = r.cast(fix.Solid()) as Body;
      // Exporters leave stray slivers of a few triangles; they are no part of the body.
      if (r.measureVolume(body) >= 1) solids.push(body);
    }
    if (!solids.length) throw new Error('The STL file holds no closed surface.');
    return solids.length === 1 ? solids[0] : (r.makeCompound(solids) as unknown as Body);
  } finally {
    oc.FS.unlink(file);
    for (const o of made) o.delete();
  }
}
