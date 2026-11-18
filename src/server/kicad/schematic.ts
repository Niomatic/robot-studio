import { randomUUID } from 'node:crypto';
import type { CircuitElement } from '@core/boardCircuit';
import { boardOfPart, projectBoards } from '@core/boards';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import { arrangeSchematic, partSymbolLayout, schematicPicture, SCH, symbolLayout, type SymbolLayout } from '@core/schematic';
import { symbolGraphic, type SymbolPrimitive, type SymbolSide } from '@core/symbols';
import type { ModuleLookup, PartInstance, PinDef, PinRef, Project } from '@core/types';
import { loadEda, type EdaModules } from '../eda/sidecar';
import { intentionalUnused, nativePinFlags, sourcePinPolicy } from './pinPolicy';
import { kicadPicture } from './sheetPictures';
import { pageWires } from './sheetWires';
import { busItems, withRaw } from './sheetBuses';
import type { BusEntry } from '@core/schematicBuses';
import { pageItems } from './sheetNotes';
import { symbolLibrary } from './symbolLibrary';
import { symbolProvenance } from './symbolProvenance';

// The converter uses 15 mm per circuit unit; one shared sheet grid is 100 mil.
const CIRCUIT_SCALE = 2.54 / (SCH.grid * 15);
/** Millimetres on a KiCad sheet per sheet unit. */
const MM = 2.54 / SCH.grid;
const point = (x: number, y: number) => ({ x: x * CIRCUIT_SCALE, y: -y * CIRCUIT_SCALE });

/** A symbol's drawing as the sheet shows it: with the rule under its picture, when it has one. */
const primitivesOf = (layout: SymbolLayout): readonly SymbolPrimitive[] => layout.picture
  ? [...layout.primitives, { type: 'line', x1: 0, y1: layout.picture.y1 + 7, x2: layout.width, y2: layout.picture.y1 + 7, strokeWidth: 1 }]
  : layout.primitives;
const opposite: Record<SymbolSide, SymbolSide> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

