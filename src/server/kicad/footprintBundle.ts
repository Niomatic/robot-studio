import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { resolvedFootprint, type ResolvedPcbFootprint } from '@core/pcbFootprint';
import type { ModuleLookup, Project } from '@core/types';
import { loadEda, type EdaModules } from '../eda/sidecar';
import { footprintName, footprintText } from './footprintText';
import { withNativeArtwork } from './boardGraphics';
import { symbolProvenance } from './symbolProvenance';

interface NativeFootprint { properties: { key: string; value: string }[]; position?: { x: number; y: number } }
interface NativeBoard {
  footprints: NativeFootprint[]; nets: { id: number; name: string }[];
  graphicLines: { layer?: { getString(): string }; start?: { x: number; y: number }; end?: { x: number; y: number } }[];
  getString(): string;
}
type FootprintEda = EdaModules & { KicadPcb: { parse(text: string): NativeBoard[] }; parseKicadMod(text: string): NativeFootprint; PcbNet: new (id: number, name: string) => { id: number; name: string } };
export interface ResolvedModel { assetId: string; fileName: string; bytes: Buffer; sha256: string; license: string; licenseText?: string; source: unknown; bounds?: unknown; accuracy?: string; notes?: readonly string[] }
export type ModelResolver = (assetId: string) => ResolvedModel;
export interface NativeFootprintBundle { text: string; files: Record<string, string | Buffer>; warnings: string[]; verified: boolean; models: number; footprintNames: Record<string, string> }

