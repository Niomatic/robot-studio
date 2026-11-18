import { Box3, Matrix4, Vector3 } from 'three';
import { boardById, projectForBoard } from '@core/boards';
import { boardShape } from '@core/pcbOutline';
import { electricalRole } from '@core/electricalRole';
import { footprintSize, geometryBounds, unionBounds } from '@core/geometry';
import { DEG2RAD, poseMatrix } from '@core/math';
import { PCB_MODEL_ASSETS, pcbModelAsset } from '@core/pcbModelAssets';
import { resolvedFootprint, uprightMark, type PcbFootprintModel, type PcbSilkMark } from '@core/pcbFootprint';
import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import { padPosition, pcbPads } from '@core/pcb';
import type { PcbPolygon } from '@core/pcbZones';
import { pcbMask, type PcbGraphic } from '@core/pcbGraphics';
import { copperDepths, type PcbSilkColor } from '@core/pcbStack';
import type { ModuleDef, ModuleLookup, PcbPlacement, Project, Vec2, Vec3 } from '@core/types';
import { boardZoneFillDisplay } from '../boardZoneFill';

export interface SceneHole { id: string; x: number; y: number; diameter: number; plated: boolean; cutout: boolean }
export interface ScenePad { id: string; partId: string; pinId: string; x: number; y: number; diameter: number; drill: number; size: Vec2; shape: 'circle' | 'rect' | 'oval'; rotation: number; netId?: string; /** A surface-mount land: the one side it is on. */ side?: 'top' | 'bottom' }
export interface SceneComponent {
  id: string; name: string; def: ModuleDef; kind: 'catalog' | 'connection' | 'models'; models: PcbFootprintModel[];
  position: Vec3; rotation: number; bottom: boolean; seating: number;
  footprint: { width: number; height: number };
}
export interface Board3DScene {
  boardId: string; width: number; height: number; thickness: number; copperThickness: number;
  maskColor: ReturnType<typeof pcbConfiguration>['stackup']['solderMaskColor'];
  /** Each side's mask colour, null where the board has none (brief 156); and the ink printed on each side. */
  masks: { top: ReturnType<typeof pcbConfiguration>['stackup']['solderMaskColor'] | null; bottom: ReturnType<typeof pcbConfiguration>['stackup']['solderMaskColor'] | null };
  silkscreen: { top: PcbSilkColor | null; bottom: PcbSilkColor | null };
  layers: { id: PcbCopperLayer; z: number }[];
  dielectric: { bottom: number; top: number }[];
  pads: ScenePad[]; vias: ScenePad[]; holes: SceneHole[]; components: SceneComponent[];
  traces: { id: string; layer: PcbCopperLayer; width: number; points: Vec2[]; netId: string }[];
  zones?: { id: string; layer: PcbCopperLayer; polygons: PcbPolygon[] }[];
  regionOutlines?: { id: string; layer: PcbCopperLayer; kind: 'zone' | 'keepout'; polygon: PcbPolygon }[];
  zoneFillStatus?: 'unfilled' | 'stale' | 'current';
  /** The board's own shape (brief 159), in the scene's frame; absent = its rectangle. */
  outline?: { outer: Vec2[]; holes: Vec2[][] };
  /** The silkscreen and mask openings (brief 155) and the footprints' own silkscreen, in scene coordinates. */
  graphics?: PcbGraphic[];
  footprintSilk?: { side: 'top' | 'bottom'; outline: Vec2[] }[];
  /** The footprints' silkscreen marks (brief 168) in scene coordinates; a text's angle as a graphic's of its side. */
  footprintMarks?: { side: 'top' | 'bottom'; mark: SceneSilkMark }[];
  /** Vias under the mask: the ink prints over them. */
  tentVias?: boolean;
  warnings: string[]; missingModules: string[];
}

/** Board millimetres become a centred right-handed, Z-up scene. */
export const boardPoint3d = (width: number, height: number, x: number, y: number): Vec2 => [x - width / 2, height / 2 - y];

/** Rz * Ry(pi) flips bottom models without reflecting their geometry or reversing the placement angle. */
export function componentMatrix(component: Pick<SceneComponent, 'position' | 'rotation' | 'bottom'>): Matrix4 {
  const matrix = new Matrix4().makeRotationZ(component.rotation * DEG2RAD);
  if (component.bottom) matrix.multiply(new Matrix4().makeRotationY(Math.PI));
  return matrix.setPosition(...component.position);
}