function drawingElements(primitives: readonly SymbolPrimitive[], id: string, at: { x: number; y: number }): CircuitElement[] {
  const local = (x: number, y: number) => point(at.x + x, at.y + y);
  return primitives.map((shape, index) => {
    const common = { schematic_component_id: id, stroke_width: shape.strokeWidth * CIRCUIT_SCALE };
    if (shape.type === 'line') {
      const a = local(shape.x1, shape.y1), b = local(shape.x2, shape.y2);
      return { type: 'schematic_line', schematic_line_id: `${id}_line_${index}`, ...common, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }
    if (shape.type === 'circle') return { type: 'schematic_circle', schematic_circle_id: `${id}_circle_${index}`, ...common, center: local(shape.cx, shape.cy), radius: shape.radius * CIRCUIT_SCALE, is_filled: shape.fill === 'foreground' };
    return { type: 'schematic_rect', schematic_rect_id: `${id}_rect_${index}`, ...common, center: local(shape.x + shape.width / 2, shape.y + shape.height / 2), width: shape.width * CIRCUIT_SCALE, height: shape.height * CIRCUIT_SCALE, rotation: 0, is_filled: shape.fill === 'foreground' };
  });
}

interface CircuitOptions { markUnused?: boolean; markUnusedSignals?: boolean; footprintNames?: Record<string, string>; drawing?: boolean }

/** The whole electrical project, including parts connected by cable and unused pins. */
export function schematicCircuit(project: Project, lookup: ModuleLookup, options: CircuitOptions = {}): CircuitElement[] {
  return nativeCircuit(project, lookup, options).circuit;
}

/**
 * With `drawing` (the default) the pages carry what the Robot Studio sheet draws: a net drawn with
 * wires on its board page is written as KiCad wires and junctions, named by one global label, and
 * a part's picture keeps its band (generateSchematic puts the picture in it). Everything else is
 * joined by a global label at each pin. A derived sheet arranged afresh (the carrier's) has no drawing to carry.
 */
function nativeCircuit(project: Project, lookup: ModuleLookup, options: CircuitOptions): { circuit: CircuitElement[]; warnings: string[]; entries: Map<string, BusEntry[]> } {
  const drawing = options.drawing ?? true;
  const arranged = arrangeSchematic(project, lookup);
  const out: CircuitElement[] = [{ type: 'source_group', source_group_id: 'root', is_subcircuit: true, subcircuit_id: 'root' }];
  const active = projectBoards(project).filter((board) => project.parts.some((part) => boardOfPart(project, part.id) === board.id));
  const hierarchy = active.length > 1 || active.some((board) => boardSheets(project, board.id).length > 1);
  if (hierarchy) for (const board of active) for (const sheet of boardSheets(project, board.id)) {
    out.push({ type: 'schematic_sheet', schematic_sheet_id: `${board.id}/${sheet.id}`, name: `${board.id}_${sheet.id}`, display_name: `${board.name} — ${sheet.name}`, sheet_index: out.length });
  }
  const placeOf = (part: PartInstance) => part.schematic ?? arranged[part.id] ?? { x: 0, y: 0 };
  const pageOf = (partId: string) => {
    const page = hierarchy ? schematicSheetOfPart(project, partId) : null;
    return page ? `${page.boardId}/${page.sheetId}` : '';
  };
  const wires: ReturnType<typeof pageWires> = drawing ? pageWires(project, lookup, placeOf, pageOf) : { nets: new Map(), warnings: [] };
  const ports = new Map<string, { source: string; schematic: string; center: { x: number; y: number }; side: SymbolSide; schematic_sheet_id?: string }>();
  const connectedPins = new Set(project.nets.flatMap((net) => net.nodes.map((node) => `${node.partId}.${node.pinId}`)));
  project.parts.forEach((part, index) => {
    const def = lookup(part.moduleId);
    if (!def) throw new Error(`Cannot export schematic: module ${part.moduleId} of ${part.id} is missing.`);
    if (!def.pins?.length) return;
    const layout = drawing ? partSymbolLayout(project, lookup, part)! : symbolLayout(def);
    const page = pageOf(part.id);
    const sheet = page ? { schematic_sheet_id: page } : {};
    const graphic = def.schematicSymbol && symbolGraphic(def.schematicSymbol.kind);
    const provenance = symbolProvenance(def);
    const at = placeOf(part);
    const source = `sc${index}`;
    const schematic = `sch${index}`;
    const ftype = !graphic ? 'simple_chip' : def.schematicSymbol!.kind === 'resistor' ? 'simple_resistor' : def.schematicSymbol!.kind.startsWith('capacitor') ? 'simple_capacitor' : def.schematicSymbol!.kind === 'inductor' ? 'simple_inductor' : 'simple_connector';
    out.push({ type: 'source_component', source_component_id: source, ftype, name: part.id, display_value: def.schematicSymbol?.value ?? part.name, manufacturer_part_number: graphic ? def.specs.manufacturer_part ?? def.name : def.name, subcircuit_id: 'root' });
    out.push({ type: 'schematic_component', ...sheet, schematic_component_id: schematic, source_component_id: source, center: point(at.x + layout.width / 2, at.y + layout.height / 2), size: { width: layout.width * CIRCUIT_SCALE, height: layout.height * CIRCUIT_SCALE }, rotation: 0, is_box_with_pins: false, metadata: { kicad_symbol: {
      properties: {
        Reference: { effects: { hide: false } }, Value: { ...(graphic ? { value: def.schematicSymbol!.value } : {}), effects: { hide: false } },
        Footprint: { value: options.footprintNames?.[part.id] ? `RobotStudio:${options.footprintNames[part.id]}` : '', effects: { hide: true } },
        ...(options.footprintNames?.[part.id] ? { Description: { value: 'Carrier mating interface', effects: { hide: true } } } : {}),
        ...(provenance ? { 'Symbol provenance': { value: provenance, at: { x: 0, y: 0, rotation: 0 }, effects: { hide: true } } } : {}),
      },
    } } });
    out.push(...drawingElements(primitivesOf(layout), schematic, at).map((element) => ({ ...element, ...sheet })));
    def.pins.forEach((pin, pinIndex) => {
      const position = layout.byId[pin.id];
      const sourcePort = `sp_${index}_${pinIndex}`;
      const schematicPort = `schp_${index}_${pinIndex}`;
      const center = point(at.x + position.x, at.y + position.y);
      const number = graphic ? Number(pin.id) : pinIndex + 1;
      // A pin flagged "not connected" on the sheet is a no-connect in KiCad too, whatever kind it is.
      const noConnect = !connectedPins.has(`${part.id}.${pin.id}`) && (options.markUnused || !!part.schematic?.noConnect?.includes(pin.id) || ((options.markUnusedSignals ?? true) && intentionalUnused(pin)));
      out.push({ type: 'source_port', source_port_id: sourcePort, source_component_id: source, name: pin.id, pin_number: number, port_hints: [pin.id, `pin${number}`], subcircuit_id: 'root', ...nativePinFlags(def, pin), ...(noConnect ? { do_not_connect: true } : {}) });
      // The pinned custom-symbol builder deduplicates display labels; repeated 5V/GND names must keep distinct terminals.
      out.push({ type: 'schematic_port', ...sheet, schematic_port_id: schematicPort, schematic_component_id: schematic, source_port_id: sourcePort, pin_number: number, display_pin_label: pin.id, center, side_of_component: position.side, distance_from_component_edge: 0 });
      ports.set(`${part.id}.${pin.id}`, { source: sourcePort, schematic: schematicPort, center, side: position.side, ...sheet });
    });
  });
  project.nets.forEach((net, index) => {
    const sourceNet = `net_${index}`;
    out.push({ type: 'source_net', source_net_id: sourceNet, name: net.name, member_source_group_ids: [], subcircuit_id: 'root' });
    const drawn = wires.nets.get(net.id);
    const labelled = drawn && new Set(drawn.labelled.map((pin) => `${pin.partId}.${pin.pinId}`));
    const connected: string[] = [];
    net.nodes.forEach((node, nodeIndex) => {
      const port = ports.get(`${node.partId}.${node.pinId}`);
      if (!port) throw new Error(`Cannot export schematic: ${net.name} refers to missing pin ${node.partId}.${node.pinId}.`);
      connected.push(port.source);
      if (labelled && !labelled.has(`${node.partId}.${node.pinId}`)) return;
      out.push({ type: 'schematic_net_label', ...(port.schematic_sheet_id ? { schematic_sheet_id: port.schematic_sheet_id } : {}), schematic_net_label_id: `label_${index}_${nodeIndex}`, source_net_id: sourceNet, source_port_id: port.source, schematic_port_id: port.schematic, text: net.name, center: port.center, anchor_position: port.center, anchor_side: opposite[port.side] });
    });
    out.push({ type: 'source_trace', source_trace_id: `st_${index}`, connected_source_port_ids: connected, connected_source_net_ids: [sourceNet], subcircuit_id: 'root' });
    if (!drawn) return;
    // All of a wired net is on its page (the sheet draws a net that leaves it with labels).
    const page = ports.get(`${net.nodes[0].partId}.${net.nodes[0].pinId}`)!.schematic_sheet_id;
    const sheet = page ? { schematic_sheet_id: page } : {};
    out.push({ type: 'schematic_trace', ...sheet, schematic_trace_id: `trace_${index}`, source_trace_id: `st_${index}`, edges: drawn.segments.map(([a, b]) => ({ from: point(a.x, a.y), to: point(b.x, b.y) })), junctions: drawn.junctions.map((p) => point(p.x, p.y)) });
    if (drawn.name) {
      const at = point(drawn.name.at.x, drawn.name.at.y);
      out.push({ type: 'schematic_net_label', ...sheet, schematic_net_label_id: `name_${index}`, source_net_id: sourceNet, text: net.name, center: at, anchor_position: at, anchor_side: drawn.name.side });
    }
    for (const [i, name] of (drawn.names ?? []).entries()) {
      const at = point(name.at.x, name.at.y);
      out.push({ type: 'schematic_net_label', ...sheet, schematic_net_label_id: `entry_${index}_${i}`, source_net_id: sourceNet, text: net.name, center: at, anchor_position: at, anchor_side: name.side });
    }
  });
  // Bus members drawn as wires to their entries: the entries the page writes beside its bus (brief 166, S3b).
  const entries = new Map([...wires.nets].flatMap(([id, drawn]) => (drawn.entries ? [[id, drawn.entries] as const] : [])));
  return { circuit: out, warnings: wires.warnings, entries };
}

interface ExportedSymbol {
  at?: { x: number; y: number };
  libraryId?: string;
  pinNames?: { hide?: boolean };
  pinNumbers?: { hide?: boolean };
  subSymbols?: ExportedSymbol[];
  uuid?: string | { value: string };
  properties?: { key: string; value: string; at?: { x: number; y: number }; effects?: { justify?: unknown } }[];
  pins?: { uuid?: string | { value: string }; numberString?: string; _sxNumber?: { value: string } }[];
  getString?(): string;
}
interface SchematicConverter {
  runUntilFinished(): void;
  getOutputString(): string;
  getOutput(): ExportedSchematic;
  getOutputFiles(options: { schematicFilename: string }): { filename: string; content: string }[];
}
interface ExportedSchematic {
  symbols?: ExportedSymbol[];
  globalLabels?: { at?: { x: number; y: number }; value?: string }[];
  libSymbols?: { symbols?: ExportedSymbol[] };
  sheets?: { position?: { x: number; y: number }; size?: { width: number; height: number }; properties?: { at?: { x: number; y: number }; value: string }[] }[];
  paper?: { size?: string; isPortrait?: boolean };
  images?: unknown[];
  texts?: unknown[];
  rectangles?: unknown[];
  polylines?: unknown[];
  titleBlock?: unknown;
  getString(): string;
}
type KicadImage = new (params: { position: [number, number]; scale: number; uuid: string; data: string[] }) => unknown;
type SchematicEda = EdaModules & { CircuitJsonToKicadSchConverter: new (circuit: CircuitElement[]) => SchematicConverter; KicadSch: { parse(text: string): ExportedSchematic[] }; TextEffectsJustify: new (options: { horizontal: 'left' }) => unknown; SymbolLibId: new (value: string) => unknown; Image?: KicadImage };
const uuidOf = (uuid: ExportedSymbol['uuid']): string | undefined => typeof uuid === 'string' ? uuid : uuid?.value;

export interface GeneratedSchematic { text: string; files?: Record<string, string>; libraryFiles?: Record<string, string>; erc?: Project['ercSettings']; pinPolicy?: ReturnType<typeof sourcePinPolicy>; uuidParts: Record<string, string>; uuidPins: Record<string, PinRef>; warnings: string[] }
export function validateSchematicFilename(filename: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*\.kicad_sch$/i.test(filename) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(filename)) throw new Error(`Unsafe KiCad schematic filename: ${filename}.`);
}

