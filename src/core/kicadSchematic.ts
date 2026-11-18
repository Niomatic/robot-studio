import { applyCommand } from './commands';
import { symbolPlaceNear } from './commands/parts';
import { geometryBounds } from './geometry';
import { kicadModule, kicadPins, kicadSymbol, type kicadFootprint } from './kicadLibrary';
import { child, children, isList, numbersOf, parseSx, type Sx } from './kicadSexpr';
import { createProject, makeLookup, normalizeModule, normalizeProject } from './project';
import { projectBoards } from './boards';
import { canTurn, SCH, symbolOriginAt } from './schematic';
import { projectForSchematicSheet } from './schematicSheets';
import type { SymbolTurn } from './symbols';
import type { ModuleDef, ModuleLookup, Net, PartInstance, Project } from './types';

/**
 * A schematic drawn in KiCad opened as a project of this studio (brief 166, S3d). kicad-cli's netlist says what is connected —
 * hierarchy, units and power symbols already resolved —; the sheet files say what each symbol looks like and where it stands.
 * Each KiCad page becomes a page of one board, each component a part under its own reference, each net a net. The wires are
 * not taken over: the studio draws each net again between the symbols, which keep their places. Pure: the server reads the files.
 */

/** The netlist kicad-cli writes (`sch export netlist`, its s-expression form): the pages, the components and the nets. */
export interface KicadNetlist {
  sheets: { path: string; name: string; file: string; title: string }[];
  components: { ref: string; value: string; footprint: string; libId: string; sheet: string; file: string; uuids: string[] }[];
  nets: { name: string; nodes: { ref: string; pin: string; noConnect: boolean }[] }[];
}

/** What a sheet file holds that the netlist does not: each symbol's drawing, and where each placed symbol stands (mm). */
export interface KicadSheetFile {
  libSymbols: Sx[];
  placed: Map<string, { libId: string; libName: string; at: [number, number]; angle: number; unit: number }>;
}

/** What the server hands over: the netlist, the sheet files by the name the netlist gives them, the footprints read (or why not). */
export interface KicadImportInput {
  name: string;
  netlist: KicadNetlist;
  sheets: Map<string, KicadSheetFile>;
  footprints: Map<string, ReturnType<typeof kicadFootprint> | string>;
}

/**
 * The same as plain text — the netlist, each sheet file once with the names it is known by, the footprints read — so that the
 * reading and the building run in a worker thread (brief 154); the project is made of nothing else.
 */
export interface KicadImportTexts {
  name: string;
  netlist: string;
  sheets: { names: string[]; text: string }[];
  footprints: [string, ReturnType<typeof kicadFootprint> | string][];
}

export function kicadProjectFromTexts(input: KicadImportTexts): { project: Project; warnings: string[] } {
  const sheets = new Map<string, KicadSheetFile>(), warnings: string[] = [];
  for (const file of input.sheets) {
    try {
      const read = readKicadSheet(parseSx(file.text));
      for (const name of file.names) sheets.set(name, read);
    } catch (error) {
      warnings.push(`${file.names[0]} could not be read (${(error as Error).message}): its parts are placed where there is room.`);
    }
  }
  // Every module of an opened schematic is its own: no library is asked.
  const read = kicadProject({ name: input.name, netlist: readKicadNetlist(parseSx(input.netlist)), sheets, footprints: new Map(input.footprints) }, () => undefined);
  return { project: read.project, warnings: [...warnings, ...read.warnings] };
}

const text = (node: Sx[] | undefined, key: string): string => (node ? String(child(node, key)?.[1] ?? '') : '');
/** One sheet unit is 0.127 mm: KiCad's 2.54 mm grid is the sheet's grid of 20. */
const MM = 2.54 / SCH.grid;

export function readKicadNetlist(file: Sx[]): KicadNetlist {
  const root = file.find((item): item is Sx[] => isList(item) && item[0] === 'export');
  if (!root) throw new Error('This is not a KiCad netlist.');
  const sheets = children(child(root, 'design') ?? [], 'sheet').map((sheet) => {
    const path = text(sheet, 'name') || '/', block = child(sheet, 'title_block');
    return { path, name: path.split('/').filter(Boolean).pop() ?? '', file: text(block, 'source'), title: text(block, 'title') };
  });
  const components = children(child(root, 'components') ?? [], 'comp').map((comp) => {
    const source = child(comp, 'libsource');
    const props = new Map(children(comp, 'property').map((prop) => [text(prop, 'name'), text(prop, 'value')]));
    return {
      ref: text(comp, 'ref'), value: text(comp, 'value'), footprint: text(comp, 'footprint'),
      libId: `${text(source, 'lib')}:${text(source, 'part')}`, sheet: text(child(comp, 'sheetpath'), 'names') || '/',
      file: props.get('Sheetfile') ?? '', uuids: (child(comp, 'tstamps') ?? []).slice(1).map(String),
    };
  });
  const nets = children(child(root, 'nets') ?? [], 'net').map((net) => ({
    name: text(net, 'name'),
    nodes: children(net, 'node').map((node) => ({ ref: text(node, 'ref'), pin: text(node, 'pin'), noConnect: text(node, 'pintype').includes('no_connect') })),
  }));
  return { sheets, components, nets };
}

