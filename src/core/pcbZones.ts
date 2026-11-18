import { boardById, projectForBoard } from './boards';
import { pcbConfiguration, pcbPhysicalConfiguration, PCB_COPPER_LAYERS, type PcbCopperLayer } from './pcbConfiguration';
import { resolvedFootprint } from './pcbFootprint';
import { normalizePcbPolygon, type PcbPolygon } from './pcbZoneGeometry';
import { normalizePcbStitchings } from './pcbStitching';
import { normalizePcbTeardrops } from './pcbTeardrops';
import { normalizePcbGraphics, normalizePcbMask } from './pcbGraphics';
import { normalizePcbPadOverrides } from './pcbPadOverrides';
import { normalizePcbScopedRules } from './pcbScopedRules';
import type { ModuleLookup, Pcb, Project } from './types';

export { normalizePcbPolygon } from './pcbZoneGeometry';
export type { PcbPolygon } from './pcbZoneGeometry';
/**
 * How a region meets the pads of its net, as KiCad's ZONE_CONNECTION: thermal reliefs, solid, reliefs on through-hole
 * pads only (surface-mount lands solid), or no connection at all.
 */
export const PCB_ZONE_CONNECTIONS = ['thermal', 'solid', 'thermal-tht', 'none'] as const;
export type PcbZoneConnection = typeof PCB_ZONE_CONNECTIONS[number];
export interface PcbZone {
  id: string; name: string; netId: string; layer: PcbCopperLayer; polygon: PcbPolygon;
  priority: number; clearance: number; minThickness: number;
  connection: PcbZoneConnection; thermalGap: number; thermalSpokeWidth: number;
  islandRemoval: 'always' | 'never' | 'area'; minIslandArea: number;
  /** The outline's corners chamfered or rounded by KiCad before it fills (brief 158); absent = sharp. */
  smoothing?: 'chamfer' | 'fillet'; smoothingRadius?: number;
  locked?: boolean;
}
export interface PcbKeepout {
  id: string; name: string; layers: PcbCopperLayer[]; polygon: PcbPolygon;
  tracks: boolean; vias: boolean; pads: boolean; pours: boolean; locked?: boolean;
}
export interface PcbZoneFill {
  source: string; engine: 'kicad'; version: '10.0.8';
  zones: { zoneId: string; netId: string; layer: PcbCopperLayer; polygons: PcbPolygon[] }[];
  /** The teardrops KiCad made in the same fill, as the copper they are: by net and layer. */
  teardrops?: { netId: string; layer: PcbCopperLayer; polygons: PcbPolygon[] }[];
}
export const PCB_ZONE_DEFAULTS = { priority: 0, clearance: .2, minThickness: .1, connection: 'thermal', thermalGap: .3, thermalSpokeWidth: .3, islandRemoval: 'always', minIslandArea: 1 } as const;
const MAX_SOURCE = 16 * 1024 * 1024;