/**
 * What each page draws beside the circuit (brief 166) — its notes, its lines, arrows and rectangles — on the KiCad page that
 * holds its parts, placed from one of its symbols, and every page's title block: the robot and the page, the board and the
 * page's number, the revision, company and who drew it, the date the page was last edited.
 */
function writePages(eda: SchematicEda, project: Project, lookup: ModuleLookup, outputs: ExportedSchematic[], busEntries: Map<string, BusEntry[]>): { written: number; left: number; raw: Map<ExportedSchematic, string[]> } {
  let written = 0;
  const raw = new Map<ExportedSchematic, string[]>();
  const pages = new Set<string>();
  const parse = (text: string) => eda.KicadSch.parse(text) as Parameters<typeof pageItems>[0] extends (text: string) => infer R ? R : never;
  for (const output of outputs) {
    const anchor = (output.symbols ?? []).flatMap((symbol) => {
      const part = project.parts.find((item) => item.id === symbol.properties?.find((property) => property.key === 'Reference')?.value);
      const page = part?.schematic && symbol.at ? schematicSheetOfPart(project, part.id) : null;
      return page ? [{ part: part!, at: symbol.at!, page, layout: partSymbolLayout(project, lookup, part!)! }] : [];
    })[0];
    if (!anchor) {
      // A page with no parts of its own — the root of a hierarchy — still says what it is.
      const items = pageItems(parse, { title: { title: project.name, block: project.titleBlock } }, 'root', () => [0, 0]);
      if (items.titleBlock) output.titleBlock = items.titleBlock;
      continue;
    }
    const key = `${anchor.page.boardId}/${anchor.page.sheetId}`;
    if (pages.has(key)) continue;
    pages.add(key);
    const board = projectBoards(project).find((item) => item.id === anchor.page.boardId)!, sheets = boardSheets(project, board.id);
    const index = sheets.findIndex((sheet) => sheet.id === anchor.page.sheetId), sheet = sheets[index];
    const { x, y } = anchor.part.schematic!;
    const toKicad = (px: number, py: number): [number, number] => [anchor.at.x + (px - x - anchor.layout.width / 2) * MM, anchor.at.y + (py - y - anchor.layout.height / 2) * MM];
    const title = { title: `${project.name} — ${sheet.name}`, page: `${board.name}, page ${index + 1} of ${sheets.length}`, ...(sheet.editedAt ? { date: sheet.editedAt.slice(0, 10) } : {}), block: project.titleBlock };
    const items = pageItems(parse, { notes: sheet.notes, shapes: sheet.shapes, title }, key, toKicad);
    output.texts = [...(output.texts ?? []), ...items.texts];
    output.rectangles = [...(output.rectangles ?? []), ...items.rectangles];
    output.polylines = [...(output.polylines ?? []), ...items.polylines];
    if (items.titleBlock) output.titleBlock = items.titleBlock;
    written += items.texts.length;
    const buses = busItems(project, sheet.buses ?? [], busEntries, key, toKicad);
    if (buses.length) raw.set(output, buses);
  }
  // Only the boards this export holds parts of: exporting one board leaves the others' notes out on purpose.
  const all = projectBoards(project).filter((board) => project.parts.some((part) => boardOfPart(project, part.id) === board.id))
    .reduce((count, board) => count + boardSheets(project, board.id).reduce((n, sheet) => n + (sheet.notes?.length ?? 0), 0), 0);
  return { written, left: all - written, raw };
}

