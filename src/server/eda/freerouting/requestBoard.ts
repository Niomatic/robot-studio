import { boardCircuit, type RouteRequest } from '@core/boardCircuit';
import { createProject } from '@core/project';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { PCB_COPPER_COUNTS } from '@core/pcbStack';
import { normalizePcbKeepout } from '@core/pcbZones';
import { normalizePcbNetClasses } from '@core/pcbNetClasses';
import type { ModuleDef, Vec2 } from '@core/types';
import { configureNativeBoard, nativeDrcRules, nativeProject } from '../../kicad/board';
import { nativeFootprintBundle } from '../../kicad/footprintBundle';
import { loadEda } from '../sidecar';
import { routingTemplate } from './routingTemplate';

/** A private geometric routing template, never a manufacturer footprint or assembly BOM. */
export async function requestBoard(request: RouteRequest) {
  const project = createProject('Private routing job');
  const singles = request.singlePadNets ?? [];
  if (!Array.isArray(singles) || singles.length > 4096 || singles.some((net) => !Array.isArray(net.nodes) || net.nodes.length !== 1)) throw new Error('Single-pad routing constraints require at most 4096 nets with exactly one physical contact each.');
  const routingNets = [...request.nets, ...singles];
  const placedParts = new Set(request.parts.filter((part) => part.pads.length).map((part) => part.id));
  const count = request.layers?.length ?? 2;
  if (!PCB_COPPER_COUNTS.includes(count as typeof PCB_COPPER_COUNTS[number])) throw new Error(`Routing supports ${PCB_COPPER_COUNTS.join(', ')} copper layers.`);
  project.pcb = {
    width: request.width, height: request.height, placements: {}, traces: [], vias: [],
    stackup: request.stackup ?? { copperLayers: count, thickness: request.rules.thickness },
    rules: Object.fromEntries(['signalWidth', 'powerWidth', 'clearance', 'edgeClearance', 'viaDrill', 'viaDiameter'].map((key) => [key, request.rules[key as keyof RouteRequest['rules']]])) as typeof project.pcb.rules,
    holes: (request.holes ?? []).filter((hole) => !hole.partId || !placedParts.has(hole.partId)).map((hole, index) => ({ id: `H${index}`, at: hole.at, diameter: hole.diameter })),
  };
  const config = pcbConfiguration(project.pcb);
  if (request.keepouts !== undefined) {
    if (!Array.isArray(request.keepouts) || request.keepouts.length > 256) throw new Error('A routing request supports at most 256 native keepouts.');
    const keepouts = request.keepouts.map((region) => normalizePcbKeepout(region, project.pcb));
    if (new Set(keepouts.map((region) => region.id)).size !== keepouts.length) throw new Error('Routing keepout IDs must be unique.');
    if (keepouts.length) project.pcb.keepouts = keepouts;
  }
  if (request.stitchVias !== undefined) {
    // A stitching via is fixed copper the router must keep its clearance from: a track and via keepout of its size.
    if (!Array.isArray(request.stitchVias) || request.stitchVias.length > 5000) throw new Error('A routing request supports at most 5000 stitching vias.');
    const sides = 12, grow = 1 / Math.cos(Math.PI / sides), clamp = (value: number, max: number) => +Math.min(max, Math.max(0, value)).toFixed(4);
    const disks = request.stitchVias.map((via, index) => {
      const radius = (via.diameter / 2 + via.clearance) * grow;
      if (!Array.isArray(via.at) || !via.at.every(Number.isFinite) || !(radius > 0 && radius < 10)) throw new Error('A stitching via of the routing request is malformed.');
      return normalizePcbKeepout({ id: `stitch_${index}`, layers: config.copperLayers, tracks: true, vias: true, pads: false, pours: false,
        polygon: { outer: Array.from({ length: sides }, (_, i) => [clamp(via.at[0] + radius * Math.cos(2 * Math.PI * i / sides), request.width), clamp(via.at[1] + radius * Math.sin(2 * Math.PI * i / sides), request.height)]), holes: [] } });
    });
    if (disks.length) project.pcb.keepouts = [...project.pcb.keepouts ?? [], ...disks];
  }
  if (JSON.stringify(config.copperLayers) !== JSON.stringify(request.layers ?? ['top', 'bottom'])) throw new Error('Routing stackup and enabled layers disagree.');
  const padNodes = new Map<string, { partId: string; pinId: string }>();
  request.parts.forEach((part, partIndex) => {
    if (!part.pads.length) return;
    const x = (Math.min(...part.pads.map((pad) => pad.x)) + Math.max(...part.pads.map((pad) => pad.x))) / 2;
    const y = (Math.min(...part.pads.map((pad) => pad.y)) + Math.max(...part.pads.map((pad) => pad.y))) / 2;
    const rotation = part.pads[0].rotation ?? 0, radians = rotation * Math.PI / 180;
    // Through-hole pads are on every layer, so their part routes as if on top; surface-mount lands keep their side, mirrored like any bottom part.
    const side = part.pads.find((pad) => pad.side)?.side ?? 'top', mirror = side === 'bottom' ? -1 : 1;
    const local = (px: number, py: number): Vec2 => { const dx = px - x, dy = py - y; return [mirror * (dx * Math.cos(radians) - dy * Math.sin(radians)), -(dx * Math.sin(radians) + dy * Math.cos(radians))]; };
    const pads = part.pads.map((pad, padIndex) => {
      if (Math.abs((pad.rotation ?? 0) - rotation) > 1e-8) throw new Error('A routing footprint has inconsistent pad rotations.');
      const node = `${part.id}.${pad.pin}`;
      if (padNodes.has(node)) throw new Error('Routing pad identity is duplicated.');
      padNodes.set(node, { partId: part.id, pinId: pad.pin });
      return { number: String(padIndex + 1), pinId: pad.pin, at: local(pad.x, pad.y), size: pad.size ?? [request.rules.padDiameter, request.rules.padDiameter] as Vec2, drill: pad.drill ?? request.rules.padDrill, shape: pad.shape ?? 'circle' as const };
    });
    const holes = (request.holes ?? []).filter((hole) => hole.partId === part.id).map((hole, index) => ({ id: `H${index}`, at: local(...hole.at), diameter: hole.diameter }));
    const width = Math.max(.2, ...pads.map((pad) => 2 * Math.abs(pad.at[0]) + pad.size[0]), ...holes.map((hole) => 2 * Math.abs(hole.at[0]) + hole.diameter));
    const height = Math.max(.2, ...pads.map((pad) => 2 * Math.abs(pad.at[1]) + pad.size[1]), ...holes.map((hole) => 2 * Math.abs(hole.at[1]) + hole.diameter));
    if (!part.courtyard || part.courtyard.length < 3) throw new Error(`Routing footprint ${part.id} requires its actual source courtyard.`);
    const courtyard = part.courtyard.map((point) => local(...point));
    const def: ModuleDef = { id: `routing${partIndex}`, name: 'Private routing pad geometry', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: pads.map((pad) => ({ id: pad.pinId, name: pad.pinId, kind: 'passive' })), footprint: { width, height, pads, holes, courtyard } };
    project.customModules.push(def);
    project.parts.push({ id: part.id, moduleId: def.id, name: part.id, position: [0, 0, 0], rotation: [0, 0, 0] });
    project.pcb.placements[part.id] = { x, y, rotation, side };
  });
  const names = new Set<string>(), bound = new Set<string>();
  project.nets = routingNets.map((net, index) => {
    if (names.has(net.name) || !net.name || !Number.isFinite(net.width) || net.width <= 0) throw new Error('Routing nets require unique names and positive finite widths.');
    names.add(net.name);
    const nodes = net.nodes.map((id) => { const node = padNodes.get(id); if (!node || bound.has(id)) throw new Error(`Routing pad ${id} is missing or assigned more than once.`); bound.add(id); return node; });
    return { id: `N${index}`, name: net.name, nodes };
  });
  const classNets = routingNets.flatMap((net, index) => net.minWidth === undefined && net.maxWidth === undefined && net.clearance === undefined && net.viaDrill === undefined && net.viaDiameter === undefined ? [] : [{ net, index }]);
  if (classNets.length) {
    const definitions = new Map<string, { id: string; name: string; trackWidth: number; minWidth: number; maxWidth: number; clearance: number; viaDrill: number; viaDiameter: number }>();
    const assignments = classNets.map(({ net, index }) => {
      const dimensions = { trackWidth: net.width, minWidth: net.minWidth ?? net.width, maxWidth: net.maxWidth ?? 10, clearance: net.clearance ?? request.rules.clearance, viaDrill: net.viaDrill ?? request.rules.viaDrill, viaDiameter: net.viaDiameter ?? request.rules.viaDiameter };
      const key = JSON.stringify(dimensions);
      if (!definitions.has(key)) definitions.set(key, { id: `route${definitions.size}`, name: `Routing class ${definitions.size + 1}`, ...dimensions });
      return { netId: `N${index}`, classId: definitions.get(key)!.id };
    });
    project.pcb.netClasses = normalizePcbNetClasses({ classes: [...definitions.values()], assignments });
  }
  const lookup = (id: string) => project.customModules.find((module) => module.id === id);
  const circuit = boardCircuit(project, lookup);
  // Preserve arbitrary per-net targets, including ground, rather than re-inferring pin kinds.
  for (const element of circuit) if (element.type === 'source_net') element.trace_width = routingNets.find((net) => net.name === element.name)!.width;
  const eda = await loadEda(), converter = new eda.CircuitJsonToKicadPcbConverter(circuit);
  converter.runUntilFinished();
  const bundle = await nativeFootprintBundle(await configureNativeBoard(converter.getOutputString(), project.pcb), project, lookup);
  type Footprint = Parameters<typeof routingTemplate>[0];
  const parser = eda as unknown as { parseKicadMod(text: string): Footprint; KicadPcb: { parse(text: string): { footprints: Footprint[]; graphicLines: { layer?: { getString(): string }; start?: { x: number; y: number }; end?: { x: number; y: number } }[]; getString(): string }[] } };
  const native = parser.KicadPcb.parse(bundle.text)[0];
  for (const footprint of native.footprints) routingTemplate(footprint);
  // Serialize Fab reference changes as well as the AST's board-only attributes.
  bundle.text = native.getString().replace(/\(layer ("?)F\.SilkS\1\)/g, '(layer "F.Fab")');
  for (const [name, text] of Object.entries(bundle.files)) if (name.endsWith('.kicad_mod') && typeof text === 'string') bundle.files[name] = routingTemplate(parser.parseKicadMod(text));
  const edges = native.graphicLines.filter((line) => line.layer?.getString().includes('Edge.Cuts')).flatMap((line) => [line.start, line.end]).filter((point) => !!point);
  const origin = [Math.min(...edges.map((point) => point!.x)), Math.min(...edges.map((point) => point!.y))];
  if (origin.some((value) => !Number.isFinite(value))) throw new Error('Private routing board has no exact outline datum.');
  return { board: bundle.text, project: await nativeProject(circuit, project.pcb, project.nets), rules: nativeDrcRules(project.pcb, project.nets, circuit), files: bundle.files, origin, keepouts: [...project.pcb.keepouts ?? [], ...emptySide(config.copperLayers, request.width, request.height)] };
}

/**
 * KiCad builds a single-sided board as two copper layers (brief 156): the side without copper is one keepout for the
 * router, so it never lays a track or a via there.
 */
function emptySide(layers: readonly string[], width: number, height: number) {
  if (layers.length !== 1) return [];
  return [{ id: 'single_sided', name: 'Single-sided board: no copper on this side', layers: [layers[0] === 'top' ? 'bottom' : 'top'], polygon: { outer: [[0, 0], [width, 0], [width, height], [0, height]], holes: [] }, tracks: true, vias: true, pads: false, pours: true }];
}