export function boardSceneBounds(scene: Board3DScene) {
  const bodies = scene.components.flatMap((item) => item.kind === 'catalog' ? [geometryBounds(item.def.geometry, componentMatrix(item))] : item.kind === 'models' ? item.models.map((model) => {
    const bounds = pcbModelAsset(model.assetId).bounds, transformed = new Box3(new Vector3(...bounds.min), new Vector3(...bounds.max)).applyMatrix4(componentMatrix(item).multiply(poseMatrix(model.offset, model.rotation)));
    return { min: transformed.min.toArray() as Vec3, max: transformed.max.toArray() as Vec3 };
  }) : []);
  return unionBounds([{ min: [-scene.width / 2, -scene.height / 2, -scene.thickness / 2], max: [scene.width / 2, scene.height / 2, scene.thickness / 2] }, ...bodies])!;
}

function component(partId: string, name: string, def: ModuleDef, placement: PcbPlacement, width: number, height: number, thickness: number): SceneComponent {
  const footprint = footprintSize(def), bounds = geometryBounds(def.geometry), role = electricalRole(def);
  const references = resolvedFootprint(def).models, models = references.every((model) => Object.hasOwn(PCB_MODEL_ASSETS, model.assetId)) ? references : [];
  const mismatch = bounds.max[0] - bounds.min[0] > footprint.width * 1.5 || bounds.max[1] - bounds.min[1] > footprint.height * 1.5;
  const kind = models.length ? 'models' : role === 'actuator' || role === 'battery' || mismatch || !def.geometry.primitives.length ? 'connection' : 'catalog';
  const nonMetal = def.geometry.primitives.filter((primitive) => primitive.material !== 'metal');
  // Illustrative seating clears downward plastic housings while leaving actual catalog leads unchanged.
  const seating = kind === 'catalog' && nonMetal.length ? Math.max(0, -geometryBounds({ primitives: nonMetal }).min[2]) : 0;
  const [x, y] = boardPoint3d(width, height, placement.x, placement.y), bottom = placement.side === 'bottom';
  return { id: partId, name, def, kind, models, footprint, rotation: placement.rotation, bottom, seating, position: [x, y, (bottom ? -1 : 1) * (thickness / 2 + seating)] };
}