function separateHierarchy(output: ExportedSchematic, project: Project, lookup: ModuleLookup): void {
  if (!output.sheets?.length || !output.symbols?.length) return;
  let right = 0;
  for (const symbol of output.symbols) {
    const reference = symbol.properties?.find((property) => property.key === 'Reference')?.value;
    const part = project.parts.find((part) => part.id === reference);
    if (!part || !symbol.at) throw new Error('KiCad root symbol position was lost.');
    const layout = symbolLayout(lookup(part.moduleId)!);
    right = Math.max(right, symbol.at.x + (layout.bounds.x1 - layout.width / 2) * 2.54 / SCH.grid);
    for (const property of symbol.properties ?? []) {
      if (!property.at || !['Reference', 'Value'].includes(property.key)) continue;
      const justify = property.effects?.justify as { horizontal?: string } | undefined;
      // Conservative native-font advance keeps full, unwrapped values out of the hierarchy strip.
      right = Math.max(right, property.at.x + property.value.length * 1.27 * (justify?.horizontal === 'left' ? 1 : justify?.horizontal === 'right' ? 0 : 0.5));
    }
  }
  for (const label of output.globalLabels ?? []) if (label.at) right = Math.max(right, label.at.x + (label.value?.length ?? 0) * 1.27 + 3);
  const shift = Math.max(0, right + 10 - Math.min(...output.sheets.map((sheet) => sheet.position?.x ?? 0)));
  if (!shift) return;
  let requiredWidth = 0, requiredHeight = 0;
  for (const sheet of output.sheets) {
    if (!sheet.position || !sheet.size) throw new Error('KiCad hierarchy sheet bounds were lost.');
    sheet.position.x += shift;
    for (const property of sheet.properties ?? []) if (property.at) property.at.x += shift;
    requiredWidth = Math.max(requiredWidth, sheet.position.x + sheet.size.width + 25.4, ...(sheet.properties ?? []).map((property) => (property.at?.x ?? sheet.position!.x) + property.value.length * 1.524 + 25.4));
    requiredHeight = Math.max(requiredHeight, sheet.position.y + sheet.size.height + 25.4);
  }
  const papers = [{ size: 'A4', width: 297, height: 210 }, { size: 'A3', width: 420, height: 297 }, { size: 'A2', width: 594, height: 420 }, { size: 'A1', width: 841, height: 594 }, { size: 'A0', width: 1189, height: 841 }];
  const previous = papers.find((paper) => paper.size === output.paper?.size);
  if (!output.paper || !previous) throw new Error('The native hierarchy paper size is unsupported. Export each board separately.');
  requiredWidth = Math.max(requiredWidth, output.paper.isPortrait ? previous.height : previous.width);
  requiredHeight = Math.max(requiredHeight, output.paper.isPortrait ? previous.width : previous.height);
  const paper = papers.find((paper) => paper.width >= requiredWidth && paper.height >= requiredHeight);
  // The pinned writer emits invalid custom-size paper; use native-verified standard sheets only.
  if (!paper) throw new Error('The native hierarchy exceeds A0 paper. Export each board separately.');
  output.paper.size = paper.size;
  output.paper.isPortrait = false;
}