/** No global library table or machine-specific path is required by this self-contained board. */
export async function nativeFootprintBundle(text: string, project: Project, lookup: ModuleLookup, resolveModel?: ModelResolver): Promise<NativeFootprintBundle> {
  const eda = await loadEda() as FootprintEda;
  const native = eda.KicadPcb.parse(text)[0];
  if (!native || !eda.parseKicadMod) throw new Error('The EDA core must expose its native footprint parser.');
  const edges = native.graphicLines.filter((line) => line.layer?.getString().includes('Edge.Cuts')).flatMap((line) => [line.start, line.end]).filter((point) => !!point);
  if (edges.length < 4) throw new Error('The native board outline is missing.');
  const offset = { x: Math.min(...edges.map((p) => p!.x)), y: Math.min(...edges.map((p) => p!.y)) };
  const netNumbers = new Map(native.nets.map((net) => [net.name, net.id]));
  const nativeNets = native.nets;
  let nextNet = Math.max(0, ...nativeNets.map((net) => net.id)) + 1;
  const files: NativeFootprintBundle['files'] = {
    'fp-lib-table': '(fp_lib_table\n  (version 7)\n  (lib (name "RobotStudio")(type "KiCad")(uri "${KIPRJMOD}/RobotStudio.pretty")(options "")(descr "Robot Studio snapshot footprints"))\n)\n',
  };
  const warnings: string[] = [], manifest: unknown[] = [], assembly: string[] = [], footprints: NativeFootprint[] = [], footprintNames: Record<string, string> = {}, notices = new Map<string, string>();
  let verified = true;
  const add = (f: ResolvedPcbFootprint, reference: string, value: string, x: number, y: number, rotation: number, bottom: boolean, nets: Map<string, { id: number; name: string }>, properties: Record<string, string> = {}) => {
    if (Object.hasOwn(footprintNames, reference)) throw new Error(`Native footprint reference ${reference} is duplicated.`);
    const models = f.models.map((model) => {
      if (!resolveModel) throw new Error(`PCB model ${model.assetId} has no installed allowlisted resolver.`);
      const asset = resolveModel(model.assetId);
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*\.step$/i.test(asset.fileName) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(asset.fileName)) throw new Error('The PCB model resolver returned an unsafe filename.');
      const path = `3dmodels/${asset.fileName}`;
      if (createHash('sha256').update(asset.bytes).digest('hex') !== asset.sha256) throw new Error(`PCB model ${model.assetId} failed its content hash.`);
      if (files[path] && !Buffer.from(files[path]).equals(asset.bytes)) throw new Error('PCB models produced a filename collision.');
      files[path] = asset.bytes;
      notices.set(asset.assetId, `${asset.assetId}\n${JSON.stringify(asset.source)}\n${asset.license}\n${asset.licenseText ?? ''}`);
      manifest.push({ assetId: asset.assetId, file: path, sha256: asset.sha256, license: asset.license, source: asset.source, bounds: asset.bounds, accuracy: asset.accuracy, notes: asset.notes });
      warnings.push(...(asset.notes ?? []).map((note) => `${reference}/${model.assetId}: ${note}`));
      return '${KIPRJMOD}/' + path;
    });
    const own = project.pcb.padOverrides?.[reference] ?? {};
    const name = footprintName(f, models, properties, own), path = `RobotStudio.pretty/${name}.kicad_mod`;
    const library = footprintText(f, name, models, undefined, properties, own);
    files[path] = library;
    footprintNames[reference] = name;
    const physicalNets = new Map<string, { id: number; name: string }>();
    for (const pad of f.pads) {
      let net = nets.get(pad.pinId);
      if (!net) {
        // KiCad assigns deliberate unconnected contacts their own named nets too.
        const netName = `unconnected-(${reference}-Pad${pad.number})`;
        if (netNumbers.has(netName)) throw new Error(`Named net ${netName} collides with an unused carrier contact. Rename that project net.`);
        const id = nextNet++;
        net = { id, name: netName };
        nativeNets.push(new eda.PcbNet(id, netName));
      }
      physicalNets.set(pad.number, net);
    }
    footprints.push(eda.parseKicadMod(footprintText(f, name, models, { reference, value, x, y, rotation, bottom, nets: physicalNets }, properties, own)));
    manifest.push({ reference, footprint: `RobotStudio:${name}`, file: path, sha256: createHash('sha256').update(library).digest('hex'), provenance: f.provenance, verified: f.verified, pads: f.pads, holes: f.holes, models: f.models, offboardPins: f.offboardPins, assembly: f.assembly });
    if (f.pads.length) assembly.push([
      `${reference} — ${value}`,
      `Source manufacturer/MPN: ${f.provenance?.manufacturer ?? 'Unverified'} / ${f.provenance?.mpn ?? 'Unverified'}`,
      `Source: ${f.provenance?.url ?? 'None'}; ${f.provenance?.revision ?? ''}`,
      `Carrier footprint: RobotStudio:${name}`,
      ...f.assembly.map((note, i) => `${i + 1}. ${note}`),
      `Off-board terminals (no carrier pad): ${f.offboardPins.join(', ') || 'None'}`,
    ].join('\n'));
    warnings.push(...f.warnings.map((warning) => `${reference}: ${warning}`));
    verified &&= f.verified;
  };
  for (const [id, placement] of Object.entries(project.pcb.placements)) {
    const part = project.parts.find((part) => part.id === id), def = part && lookup(part.moduleId);
    if (!part || !def) throw new Error(`Cannot export footprint ${id}: its module is missing.`);
    const original = native.footprints.find((fp) => fp.properties.some((property) => property.key === 'Reference' && property.value === id));
    if (!original?.position || Math.abs(original.position.x - placement.x - offset.x) > .001 || Math.abs(original.position.y - placement.y - offset.y) > .001) throw new Error(`Native footprint ${id} changed its placement origin.`);
    const nets = new Map<string, { id: number; name: string }>();
    for (const net of project.nets) for (const node of net.nodes.filter((node) => node.partId === id)) {
      const number = netNumbers.get(net.name);
      if (number !== undefined) nets.set(node.pinId, { id: number, name: net.name });
    }
    const provenance = symbolProvenance(def);
    add(resolvedFootprint(def), id, def.schematicSymbol?.value ?? def.name, original.position.x, original.position.y, placement.rotation, placement.side === 'bottom', nets, provenance ? { 'Symbol provenance': provenance } : {});
  }
  for (const hole of pcbConfiguration(project.pcb).holes) {
    const radius = hole.diameter / 2 + .25;
    const f: ResolvedPcbFootprint = { name: 'MountingHole', width: radius * 2, height: radius * 2, pads: [], holes: [{ ...hole, at: [0, 0] }], courtyard: [[-radius, -radius], [radius, -radius], [radius, radius], [-radius, radius]], models: [], offboardPins: [], assembly: [], verified: true, warnings: [] };
    add(f, `MH_${hole.id}`, `NPTH ${hole.diameter}mm`, offset.x + hole.at[0], offset.y + hole.at[1], 0, false, new Map());
  }
  native.footprints = footprints;
  native.nets = nativeNets;
  files['assets.json'] = JSON.stringify({ format: 1, frames: { canonical: 'millimetres; module +Yup/Zup; XYZ Euler; model offset from finished outer copper surface', nativeAdapter: 'KiCad10.0.8 Rz(-z)Ry(-y)Rx(-x) tokens; offsetZ compensates native0.05mm model lift; native board Zorigin is bottom dielectric', source: 'https://github.com/KiCad/kicad-source-mirror/blob/10.0.8/pcbnew/exporters/step/step_pcb_model.cpp#L3405-L3464' }, assets: manifest }, null, 2) + '\n';
  files['asset-notices.txt'] = [...notices.values()].join('\n\n---\n\n') + '\n';
  files['assembly.txt'] = 'Robot Studio carrier assembly instructions\n\nThe native bom.csv lists schematic contacts/modules, not a complete purchased or automated-assembly BOM. Buy the exact mating parts and supports in the source instructions below. Unspecified substitutes are not verified.\n\n' + assembly.join('\n\n---\n\n') + '\n\nSYSTEM OPERATING/ASSEMBLY ASSUMPTIONS\n' + (project.pcb.engineering?.notes.join('\n\n') ?? 'No engineering assumptions are configured. Electrical review is incomplete.') + '\n';
  return { text: withNativeArtwork(native.getString(), project.pcb, offset), files, warnings, verified, models: Object.keys(files).filter((name) => name.startsWith('3dmodels/')).length, footprintNames };
}

/** Filenames originate from the bounded provider, but publication still validates every path. */
export function writeFootprintBundle(folder: string, files: NativeFootprintBundle['files']): void {
  mkdirSync(join(folder, 'RobotStudio.pretty'), { recursive: true });
  const seen = new Set<string>();
  for (const [file, content] of Object.entries(files)) {
    if (!/^(?:fp-lib-table|assets\.json|asset-notices\.txt|assembly\.txt|RobotStudio\.pretty\/[A-Za-z][A-Za-z0-9_-]*\.kicad_mod|3dmodels\/[A-Za-z0-9][A-Za-z0-9_.-]*\.step)$/.test(file) || seen.has(file.toLowerCase())) throw new Error('Unsafe or duplicated PCB asset filename.');
    seen.add(file.toLowerCase());
    const path = join(folder, ...file.split('/'));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, { flag: 'wx' });
  }
}