/** One selected board only; assembly poses and the original document are never changed. */
export function projectBoardScene(project: Project, lookup: ModuleLookup, boardId: string): Board3DScene {
  boardById(project, boardId);
  const local = projectForBoard(project, boardId), { pcb } = local, config = pcbConfiguration(pcb);
  const { width, height } = pcb, { thickness, copperThickness } = config.stackup;
  const point = (at: Vec2) => boardPoint3d(width, height, at[0], at[1]);
  const polygon = (value: PcbPolygon): PcbPolygon => ({ outer: value.outer.map(point), holes: value.holes.map((ring) => ring.map(point)) });
  const zoneDisplay = boardZoneFillDisplay(project, lookup, boardId);
  // KiCad's teardrops are copper of the same kind as a pour: drawn with the fills, layer by layer.
  const zones = [
    ...(zoneDisplay.fill?.zones ?? []).map((zone) => ({ id: zone.zoneId, layer: zone.layer, polygons: zone.polygons.map(polygon) })),
    ...(zoneDisplay.fill?.teardrops ?? []).map((entry) => ({ id: `teardrops:${entry.layer}:${entry.netId}`, layer: entry.layer, polygons: entry.polygons.map(polygon) })),
  ];
  const regionOutlines = [
    // A region with no fill yet is shown by its outline; one out of date by its last fill (brief 158).
    ...(pcb.zones ?? []).filter((zone) => !zoneDisplay.fill?.zones.some((entry) => entry.zoneId === zone.id)).map((zone) => ({ id: zone.id, layer: zone.layer, kind: 'zone' as const, polygon: polygon(zone.polygon) })),
    ...(pcb.keepouts ?? []).flatMap((keepout) => keepout.layers.map((layer) => ({ id: keepout.id, layer, kind: 'keepout' as const, polygon: polygon(keepout.polygon) }))),
  ];
  // Each copper layer at its own depth in the stack (brief 156); a single-sided board's layer on its side, the substrate beside it.
  const stack = config.stackup.stack, depths = copperDepths(stack), single = stack.copper.length === 1;
  const layers = single ? [{ id: stack.copper[0].layer, z: (stack.copper[0].layer === 'top' ? 1 : -1) * (thickness - stack.copper[0].thickness) / 2 }]
    : depths.map((depth) => ({ id: depth.layer, z: thickness / 2 - (depth.top + depth.bottom) / 2 }));
  const half = (index: number) => stack.copper[index].thickness / 2;
  const dielectric = single ? [stack.copper[0].layer === 'top' ? { bottom: -thickness / 2, top: layers[0].z - half(0) } : { bottom: layers[0].z + half(0), top: thickness / 2 }]
    : layers.slice(1).map((layer, index) => ({ bottom: layer.z + half(index + 1), top: layers[index].z - half(index) }));
  const pads: ScenePad[] = pcbPads(local, lookup).map((pad) => { const [x, y] = point([pad.x, pad.y]); return { id: pad.key, partId: pad.partId, pinId: pad.pinId, x, y, diameter: Math.max(...pad.size), drill: pad.drill, ...(pad.drill === 0 ? { side: pad.side } : {}), size: pad.size, shape: pad.shape, rotation: pad.rotation, netId: pad.netId }; });
  const vias: ScenePad[] = pcb.vias.map((via) => { const [x, y] = point(via.at); return { id: via.id, partId: '', pinId: '', x, y, diameter: via.diameter, drill: via.drill, size: [via.diameter, via.diameter], shape: 'circle', rotation: 0, netId: via.netId }; });
  const holes: SceneHole[] = [];
  const addHole = (hole: SceneHole) => {
    const duplicate = holes.find((other) => Math.hypot(other.x - hole.x, other.y - hole.y) < 0.0001 && Math.abs(other.diameter - hole.diameter) < 0.0001);
    if (duplicate) duplicate.plated ||= hole.plated;
    else holes.push(hole);
  };
  for (const pad of [...pads, ...vias]) if (pad.drill > 0) addHole({ id: pad.id, x: pad.x, y: pad.y, diameter: pad.drill, plated: true, cutout: true });
  for (const hole of config.holes) { const [x, y] = point(hole.at); addHole({ id: hole.id, x, y, diameter: hole.diameter, plated: false, cutout: true }); }
  for (const part of local.parts) {
    const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
    if (!placement || !def) continue;
    for (const hole of resolvedFootprint(def).holes) { const [x, y] = point(padPosition(placement, hole.at)); addHole({ id: `${part.id}.${hole.id}`, x, y, diameter: hole.diameter, plated: false, cutout: true }); }
  }
  for (const hole of holes) {
    const radius = hole.diameter / 2;
    if (hole.x - radius <= -width / 2 || hole.x + radius >= width / 2 || hole.y - radius <= -height / 2 || hole.y + radius >= height / 2) hole.cutout = false;
  }
  for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
    if (Math.hypot(holes[i].x - holes[j].x, holes[i].y - holes[j].y) < (holes[i].diameter + holes[j].diameter) / 2 + 0.0001) holes[i].cutout = holes[j].cutout = false;
  }
  const missingModules: string[] = [], components: SceneComponent[] = [];
  for (const part of local.parts) {
    const placement = pcb.placements[part.id];
    if (!placement) continue;
    const def = lookup(part.moduleId);
    if (!def) missingModules.push(part.id);
    else components.push(component(part.id, part.name, def, placement, width, height, thickness));
  }
  // A graphic's coordinates go into the scene as points do; a text's angle stays counter-clockwise seen from above.
  const graphics = (pcb.graphics ?? []).map((graphic) => sceneGraphic(graphic, point));
  const footprintMarks = local.parts.flatMap((part) => {
    const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
    return placement && def ? (resolvedFootprint(def).silkMarks ?? []).map((mark) => ({ side: placement.side, mark: sceneMark(mark, placement, point) })) : [];
  });
  const footprintSilk = local.parts.flatMap((part) => {
    const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
    return placement && def ? (resolvedFootprint(def).silk ?? []).map((outline) => ({ side: placement.side, outline: outline.map((at) => point(padPosition(placement, at))) })) : [];
  });
  const warnings = ['Generic FR4 stack: equal dielectric spacing; confirm the stack with the fabricator.'];
  if (pcb.zones?.length && zoneDisplay.status === 'stale') warnings.push('The copper regions are out of date: their last fill is shown. Rebuild them for the current copper.');
  if (pcb.zones?.length && zoneDisplay.status === 'unfilled') warnings.push('The copper regions are not built yet: their outlines are shown.');
  if (zoneDisplay.error) warnings.push(zoneDisplay.error);
  const catalog = components.filter((item) => item.kind === 'catalog').length, proxies = components.filter((item) => item.kind === 'connection').length;
  const modeled = components.filter((item) => item.kind === 'models').length;
  if (modeled) warnings.push(`${modeled} component assemblies use the same licensed or dimensioned model assets as native KiCad; consult their model provenance.`);
  const assets = [...new Set(components.flatMap((item) => item.models.map((model) => model.assetId)))].map(pcbModelAsset);
  for (const asset of assets) if (asset.accuracy !== 'vendor' || asset.notes?.length) warnings.push(`${asset.name} (${asset.accuracy}): ${asset.notes?.join(' ') || 'Nominal library geometry; exact manufacturer component detail is not verified.'}`);
  if (catalog) warnings.push(`${catalog} catalog bodies use illustrative seating; vendor placement models are not supplied.`);
  if (proxies) warnings.push(`${proxies} footprints represent external-device connections or simplified courtyards, not mounted device bodies.`);
  if (missingModules.length) warnings.push(`Module definitions are missing for ${missingModules.join(', ')}.`);
  const missingModels = components.flatMap((item) => resolvedFootprint(item.def).models.filter((model) => !Object.hasOwn(PCB_MODEL_ASSETS, model.assetId)).map((model) => model.assetId));
  if (missingModels.length) warnings.push(`Bundled models are unavailable: ${[...new Set(missingModels)].join(', ')}. Catalog geometry is an unverified fallback.`);
  const invalidHoles = holes.filter((hole) => !hole.cutout).length;
  if (invalidHoles) warnings.push(`${invalidHoles} overlapping or edge-crossing bores are not cut in this preview; inspect the design rules.`);
  const fallbackPins = components.reduce((count, item) => count + (item.def.footprint?.pads === undefined ? item.def.pins?.filter((pin) => !pin.pos).length ?? 0 : 0), 0);
  if (fallbackPins) warnings.push(`${fallbackPins} pins use the model's generic 2.54 mm fallback row.`);
  return { boardId, width, height, thickness, copperThickness, maskColor: config.stackup.solderMaskColor, masks: { top: stack.masks.top?.color ?? null, bottom: stack.masks.bottom?.color ?? null }, silkscreen: stack.silkscreen, layers, dielectric, pads, vias, holes, components, missingModules, warnings, zones, regionOutlines, zoneFillStatus: zoneDisplay.status, ...(pcb.outline ? { outline: (({ outer, holes }) => ({ outer: outer.map(point), holes: holes.map((ring) => ring.map(point)) }))(boardShape(pcb)) } : {}), graphics, footprintSilk, footprintMarks, tentVias: pcbMask(pcb).tentVias, traces: pcb.traces.map((trace) => ({ ...trace, points: trace.points.map(point) })) };
}