/** A part's picture as a KiCad sheet image in the band of its symbol (KiCad 10 has no images inside symbols). */
function pictureImage(eda: SchematicEda, project: Project, lookup: ModuleLookup, part: PartInstance, symbol: ExportedSymbol): unknown | null {
  const picture = schematicPicture(project, lookup, part);
  const layout = partSymbolLayout(project, lookup, part);
  if (!picture || !layout?.picture) return null;
  if (!eda.Image) throw new Error('The pinned EDA sidecar must expose KiCad sheet images. Restore eda/index.mjs.');
  if (!symbol.at) throw new Error(`KiCad symbol position was lost for ${part.id}.`);
  const { x0, y0, x1, y1 } = layout.picture;
  // The symbol stands at the centre of its box; the sheet's y and KiCad's both run down.
  const at: [number, number] = [symbol.at.x + ((x0 + x1) / 2 - layout.width / 2) * MM, symbol.at.y + ((y0 + y1) / 2 - layout.height / 2) * MM];
  return new eda.Image({ position: at.map((v) => Math.round(v * 1e4) / 1e4) as [number, number], ...kicadPicture(picture, { width: (x1 - x0) * MM, height: (y1 - y0) * MM }), uuid: randomUUID() });
}

export async function generateSchematic(project: Project, lookup: ModuleLookup, options: { rootFilename?: string; physicalPinIds?: boolean; markUnused?: boolean; markUnusedSignals?: boolean; footprintNames?: Record<string, string>; drawing?: boolean } = {}): Promise<GeneratedSchematic> {
  const rootFilename = options.rootFilename ?? 'robot.kicad_sch';
  validateSchematicFilename(rootFilename);
  const drawing = options.drawing ?? true;
  const { circuit, warnings: drawingWarnings, entries: busEntries } = nativeCircuit(project, lookup, options);
  const expected = circuit.filter((element) => element.type === 'schematic_component').length;
  if (!expected) throw new Error('There are no electrical parts to export as a schematic.');
  const eda = await loadEda() as SchematicEda;
  if (!eda.CircuitJsonToKicadSchConverter) throw new Error('The installed EDA core does not provide KiCad schematic conversion. Restore the pinned eda/ installation.');
  const converter = new eda.CircuitJsonToKicadSchConverter(circuit);
  converter.runUntilFinished();
  const hierarchy = circuit.some((element) => element.type === 'schematic_sheet');
  const outputs = hierarchy ? converter.getOutputFiles({ schematicFilename: rootFilename }).map((file) => {
    validateSchematicFilename(file.filename);
    if (!eda.KicadSch) throw new Error('The pinned EDA sidecar must expose its KiCad schematic parser. Restore eda/index.mjs.');
    const output = eda.KicadSch.parse(file.content)[0];
    if (!output) throw new Error(`The EDA core returned an invalid schematic page: ${file.filename}.`);
    return { filename: file.filename, output };
  }) : [{ filename: rootFilename, output: converter.getOutput() }];
  if (new Set(outputs.map((file) => file.filename.toLowerCase())).size !== outputs.length || outputs[0]?.filename !== rootFilename) throw new Error('The EDA core returned duplicate or missing schematic filenames.');
  const symbols = outputs.flatMap(({ output }) => output.symbols ?? []);
  const labels = circuit.filter((element) => element.type === 'schematic_net_label').length;
  if (symbols.length !== expected || outputs.reduce((count, { output }) => count + (output.globalLabels?.length ?? 0), 0) !== labels) {
    throw new Error('The EDA core returned an incomplete KiCad schematic; nothing was exported.');
  }
  const uuidParts: Record<string, string> = {};
  const uuidPins: Record<string, PinRef> = {};
  const references = new Set<string>();
  let pictured = 0;
  for (const { output } of outputs) for (const symbol of output.symbols ?? []) {
    const reference = symbol.properties?.find((property) => property.key === 'Reference')?.value;
    const part = project.parts.find((part) => part.id === reference);
    if (!reference || !part || references.has(reference)) throw new Error('A KiCad schematic symbol lost or duplicated its original Robot Studio reference.');
    references.add(reference);
    const layout = symbolLayout(lookup(part.moduleId)!);
    // Vertical global labels occupy the top/bottom leads; battery text belongs beside the plates.
    if (layout.device === 'battery' && layout.pins.some((pin) => pin.side === 'bottom')) {
      if (!symbol.at || !eda.TextEffectsJustify) throw new Error(`KiCad battery label positioning is unavailable for ${reference}.`);
      for (const key of ['Reference', 'Value']) {
        const property = symbol.properties?.find((property) => property.key === key);
        if (!property?.at || !property.effects) throw new Error(`KiCad battery ${key} position was lost for ${reference}.`);
        property.at.x = symbol.at.x + (layout.body.x1 - layout.width / 2 + 20) * 2.54 / SCH.grid;
        property.at.y = symbol.at.y + (key === 'Reference' ? -1.27 : 1.27);
        property.effects.justify = new eda.TextEffectsJustify({ horizontal: 'left' });
      }
    }
    // The converter's metadata path emits these fields on instances, where KiCad rejects them.
    const library = output.libSymbols?.symbols?.find((entry) => entry.libraryId === symbol.libraryId);
    if (!library) throw new Error(`KiCad schematic library identity was lost for ${reference}.`);
    const footprint = library.properties?.find((property) => property.key === 'Footprint');
    if (footprint) footprint.value = symbol.properties?.find((property) => property.key === 'Footprint')?.value ?? '';
    const filters = library.properties?.find((property) => property.key === 'ki_fp_filters');
    if (filters && options.footprintNames?.[reference]) filters.value = `RobotStudio:${options.footprintNames[reference]}`;
    const standard = !!lookup(part.moduleId)?.schematicSymbol;
    const pins = lookup(part.moduleId)?.pins ?? [];
    if (options.physicalPinIds && !standard) {
      for (const entry of symbol.pins ?? []) {
        const pin = pins[Number(entry.numberString) - 1];
        if (!pin) throw new Error(`Native carrier pin identity was lost for ${reference}.`);
        entry.numberString = pin.id;
      }
      // kicadts.numberString writes an instance's inline number. Library definitions
      // require their existing (number ...) child, or KiCad loses every physical pin.
      for (const entry of (library.subSymbols ?? []).flatMap((entry) => entry.pins ?? [])) {
        const pin = pins[Number(entry.numberString) - 1];
        if (!pin || !entry._sxNumber) throw new Error(`Native carrier library pin identity was lost for ${reference}.`);
        entry._sxNumber.value = pin.id;
      }
    }
    const expectedNumbers = pins.map((pin, index) => standard || options.physicalPinIds ? pin.id : String(index + 1));
    const libraryNumbers = (library.subSymbols ?? []).flatMap((symbol) => symbol.pins ?? []).map((pin) => pin.numberString);
    if (libraryNumbers.length !== pins.length || new Set(libraryNumbers).size !== pins.length || expectedNumbers.some((number) => !libraryNumbers.includes(number))) {
      throw new Error(`KiCad library pin identities were lost for ${reference}; nothing was exported.`);
    }
    if (library.pinNames) library.pinNames.hide = standard;
    if (library.pinNumbers) library.pinNumbers.hide = !standard;
    const instanceNumbers = (symbol.pins ?? []).map((pin) => pin.numberString);
    if (instanceNumbers.length !== pins.length || new Set(instanceNumbers).size !== pins.length || expectedNumbers.some((number) => !instanceNumbers.includes(number))) throw new Error(`KiCad schematic pin identities were lost for ${reference}.`);
    for (const element of [symbol, ...(symbol.pins ?? [])]) {
      const uuid = uuidOf(element.uuid);
      if (!uuid || Object.hasOwn(uuidParts, uuid)) throw new Error(`KiCad schematic UUID identity was lost for ${reference}.`);
      uuidParts[uuid] = reference;
    }
    for (const pin of symbol.pins ?? []) {
      const original = lookup(part.moduleId)?.schematicSymbol || options.physicalPinIds ? pins.find((original) => original.id === pin.numberString) : pins[Number(pin.numberString) - 1];
      const uuid = uuidOf(pin.uuid);
      if (!uuid || !original) throw new Error(`KiCad schematic pin identity was lost for ${reference}.`);
      uuidPins[uuid] = { partId: reference, pinId: original.id };
    }
    const image = drawing ? pictureImage(eda, project, lookup, part, symbol) : null;
    if (image) { output.images = [...(output.images ?? []), image]; pictured++; }
  }
  const notes = drawing ? writePages(eda, project, lookup, outputs.map(({ output }) => output), busEntries) : { written: 0, left: 0, raw: new Map<ExportedSchematic, string[]>() };
  for (const { output } of outputs) separateHierarchy(output, project, lookup);
  const libraryFiles = symbolLibrary(outputs.map(({ output }) => output), eda.SymbolLibId);
  // What the pinned EDA core has no object for — a bus, its entries — goes into the page as KiCad writes it (brief 166, S3b).
  const files = Object.fromEntries(outputs.map(({ filename, output }) => [filename, withRaw(output.getString(), notes.raw.get(output))]));
  if (Object.values(files).some((text) => !text.startsWith('(kicad_sch'))) throw new Error('The EDA core returned an invalid KiCad schematic; nothing was exported.');
  return { text: files[rootFilename], ...(hierarchy ? { files } : {}), libraryFiles, ...(project.ercSettings ? { erc: project.ercSettings } : {}), pinPolicy: sourcePinPolicy(project, lookup, options.markUnused), uuidParts, uuidPins, warnings: [
    'Symbols represent the catalog modules and their external pins; circuitry inside purchased modules is not expanded.',
    ...(options.markUnused ? ['Unused carrier mating contacts have intentional no-connect markers.'] : ['Unused signal/passive/power-output pins have intentional NC markers; required power and ground remain subject to ERC.']),
    ...(drawing ? ['Nets drawn with wires on their board page are KiCad wires named by one global label; supplies, nets that leave a page and nets the sheet labels keep a global label at every pin.'] : []),
    ...(pictured ? [`${pictured} part picture(s) are sheet images in their symbol's band: KiCad 10 cannot hold an image inside a symbol, so a symbol moved in KiCad leaves its picture behind.`] : []),
    ...(notes.left ? [`${notes.left} note(s) are on pages with no part, which KiCad gets no page for: they were not exported.`] : []),
    ...drawingWarnings,
  ] };
}
