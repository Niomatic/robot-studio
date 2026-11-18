import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { boardCircuit, routeRequest, type DrcFinding, type RouteSummary } from '@core/boardCircuit';
import { boardBomCsv, boardPositionsCsv } from '@core/boardFiles';
import { ratsnest } from '@core/pcb';
import { boardById, projectForBoard } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { ModuleLookup, Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import type { ProjectStore } from '../store';
import { zipFiles } from './zip';
import { configureNativeBoard, nativeDrcRules, nativeProject } from '../kicad/board';
import { catalogIdentity, designSnapshot } from '../kicad/snapshot';
import { nativeFootprintBundle, writeFootprintBundle } from '../kicad/footprintBundle';
import { resolvePcbModel } from '../pcbModels';
import { carrierSchematic } from '../kicad/carrierSchematic';
import { carrierFiles, writeCarrierFiles } from '../kicad/carrierFiles';
import { generateSchematic } from '../kicad/schematic';
import { RoutePathService } from './routePath';
import type { Jobs } from '../jobs/Jobs';
import { checkBoardCopper } from './checkBoardCopper';
import { nativeRegionGerbers } from './nativeRegionOutputs';
import { needsNativeArtwork } from '../kicad/boardGraphics';
import { fillNativeZones, keepoutsRestrictCopper, needsNativeFill } from '../zones/provider';
import { attachPcbZoneFill, pcbRegionsRebuildAutomatically, type PcbZoneFill } from '@core/pcbZones';
import { applyCommand } from '@core/commands';
import { nativeRouteDrc } from '../pns/nativeDrc';
import { hasNativeRules } from '@core/pcbScopedRules';

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/**
 * The carrier board's heavy work, done by the EDA core: routing it, checking the copper
 * against the fabrication rules, and writing the files a board house builds from.
 */
export class BoardService {
  private checked: { key: string; findings: DrcFinding[] } | null = null;
  private paths: RoutePathService;

  constructor(private store: ProjectStore, private eda: EdaApi, private exportsDir: string, jobs?: Jobs) { this.paths = new RoutePathService(store, eda, jobs); }

  /** `caller` keeps one caller's previews from superseding another's: the window's hover and an agent's check run side by side. */
  checkPath(input: unknown, caller?: string) { return this.paths.check(input, undefined, caller); }
  commitPath(input: unknown, origin: string) { return this.paths.check(input, origin); }
  updateCopper(input: unknown, origin?: string) { return this.paths.updateCopper(input, origin); }

  /** Refresh only a private export snapshot, so readiness and plots use the same copper. */
  private async gerbers(project: Project, lookup: ModuleLookup): Promise<Record<string, string>> {
    if (!needsNativeFill(project.pcb) && !needsNativeArtwork(project.pcb)) return this.eda.gerbers(boardCircuit(project, lookup));
    const native = await nativeRegionGerbers(project, lookup, this.eda, join(dirname(this.exportsDir), 'tools'));
    if (native.fill) attachPcbZoneFill(project, lookup, native.fill, native.fill.source);
    return native.files;
  }

  /** Routes every connection of the board anew and stores the copper as one change (one undo). */
  async autoroute(origin: string, boardId?: string): Promise<RouteSummary> {
    const source = this.store.project;
    const selected = boardById(source, boardId);
    const project = projectForBoard(source, selected.id);
    const lookup = this.store.lookup;
    const job = routeRequest(project, lookup);
    if (!job.nets.length) throw new Error('Nothing to route: no net has two or more pins on the board. Place the wired parts on the board first (autoplace_pcb).');
    const rev = this.store.rev;
    const catalogHash = catalogIdentity(this.store);
    const routed = await this.eda.route(job, { toolsDir: join(dirname(this.exportsDir), 'tools') });
    const assertSource = () => { if (this.store.rev !== rev || this.store.project.id !== source.id || catalogIdentity(this.store) !== catalogHash || JSON.stringify(routeRequest(projectForBoard(this.store.project, selected.id), this.store.lookup)) !== JSON.stringify(job)) throw new Error('The design changed while the board was being routed; nothing was stored. Route it again.'); };
    assertSource();
    // Stitching vias stay where they are: the router kept clear of them, and they keep their mark.
    const stitched = project.pcb.vias.filter((via) => via.stitch !== undefined).map(({ netId, at, drill, diameter, stitch }) => ({ net: project.nets.find((net) => net.id === netId)!.name, at, drill, diameter, stitch }));
    const command = { type: 'pcb.route.set' as const, projectId: source.id, boardId: selected.id, traces: routed.traces, vias: [...routed.vias, ...stitched], zoneFill: undefined as PcbZoneFill | undefined };
    // The route is filled around only when the board rebuilds its regions after every change (brief 158).
    const regions = needsNativeFill(project.pcb) && pcbRegionsRebuildAutomatically(project.pcb);
    if (regions || hasNativeRules(project.pcb) || keepoutsRestrictCopper(project.pcb)) {
      const proposed = projectForBoard(applyCommand(source, command, lookup).project, selected.id);
      const filled = regions ? await fillNativeZones(proposed, lookup, this.eda, { toolsDir: join(dirname(this.exportsDir), 'tools') }) : undefined;
      if (filled) attachPcbZoneFill(proposed, lookup, filled.fill, filled.fill.source, selected.id);
      const problems = await nativeRouteDrc(project, proposed, lookup, this.eda, { toolsDir: join(dirname(this.exportsDir), 'tools'), filledAfter: filled, refill: regions });
      const unrouted = ratsnest(proposed, lookup).map((line) => ({ net: line.net, from: line.fromPad, to: line.toPad }));
      assertSource();
      if (problems.length || unrouted.length) return { source: { projectId: source.id, revision: rev, boardId: selected.id }, stale: false, nets: job.nets.length, traces: routed.traces.length, vias: routed.vias.length, ms: routed.ms, unrouted, problems: [{ kind: 'route_rejected', message: 'The native route failed its region/connectivity checks; existing copper was preserved.' }, ...problems], ok: false };
      if (filled) command.zoneFill = filled.fill;
    }
    assertSource();
    this.store.dispatch(command, origin);
    const routedProject = this.store.project;
    const routedLookup = this.store.lookup;
    const revision = this.store.rev;
    const routingKey = JSON.stringify(routeRequest(projectForBoard(routedProject, selected.id), routedLookup));
    const unrouted = ratsnest(projectForBoard(routedProject, selected.id), routedLookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad }));
    const problems = await this.check(routedProject, routedLookup, selected.id);
    const stale = this.store.project.id !== source.id || this.store.rev !== revision || catalogIdentity(this.store) !== catalogHash || JSON.stringify(routeRequest(projectForBoard(this.store.project, selected.id), this.store.lookup)) !== routingKey;
    return { source: { projectId: source.id, revision, boardId: selected.id }, stale, nets: job.nets.length, traces: routed.traces.length, vias: routed.vias.length, ms: routed.ms, unrouted, problems, ok: !stale && !unrouted.length && !problems.length };
  }

  /** The design-rule check of the copper as it is now. The answer for an unchanged board is remembered. */
  async check(source: Project = this.store.project, lookup: ModuleLookup = this.store.lookup, boardId?: string): Promise<DrcFinding[]> {
    const project = projectForBoard(source, boardId);
    if (!Object.keys(project.pcb.placements).length && !project.pcb.holes?.length && !project.pcb.zones?.length && !project.pcb.keepouts?.length) return [];
    const circuit = boardCircuit(project, lookup);
    // The live check fills the regions only when the board rebuilds them after every change (brief 158).
    const refill = pcbRegionsRebuildAutomatically(project.pcb);
    const key = JSON.stringify([circuit, project.pcb.routing, project.pcb.netClasses, project.pcb.zones, project.pcb.keepouts, project.pcb.teardrops ?? null, project.pcb.graphics ?? [], project.pcb.mask ?? null, refill]);
    if (this.checked?.key !== key) this.checked = { key, findings: await checkBoardCopper(project, lookup, this.eda, join(dirname(this.exportsDir), 'tools'), refill) };
    return this.checked.findings;
  }

  /** Writes what a board house needs: Gerber layers and the drill file (also zipped), the parts list and the positions. */
  async exportFabrication(boardId?: string) {
    const selected = boardById(this.store.project, boardId);
    const snapshot = designSnapshot(this.store, selected.id);
    const { project, lookup, source } = snapshot;
    if (!Object.keys(project.pcb.placements).length) throw new Error('There is nothing on the board yet. Place the parts first.');
    const gerbers = await this.gerbers(project, lookup);
    const name = slug(`${project.name}-${selected.id}-${selected.name}`);
    mkdirSync(this.exportsDir, { recursive: true });
    const folder = mkdtempSync(join(this.exportsDir, `${name}-board-`));
    const tables = { 'bom.csv': boardBomCsv(project, lookup), 'positions.csv': boardPositionsCsv(project), 'stackup.json': JSON.stringify(pcbConfiguration(project.pcb), null, 2) };
    for (const [file, text] of Object.entries({ ...gerbers, ...tables })) writeFileSync(join(folder, file), text, 'utf8');
    const zip = join(folder, `${name}-gerbers.zip`);
    writeFileSync(zip, zipFiles({ ...gerbers, ...tables }));
    const open = ratsnest(project, lookup).length;
    const problems = await this.check(project, lookup, selected.id);
    const warnings = [
      ...(open ? [`${open} connection(s) are not routed: the board would not work as it is.`] : []),
      ...(problems.length ? [`The design-rule check reports ${problems.length} problem(s); see run_checks.`] : []),
      'Generic carrier footprints and equal-gap FR4 stack require fabrication review; electrical ratings and impedance are not certified.',
    ];
    const stale = source.projectId !== this.store.project.id || source.revision !== this.store.rev || source.catalogHash !== catalogIdentity(this.store);
    return { folder, zip, files: [...Object.keys(gerbers), ...Object.keys(tables)], warnings, source, stale };
  }

  /** What a board house needs, in memory, for the Build place: Gerber layers and the drill file, the parts list, the positions and the stack-up — and what is wrong with them. */
  async fabricationFiles(boardId?: string): Promise<{ gerbers: Record<string, string>; tables: Record<string, string>; warnings: string[] }> {
    const selected = boardById(this.store.project, boardId);
    const { project, lookup } = designSnapshot(this.store, selected.id);
    if (!Object.keys(project.pcb.placements).length) throw new Error('There is nothing on the board yet. Place the parts first.');
    const gerbers = await this.gerbers(project, lookup);
    const tables = { 'bom.csv': boardBomCsv(project, lookup), 'positions.csv': boardPositionsCsv(project), 'stackup.json': JSON.stringify(pcbConfiguration(project.pcb), null, 2) };
    const open = ratsnest(project, lookup).length;
    const problems = await this.check(project, lookup, selected.id);
    const warnings = [
      ...(open ? [`${open} connection(s) are not routed: the board would not work as it is.`] : []),
      ...(problems.length ? [`The design-rule check reports ${problems.length} problem(s); see run_checks.`] : []),
      'Generic carrier footprints and equal-gap FR4 stack require fabrication review; electrical ratings and impedance are not certified.',
    ];
    return { gerbers, tables, warnings };
  }

  /** One board as the text of a KiCad board file, for the Build place (exportKicad writes the whole KiCad project). */
  async kicadText(boardId?: string): Promise<string> {
    const { project, lookup } = designSnapshot(this.store, boardById(this.store.project, boardId).id);
    if (needsNativeFill(project.pcb)) return (await fillNativeZones(project, lookup, this.eda, { toolsDir: join(dirname(this.exportsDir), 'tools') })).boardText;
    // A board with silkscreen or mask openings is the native board, which carries them; one without stays the converter's.
    return needsNativeArtwork(project.pcb) ? (await nativeFootprintBundle(await configureNativeBoard(await this.eda.kicadPcb(boardCircuit(project, lookup)), project.pcb), project, lookup, resolvePcbModel)).text : this.eda.kicadPcb(boardCircuit(project, lookup));
  }

  /** Writes the board as a KiCad file, for work beyond what Robot Studio does. */
  async exportKicad(boardId?: string) {
    const selected = boardById(this.store.project, boardId);
    const { project, lookup, source } = designSnapshot(this.store, selected.id);
    mkdirSync(this.exportsDir, { recursive: true });
    const folder = mkdtempSync(join(this.exportsDir, `${slug(`${project.name}-${selected.id}`)}-board-`));
    const path = join(folder, 'robot.kicad_pcb');
    const circuit = boardCircuit(project, lookup);
    const bundle = await nativeFootprintBundle(await configureNativeBoard(await this.eda.kicadPcb(circuit), project.pcb), project, lookup, resolvePcbModel);
    if (needsNativeFill(project.pcb)) bundle.text = (await fillNativeZones(project, lookup, this.eda, { toolsDir: join(dirname(this.exportsDir), 'tools') })).boardText;
    writeFileSync(path, bundle.text, 'utf8');
    writeFootprintBundle(folder, bundle.files);
    const projectPath = join(folder, 'robot.kicad_pro');
    const projectText = await nativeProject(circuit, project.pcb, project.nets);
    writeFileSync(projectPath, projectText, 'utf8');
    const drcRules = nativeDrcRules(project.pcb, project.nets, circuit);
    writeFileSync(join(folder, 'robot.kicad_dru'), drcRules);
    const files: Record<string, string | Buffer> = { 'robot.kicad_pcb': bundle.text, 'robot.kicad_pro': projectText, 'robot.kicad_dru': drcRules, ...bundle.files };
    let schematic: string | undefined;
    if (Object.keys(project.pcb.placements).length) {
      const carrier = carrierSchematic(project, lookup);
      const generated = await generateSchematic(carrier.project, carrier.lookup, { physicalPinIds: true, markUnused: true, footprintNames: bundle.footprintNames, drawing: false });
      schematic = writeCarrierFiles(folder, generated);
      Object.assign(files, carrierFiles(generated));
    }
    const metadata = {
      'source.json': JSON.stringify({ ...source, footprintsVerified: bundle.verified, warnings: bundle.warnings }, null, 2),
      'README.txt': 'Robot Studio self-contained KiCad project\n\nOpen robot.kicad_pro or robot.kicad_pcb. Keep the local .pretty/.kicad_sym libraries, library tables and3dmodels directory beside the project.\n\nThis is an editable source handoff, not a fabrication approval. Run native DRC/ERC and review source ratings before ordering. Asset provenance, hashes and accuracy: assets.json. Licence notices: asset-notices.txt.\n',
    };
    for (const [name, text] of Object.entries(metadata)) writeFileSync(join(folder, name), text, { encoding: 'utf8', flag: 'wx' });
    const zip = join(folder, 'native-kicad.zip');
    writeFileSync(zip, zipFiles({ ...files, ...metadata }), { flag: 'wx' });
    return { path, projectPath, schematic, zip, source, warnings: bundle.warnings, stale: source.projectId !== this.store.project.id || source.revision !== this.store.rev || source.catalogHash !== catalogIdentity(this.store) };
  }
}