export type SceneSilkMark = { kind: 'text'; text: string; at: Vec2; size: number; rotation: number; align: 'left' | 'center' | 'right' } | { kind: 'fill'; points: Vec2[] } | { kind: 'dot'; at: Vec2; radius: number };

/**
 * A footprint's mark in scene coordinates. A text's angle is the direction it reads in, seen from above, as a graphic of its side
 * keeps it: on the bottom 180° less, its text reading from below.
 */
function sceneMark(raw: PcbSilkMark, placement: PcbPlacement, point: (at: Vec2) => Vec2): SceneSilkMark {
  const mark = uprightMark(raw, placement), place = (at: Vec2) => point(padPosition(placement, at));
  switch (mark.kind) {
    case 'fill': return { kind: 'fill', points: mark.points.map(place) };
    case 'dot': return { kind: 'dot', at: place(mark.at), radius: mark.radius };
    case 'text': {
      const a = (mark.rotation ?? 0) * Math.PI / 180, from = padPosition(placement, mark.at), to = padPosition(placement, [mark.at[0] + Math.cos(a), mark.at[1] + Math.sin(a)]);
      const above = Math.atan2(from[1] - to[1], to[0] - from[0]) * 180 / Math.PI;
      return { kind: 'text', text: mark.text, at: place(mark.at), size: mark.size, rotation: placement.side === 'bottom' ? above - 180 : above, align: mark.align ?? 'center' };
    }
  }
}

/** A board graphic with its points in scene coordinates. */
function sceneGraphic(graphic: PcbGraphic, point: (at: Vec2) => Vec2): PcbGraphic {
  switch (graphic.kind) {
    case 'line': case 'polygon': return { ...graphic, points: graphic.points.map(point) };
    case 'rect': return { ...graphic, from: point(graphic.from), to: point(graphic.to) };
    case 'circle': return { ...graphic, center: point(graphic.center) };
    case 'text': return { ...graphic, at: point(graphic.at) };
    case 'dimension': return { ...graphic, from: point(graphic.from), to: point(graphic.to) };
  }
}