function object(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`${label} has unsupported fields or is not an object.`);
}
function text(value: unknown, label: string, limit = 256): string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || /[\x00-\x1f]/.test(value)) throw new Error(`${label} must be nonempty bounded text.`);
  return value;
}
function identity(value: unknown): string {
  const id = text(value, 'PCB region ID', 64);
  if (!/^[A-Za-z][A-Za-z0-9_.-]*$/.test(id)) throw new Error('PCB region IDs must start with a letter and contain only letters, digits, dots, dashes or underscores.');
  return id;
}
function number(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max}.`);
  return value;
}
function copperLayer(value: unknown, pcb?: Pcb): PcbCopperLayer {
  if (!PCB_COPPER_LAYERS.includes(value as PcbCopperLayer) || pcb && !pcbConfiguration(pcb).copperLayers.includes(value as PcbCopperLayer)) throw new Error('A PCB region must use an enabled copper layer.');
  return value as PcbCopperLayer;
}
function lock(value: unknown): { locked?: boolean } {
  if (value !== undefined && typeof value !== 'boolean') throw new Error('A PCB region position lock must be true or false.');
  return value ? { locked: true } : {};
}
function list(value: unknown, limit: number, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > limit) throw new Error(`${label} must be a list of at most ${limit} entries.`);
  return value;
}

/** Defaults are explicit canonical settings; an omitted clearance follows the current board rule. */
export function normalizePcbZone(value: unknown, pcb?: Pcb): PcbZone {
  object(value, ['id', 'name', 'netId', 'layer', 'polygon', ...Object.keys(PCB_ZONE_DEFAULTS), 'smoothing', 'smoothingRadius', 'locked'], 'PCB copper zone');
  const input: Record<string, unknown> = { ...PCB_ZONE_DEFAULTS, ...(pcb ? { clearance: pcbConfiguration(pcb).rules.clearance } : {}), ...value };
  const id = identity(input.id), priority = number(input.priority, 0, 1000, 'Zone priority');
  if (!Number.isInteger(priority)) throw new Error('Zone priority must be an integer.');
  if (!PCB_ZONE_CONNECTIONS.includes(input.connection as PcbZoneConnection)) throw new Error('Zone pad connection must be thermal, solid, thermal-tht (reliefs on through-hole pads only) or none.');
  if (input.smoothing !== undefined && input.smoothing !== 'chamfer' && input.smoothing !== 'fillet') throw new Error('Zone corner smoothing must be chamfer or fillet.');
  if (input.smoothing === undefined && input.smoothingRadius !== undefined) throw new Error('A smoothing radius needs a corner smoothing.');
  if (!['always', 'never', 'area'].includes(String(input.islandRemoval))) throw new Error('Zone island removal must be always, never or area.');
  return {
    id, name: text(input.name ?? id, 'Zone name', 120).trim(), netId: text(input.netId, 'Zone net'), layer: copperLayer(input.layer, pcb), polygon: normalizePcbPolygon(input.polygon, pcb), priority,
    clearance: number(input.clearance, .1, 10, 'Zone clearance'), minThickness: number(input.minThickness, .1, 10, 'Zone minimum thickness'),
    connection: input.connection as PcbZoneConnection, thermalGap: number(input.thermalGap, .1, 10, 'Thermal gap'), thermalSpokeWidth: number(input.thermalSpokeWidth, .1, 10, 'Thermal spoke width'),
    islandRemoval: input.islandRemoval as PcbZone['islandRemoval'], minIslandArea: number(input.minIslandArea, 0, 1000000, 'Minimum island area'),
    ...(input.smoothing ? { smoothing: input.smoothing as 'chamfer' | 'fillet', smoothingRadius: number(input.smoothingRadius ?? .5, .05, 50, 'Corner smoothing radius') } : {}), ...lock(input.locked),
  };
}

export function normalizePcbKeepout(value: unknown, pcb?: Pcb): PcbKeepout {
  object(value, ['id', 'name', 'layers', 'polygon', 'tracks', 'vias', 'pads', 'pours', 'locked'], 'PCB keepout');
  const id = identity(value.id), layers = list(value.layers, PCB_COPPER_LAYERS.length, 'Keepout layers').map((layer) => copperLayer(layer, pcb));
  if (!layers.length || new Set(layers).size !== layers.length) throw new Error('Keepout layers must be nonempty and unique.');
  const flags = { tracks: true, vias: true, pads: true, pours: true };
  for (const key of Object.keys(flags) as (keyof typeof flags)[]) if (value[key] !== undefined) {
    if (typeof value[key] !== 'boolean') throw new Error(`Keepout ${key} must be true or false.`);
    flags[key] = value[key];
  }
  if (!Object.values(flags).some(Boolean)) throw new Error('A keepout must restrict tracks, vias, pads or pours.');
  return { id, name: text(value.name ?? id, 'Keepout name', 120).trim(), layers: PCB_COPPER_LAYERS.filter((layer) => layers.includes(layer)), polygon: normalizePcbPolygon(value.polygon, pcb), ...flags, ...lock(value.locked) };
}

/** A saved result may be stale, but malformed geometry or unknown provenance is never accepted. */
export function normalizePcbZoneFill(value: unknown): PcbZoneFill {
  object(value, ['source', 'engine', 'version', 'zones', 'teardrops'], 'PCB zone fill');
  if (typeof value.source !== 'string' || !value.source.length || value.source.length > MAX_SOURCE) throw new Error('PCB zone fill needs a bounded source identity.');
  if (value.engine !== 'kicad' || value.version !== '10.0.8') throw new Error('PCB zone fill must come from the pinned KiCad 10.0.8 engine.');
  const ids = new Set<string>(); let vertices = 0;
  const zones = list(value.zones, 256, 'Filled zones').map((raw) => {
    object(raw, ['zoneId', 'netId', 'layer', 'polygons'], 'Filled zone');
    const zoneId = identity(raw.zoneId);
    if (ids.has(zoneId)) throw new Error('Filled zone IDs must be unique.');
    ids.add(zoneId);
    const polygons = list(raw.polygons, 10000, 'Filled zone polygons').map((polygon) => {
      const parsed = normalizePcbPolygon(polygon);
      vertices += parsed.outer.length + parsed.holes.reduce((sum, ring) => sum + ring.length, 0);
      if (vertices > 500000) throw new Error('The PCB zone fill has too many vertices.');
      return parsed;
    });
    return { zoneId, netId: text(raw.netId, 'Filled zone net'), layer: copperLayer(raw.layer), polygons };
  });
  const teardrops = value.teardrops === undefined ? undefined : list(value.teardrops, 512, 'Teardrop copper').map((raw) => {
    object(raw, ['netId', 'layer', 'polygons'], 'Teardrop copper');
    const polygons = list(raw.polygons, 20000, 'Teardrop polygons').map((polygon) => {
      const parsed = normalizePcbPolygon(polygon);
      vertices += parsed.outer.length + parsed.holes.reduce((sum, ring) => sum + ring.length, 0);
      if (vertices > 500000) throw new Error('The PCB zone fill has too many vertices.');
      return parsed;
    });
    return { netId: text(raw.netId, 'Teardrop net'), layer: copperLayer(raw.layer), polygons };
  });
  return { source: value.source, engine: value.engine, version: value.version, zones, ...(teardrops ? { teardrops } : {}) };
}

/** Validate every physical board on load and before board dimensions/layers change. */
export function normalizePcbZones(pcb: Pcb, netIds?: readonly string[]): void {
  const ids = new Set<string>();
  const unique = (id: string) => { if (ids.has(id)) throw new Error(`PCB region ID ${id} is repeated.`); ids.add(id); };
  if (pcb.zones !== undefined) pcb.zones = list(pcb.zones, 256, 'PCB copper zones').map((raw) => {
    const zone = normalizePcbZone(raw, pcb); unique(zone.id);
    if (netIds && !netIds.includes(zone.netId)) throw new Error(`Zone ${zone.id} refers to a net outside this board.`);
    return zone;
  });
  if (pcb.keepouts !== undefined) pcb.keepouts = list(pcb.keepouts, 256, 'PCB keepouts').map((raw) => { const keepout = normalizePcbKeepout(raw, pcb); unique(keepout.id); return keepout; });
  if (pcb.zoneFill !== undefined) pcb.zoneFill = normalizePcbZoneFill(pcb.zoneFill);
  if (pcb.teardrops !== undefined) pcb.teardrops = normalizePcbTeardrops(pcb.teardrops);
  normalizePcbStitchings(pcb, netIds);
  if (pcb.graphics !== undefined) pcb.graphics = normalizePcbGraphics(pcb.graphics, pcb);
  if (pcb.mask !== undefined) pcb.mask = normalizePcbMask(pcb.mask);
  if (pcb.padOverrides !== undefined) { const pads = normalizePcbPadOverrides(pcb.padOverrides); if (pads) pcb.padOverrides = pads; else delete pcb.padOverrides; }
  if (pcb.scopedRules !== undefined) { const rules = normalizePcbScopedRules(pcb.scopedRules, pcb, netIds); if (rules) pcb.scopedRules = rules; else delete pcb.scopedRules; }
}

function scopedBoard(project: Project, boardId?: string) {
  const id = boardId ?? project.boards?.find((board) => board.pcb === project.pcb)?.id ?? boardById(project).id;
  return { id, project: projectForBoard(project, id) };
}

const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)])) : value;

/** Exact physical inputs only: project copies reuse copper, while any geometry edit requires refill. */
export function pcbZoneFillSource(project: Project, lookup: ModuleLookup, boardId?: string): string {
  const selected = scopedBoard(project, boardId), local = selected.project, pcb = local.pcb;
  const placements = Object.keys(pcb.placements).sort().map((id) => {
    const part = local.parts.find((part) => part.id === id), def = part && lookup(part.moduleId);
    if (!part || !def) throw new Error(`Cannot identify zone fill: footprint ${id} is missing.`);
    return [id, pcb.placements[id], resolvedFootprint(def)];
  });
  const nets = local.nets.map((net) => [net.id, net.name, net.nodes.map((node) => [node.partId, node.pinId]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  // A via's stitching mark is no copper; teardrop settings are, and join only boards that have them.
  const vias = pcb.vias.map(({ stitch: _mark, ...via }) => via);
  // A board's own outline clips its pours, and scoped rules set their clearances (brief 159); they join only boards that have
  // them, so the others keep their fill.
  const source = JSON.stringify(canonical([selected.id, pcb.width, pcb.height, pcbPhysicalConfiguration(pcb), placements, nets, pcb.traces, vias, pcb.zones ?? [], pcb.keepouts ?? [], ...(pcb.teardrops ? [pcb.teardrops] : []), ...(pcb.outline ? [{ outline: pcb.outline }] : []), ...(pcb.scopedRules ? [{ scopedRules: pcb.scopedRules }] : [])]));
  if (source.length > MAX_SOURCE) throw new Error('This board exceeds the bounded zone-fill source size.');
  return source;
}

export function pcbZoneFillStatus(project: Project, lookup: ModuleLookup, boardId?: string): 'unfilled' | 'stale' | 'current' {
  const pcb = scopedBoard(project, boardId).project.pcb;
  if (!pcb.zoneFill) return 'unfilled';
  return pcb.zoneFill.source === pcbZoneFillSource(project, lookup, boardId) ? 'current' : 'stale';
}

/** Whether KiCad fills this board's regions again after every change (brief 158); by default only when asked. */
export const pcbRegionsRebuildAutomatically = (pcb: Pcb): boolean => pcb.regionRebuild === 'auto';

/**
 * The copper the regions are on the board now (brief 158): the current fill, or — while it is out of date — the last
 * one, as Altium and KiCad keep a pour's copper until it is rebuilt. Only what still belongs is kept: a region taken
 * away or given another net or layer has no copper until the next fill, and neither has a new one.
 */
export function pouredPcbZoneFill(project: Project, lookup: ModuleLookup, boardId?: string): PcbZoneFill | null {
  const current = currentPcbZoneFill(project, lookup, boardId);
  if (current) return current;
  const local = scopedBoard(project, boardId).project, pcb = local.pcb, fill = pcb.zoneFill;
  if (!fill) return null;
  const zones = new Map((pcb.zones ?? []).map((zone) => [zone.id, zone]));
  const nets = new Set(local.nets.map((net) => net.id)), layers = new Set(pcbConfiguration(pcb).copperLayers);
  return {
    ...fill,
    zones: fill.zones.filter((entry) => zones.get(entry.zoneId)?.netId === entry.netId && zones.get(entry.zoneId)?.layer === entry.layer && layers.has(entry.layer)),
    ...(fill.teardrops ? { teardrops: pcb.teardrops ? fill.teardrops.filter((entry) => nets.has(entry.netId) && layers.has(entry.layer)) : [] } : {}),
  };
}

export function currentPcbZoneFill(project: Project, lookup: ModuleLookup, boardId?: string): PcbZoneFill | null {
  if (pcbZoneFillStatus(project, lookup, boardId) !== 'current') return null;
  const pcb = scopedBoard(project, boardId).project.pcb;
  validateFillIdentities(pcb.zoneFill!, pcb);
  return pcb.zoneFill!;
}

function validateFillIdentities(fill: PcbZoneFill, pcb: Pcb): void {
  const zones = pcb.zones ?? [];
  if (fill.zones.length !== zones.length) throw new Error('Native filling must return every copper zone, including empty zones.');
  for (const entry of fill.zones) {
    const zone = zones.find((zone) => zone.id === entry.zoneId);
    if (!zone || zone.netId !== entry.netId || zone.layer !== entry.layer) throw new Error('The native zone fill changed a zone identity, net or layer.');
  }
}

/** Shared by native refill and atomic route-plus-refill; the caller's draft stays private on failure. */
export function attachPcbZoneFill(project: Project, lookup: ModuleLookup, value: unknown, expectedSource: string, boardId?: string): void {
  const pcb = scopedBoard(project, boardId).project.pcb, source = pcbZoneFillSource(project, lookup, boardId);
  if (expectedSource !== source) throw new Error('The PCB changed while zones were being filled. Refill the current board.');
  const fill = normalizePcbZoneFill(value);
  if (fill.source !== source) throw new Error('The native zone fill belongs to another PCB source.');
  validateFillIdentities(fill, pcb);
  for (const entry of [...fill.zones, ...fill.teardrops ?? []]) {
    for (const polygon of entry.polygons) normalizePcbPolygon(polygon, pcb);
  }
  const nets = new Set(projectForBoard(project, boardById(project, boardId).id).nets.map((net) => net.id));
  if (fill.teardrops?.some((entry) => !nets.has(entry.netId))) throw new Error('The native fill made a teardrop on a net outside this board.');
  if (fill.teardrops?.length && !pcb.teardrops) throw new Error('The native fill made teardrops on a board that has none.');
  pcb.zoneFill = fill;
}