export function readKicadSheet(file: Sx[]): KicadSheetFile {
  const root = file.find((item): item is Sx[] => isList(item) && item[0] === 'kicad_sch');
  if (!root) throw new Error('This is not a KiCad schematic.');
  const placed: KicadSheetFile['placed'] = new Map();
  for (const symbol of children(root, 'symbol')) {
    const at = numbersOf(symbol, 'at') ?? [0, 0, 0];
    placed.set(text(symbol, 'uuid'), { libId: text(symbol, 'lib_id'), libName: text(symbol, 'lib_name'), at: [at[0], at[1]], angle: at[2] ?? 0, unit: Number(text(symbol, 'unit')) || 1 });
  }
  return { libSymbols: children(child(root, 'lib_symbols') ?? [], 'symbol'), placed };
}

/** A net's name as a label says it: a local label's path left off, KiCad's names for unnamed nets left out. */
const shortName = (name: string): string => /^(Net|unconnected)-\(/.test(name) ? '' : (name.split('/').filter(Boolean).pop() ?? name);
const cleanName = (name: string): string => name.replace(/[\s{}]+/g, '_').slice(0, 64);
const slug = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The project the schematic is, and what could not be taken over, each said once. */
export function kicadProject(input: KicadImportInput, library: ModuleLookup): { project: Project; warnings: string[] } {
  const warnings = new Set<string>();
  let p = createProject(input.name);
  const boardId = projectBoards(p)[0].id;
  // Pages: the root page is the board's first; every other page of the hierarchy follows, in KiCad's order.
  const pages = new Map<string, string>();
  const named = new Set<string>();
  const pageName = (wanted: string) => { let name = wanted.slice(0, 80) || 'Page', k = 2; while (named.has(name)) name = `${wanted.slice(0, 76)} ${k++}`; named.add(name); return name; };
  for (const [i, sheet] of input.netlist.sheets.entries()) {
    const name = pageName(i === 0 ? sheet.title || input.name : sheet.name);
    if (i === 0) { p = applyCommand(p, { type: 'schematic.sheet.update', boardId, id: 'SCH1', patch: { name, description: `Opened from KiCad: ${sheet.file}` } }, library).project; pages.set(sheet.path, 'SCH1'); continue; }
    const made = applyCommand(p, { type: 'schematic.sheet.create', boardId, name, description: `From KiCad: ${sheet.file}${sheet.path !== `/${sheet.name}/` ? ` (${sheet.path})` : ''}` }, library);
    p = made.project;
    pages.set(sheet.path, String((made.result as { sheetId: string }).sheetId));
  }

  // One module for each symbol, footprint and value; its pins' ids by the numbers KiCad gives them.
  const modules = new Map<string, ModuleDef>(), pinIds = new Map<string, Map<string, string>>(), byRef = new Map<string, { def: ModuleDef; at: [number, number]; angle: number; sheetId: string; value: string }>();
  const ids = new Set<string>();
  for (const comp of input.netlist.components) {
    const sheet = input.sheets.get(comp.file);
    const placed = comp.uuids.map((uuid) => sheet?.placed.get(uuid)).filter((item) => !!item).sort((a, b) => a!.unit - b!.unit)[0];
    const [lib, ...rest] = (placed?.libId || comp.libId).split(':'), name = rest.join(':') || lib;
    const keys = placed ? [placed.libName && `${lib}:${placed.libName}`, placed.libName, placed.libId].filter(Boolean) as string[] : [comp.libId];
    const symbols = sheet?.libSymbols ?? [...input.sheets.values()].flatMap((other) => other.libSymbols);
    const key = keys.find((wanted) => symbols.some((symbol) => symbol[1] === wanted));
    if (!key) { warnings.add(`${comp.ref}: its symbol ${comp.libId} is not in the schematic's own copy of its symbols: left out.`); continue; }
    const symbol = { ...kicadSymbol([['kicad_symbol_lib', ...symbols]], lib, key), library: lib, name, value: comp.value || name };
    if (!symbol.pins.length) { warnings.add(`${comp.ref} (${name}) has no pins — a mounting hole or a logo —: left out.`); continue; }
    const read = comp.footprint ? input.footprints.get(comp.footprint) : undefined;
    if (typeof read === 'string') warnings.add(read);
    const footprint = typeof read === 'object' ? read : undefined;
    const moduleKey = `${comp.file}|${key}|${comp.footprint}|${comp.value}`;
    let def = modules.get(moduleKey);
    if (!def) {
      // A resistor of 10k and one of 4k7 are two modules: the value is drawn on the symbol.
      const valued = comp.value && comp.value !== name;
      try {
        const made = kicadModule(symbol, footprint, { standardByName: true });
        let id = (valued ? `${made.id}.${slug(comp.value)}` : made.id).slice(0, 80).replace(/[._-]+$/, '');
        for (let k = 2; ids.has(id); k++) id = `${id.slice(0, 76)}-${k}`;
        def = normalizeModule({ ...made, id, name: valued ? `${comp.value} · ${made.name}` : made.name }, 'project');
        ids.add(id);
      } catch (error) {
        // One symbol the studio cannot take does not stop the rest.
        warnings.add(`${comp.ref} (${name}): ${(error as Error).message.replace(/\.$/, '')}: left out.`);
        continue;
      }
      modules.set(moduleKey, def);
      pinIds.set(def.id, new Map(kicadPins(symbol).map((item) => [item.pin.number, item.id])));
    }
    if (!footprint && comp.footprint && read === undefined) warnings.add(`${comp.footprint} was not found: parts with it have no pads yet.`);
    byRef.set(comp.ref, { def, at: placed?.at ?? [0, 0], angle: placed?.angle ?? 0, sheetId: pages.get(comp.sheet) ?? 'SCH1', value: comp.value });
  }
  p.customModules = [...modules.values()];
  const lookup = makeLookup(p, library);

  // Parts under KiCad's own references, placed where KiCad has them, each moved off any pin it would touch. In 3D they stand in rows
  // on the ground, clear of each other, until the robot is designed around them.
  const partIds = new Map<string, string>(), taken = new Set<string>();
  const GAP = 10, ROW = 600;
  let shelf = { x: 0, y: 0, depth: 0 };
  const ground = (def: ModuleDef): [number, number, number] => {
    const box = geometryBounds(def.geometry), width = box.max[0] - box.min[0], depth = box.max[1] - box.min[1];
    if (shelf.x > 0 && shelf.x + width > ROW) shelf = { x: 0, y: shelf.y - shelf.depth - GAP, depth: 0 };
    const at: [number, number, number] = [shelf.x - box.min[0], shelf.y - box.max[1], -box.min[2]];
    shelf = { ...shelf, x: shelf.x + width + GAP, depth: Math.max(shelf.depth, depth) };
    return at.map((v) => Math.round(v * 100) / 100) as [number, number, number];
  };
  for (const [ref, item] of byRef) {
    let id = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(ref) && !taken.has(ref) ? ref : '';
    for (let k = 1; !id; k++) if (!taken.has(`${item.def.refPrefix ?? 'U'}${k}`)) id = `${item.def.refPrefix ?? 'U'}${k}`;
    taken.add(id);
    partIds.set(ref, id);
    // KiCad turns a symbol counter-clockwise; a quarter turn here is clockwise.
    const turn = (canTurn(item.def) ? (((360 - Math.round(item.angle / 90) * 90) % 360) + 360) % 360 : 0) as SymbolTurn;
    const part: PartInstance = { id, moduleId: item.def.id, name: (item.value || item.def.name).slice(0, 120), boardId, schematicSheetId: item.sheetId, position: ground(item.def), rotation: [0, 0, 0], ...(turn ? { schematic: { x: 0, y: 0, rotation: turn } } : {}) };
    const origin = symbolOriginAt(item.def, { x: item.at[0] / MM, y: item.at[1] / MM });
    const placed = symbolPlaceNear(projectForSchematicSheet(p, boardId, item.sheetId), lookup, part, item.def, origin);
    part.schematic = { ...placed, ...(turn ? { rotation: turn } : {}) };
    p.parts.push(part);
  }

  // Nets: a label's name where KiCad has one (with its page's path where two pages use the same), else a name of the studio's.
  const shortCount = new Map<string, number>();
  for (const net of input.netlist.nets) { const name = shortName(net.name); if (name) shortCount.set(name, (shortCount.get(name) ?? 0) + 1); }
  const names = new Set<string>();
  let auto = 0;
  const nets: Net[] = [];
  for (const net of input.netlist.nets) {
    const seenPins = new Set<string>();
    const nodes = net.nodes.flatMap((node) => {
      const partId = partIds.get(node.ref), def = byRef.get(node.ref)?.def, pinId = def && pinIds.get(def.id)?.get(node.pin);
      // A pin is listed once, however many times KiCad stacks it.
      if (!partId || !pinId || seenPins.has(`${partId}.${pinId}`)) return [];
      seenPins.add(`${partId}.${pinId}`);
      return [{ partId, pinId, noConnect: node.noConnect }];
    });
    if (nodes.length === 1 && nodes[0].noConnect) {
      const part = p.parts.find((item) => item.id === nodes[0].partId)!;
      part.schematic = { ...part.schematic!, noConnect: [...(part.schematic?.noConnect ?? []), nodes[0].pinId] };
    }
    if (nodes.length < 2) continue;
    const short = shortName(net.name);
    let name = cleanName(short && shortCount.get(short) === 1 ? short : short ? net.name.split('/').filter(Boolean).join('_') : '');
    if (!name || names.has(name)) { do name = `N$${++auto}`; while (names.has(name)); }
    names.add(name);
    nets.push({ id: `N${nets.length + 1}`, name, nodes: nodes.map(({ partId, pinId }) => ({ partId, pinId })) });
  }
  p.nets = nets;
  return { project: normalizeProject(JSON.parse(JSON.stringify(p))), warnings: [...warnings] };
}
