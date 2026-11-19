import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { boardCircuit } from '@core/boardCircuit';
import { ratsnest } from '@core/pcb';
import { boardById } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { isDrawingLayer } from '@core/pcbGraphics';
import { pcbEngineeringReport } from '@core/pcbEngineering';
import { schematicExportFormats, schematicExportName, type SchematicExportFormat } from '@core/schematicExport';
import type { Pcb, PinRef, Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import type { ProjectStore } from '../store';
import { locateKicad, type KicadStatus } from './locator';
import { processFailure, runKicad } from './process';
import { parseReport } from './report';
import { generateSchematic, validateSchematicFilename, type GeneratedSchematic } from './schematic';
import { catalogIdentity, designSnapshot, exportFolder, type DesignSnapshot } from './snapshot';
import { configureNativeBoard, nativeDrcRules, nativePlotLayers, nativeProject } from './board';
import { zipFiles } from '../board/zip';
import { resolvePcbModel } from '../pcbModels';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { carrierSchematic } from './carrierSchematic';
import { carrierFiles, writeCarrierFiles } from './carrierFiles';
import { fabricationReadiness } from './fabricationReadiness';
import { schematicProject } from './schematicProject';
import { destinationFolder, newExportFolder, writeSchematicExport } from './schematicExport';
import { modelPlacementCapability } from './modelTransform';
import { locateAutorouter, type AutorouterStatus } from '../eda/freerouting/locator';
import { fillNativeZones, needsNativeFill } from '../zones/provider';
import { attachPcbZoneFill } from '@core/pcbZones';

/** The files of a board a release job writes (brief 211): each one file in the job's folder. */
export type BoardRelease = 'gerber' | 'odb' | 'ipc2581' | 'kicad' | 'netlist';

/** Where a release job put each file; `gerberDir` holds the Gerber and drill files one by one. */
export interface ReleaseResult {
  files: Partial<Record<BoardRelease, string>>;
  warnings: string[];
  gerberDir?: string;
}

export interface KicadJob {
  id: string;
  kind: 'erc' | 'drc' | 'fabrication' | 'model' | 'schematic' | 'release';
  format?: 'step' | 'glb';
  /** What a schematic export writes (brief 120). */
  formats?: SchematicExportFormat[];
  /** What a release of a board writes (brief 211). */
  release?: BoardRelease[];
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  source: DesignSnapshot['source'];
  folder: string;
  startedAt: string;
  finishedAt?: string;
  result?: unknown;
  error?: string;
}

/** Publish the complete hierarchy in one same-filesystem directory rename, as `folder/name`. */
export function writeSchematicFiles(folder: string, generated: Pick<GeneratedSchematic, 'text' | 'files' | 'libraryFiles' | 'erc'>, name = 'schematic'): string {
  const files = generated.files ?? { 'robot.kicad_sch': generated.text };
  const entries = Object.entries({ ...files, ...generated.libraryFiles, 'robot.kicad_pro': schematicProject(generated.erc) });
  if (!entries.length || files['robot.kicad_sch'] !== generated.text) throw new Error('The schematic hierarchy is missing its root.');
  const names = new Set<string>();
  for (const [name, content] of entries) {
    const library = name === 'RobotStudio.kicad_sym' || name === 'sym-lib-table' || name === 'robot.kicad_pro' || name === 'symbol-notices.txt';
    if (!library) validateSchematicFilename(name);
    const header = name === 'RobotStudio.kicad_sym' ? '(kicad_symbol_lib' : name === 'sym-lib-table' ? '(sym_lib_table' : name === 'robot.kicad_pro' ? '{' : name === 'symbol-notices.txt' ? 'Robot Studio schematic symbol notices' : '(kicad_sch';
    if (names.has(name.toLowerCase()) || typeof content !== 'string' || !content.startsWith(header)) throw new Error('The schematic hierarchy contains duplicate or invalid files.');
    names.add(name.toLowerCase());
  }
  const stage = mkdtempSync(join(folder, '.schematic-'));
  try {
    for (const [name, content] of entries) writeFileSync(join(stage, name), content, { encoding: 'utf8', flag: 'wx' });
    const target = join(folder, name);
    renameSync(stage, target);
    return join(target, 'robot.kicad_sch');
  } finally {
    if (existsSync(stage)) {
      for (const [name] of entries) if (existsSync(join(stage, name))) unlinkSync(join(stage, name));
      rmdirSync(stage);
    }
  }
}

/** Orchestrates native KiCad on a source snapshot; never mutates the studio project. */
export class KicadService {
  private jobs = new Map<string, { info: KicadJob; controller: AbortController; done: Promise<void> }>();
  /** Where schematic exports go, as last chosen; the app's exports folder until then. Not kept across restarts. */
  private exportParent: string | null = null;

  constructor(private store: ProjectStore, private eda: EdaApi, private exportsDir: string) {}

  /** The app's exports folder. */
  get exportsFolder(): string {
    return this.exportsDir;
  }

  /** Where a schematic export goes when no folder is given. */
  exportPlace(): { folder: string; chosen: boolean } {
    return { folder: this.exportParent ?? this.exportsDir, chosen: this.exportParent !== null };
  }

  chooseExportFolder(folder: string): { folder: string; chosen: boolean } {
    this.exportParent = destinationFolder(folder);
    return this.exportPlace();
  }

  /** A folder a schematic export of this run wrote: the only ones the window may ask to open. */
  wrote(folder: string): boolean {
    return [...this.jobs.values()].some((job) => job.info.kind === 'schematic' && job.info.folder === folder);
  }

  /**
   * The schematic in the formats asked for (brief 120), written into a new folder inside `folder`
   * (an existing folder), else where the window last chose, else the app's exports folder.
   * Without a board, the whole robot. A job: poll it.
   */
  startSchematicExport(options: { boardId?: string; formats: unknown; folder?: string }): KicadJob & { stale: boolean } {
    const formats = schematicExportFormats(options.formats);
    const parent = options.folder === undefined ? this.exportPlace().folder : destinationFolder(options.folder);
    if (!existsSync(parent)) mkdirSync(parent, { recursive: true });
    const board = options.boardId === undefined ? undefined : boardById(this.store.project, options.boardId);
    return this.start('schematic', options.boardId, { formats, folder: () => newExportFolder(parent, schematicExportName(this.store.project.name, board?.name)) });
  }

  async status(): Promise<KicadStatus & { componentModels: ReturnType<typeof modelPlacementCapability>; autorouter: AutorouterStatus }> {
    const cli = await locateKicad(join(dirname(this.exportsDir), 'tools'));
    return { ...cli, componentModels: modelPlacementCapability(cli.version), autorouter: await locateAutorouter(join(dirname(this.exportsDir), 'tools')) };
  }

  async exportSchematic(boardId?: string): Promise<{ path: string; source: DesignSnapshot['source']; stale: boolean; warnings: string[] }> {
    const snapshot = designSnapshot(this.store, boardId);
    const generated = await generateSchematic(snapshot.project, snapshot.lookup);
    const folder = exportFolder(this.exportsDir, snapshot.project);
    const path = writeSchematicFiles(folder, generated);
    writeFileSync(join(folder, 'source-map.json'), JSON.stringify({ ...snapshot.source, uuidParts: generated.uuidParts, uuidPins: generated.uuidPins, pinPolicy: generated.pinPolicy }, null, 2), 'utf8');
    return { path, source: snapshot.source, stale: this.isStale(snapshot.source), warnings: generated.warnings };
  }

  startCheck(kind: 'erc' | 'drc', boardId?: string): KicadJob & { stale: boolean } {
    if (kind !== 'erc' && kind !== 'drc') throw new Error('KiCad check must be erc or drc.');
    return this.start(kind, boardId);
  }

  startFabrication(boardId?: string): KicadJob & { stale: boolean } {
    return this.start('fabrication', boardId);
  }

  /**
   * A board's files for a board house, an assembler or another EDA program (brief 211), each as one file: the Gerbers
   * and drill files zipped, ODB++, IPC-2581, the IPC-D-356 test netlist, the KiCad project zipped. No rule check is run:
   * that is the fabrication package's. Waits for the job and gives where each file is.
   */
  async release(boardId: string | undefined, formats: BoardRelease[]): Promise<ReleaseResult> {
    const job = this.start('release', boardId, { release: [...new Set(formats)] });
    await this.jobs.get(job.id)!.done;
    const info = this.jobs.get(job.id)!.info;
    if (info.status !== 'completed') throw new Error(info.error ?? `The KiCad job was ${info.status}.`);
    return info.result as ReleaseResult;
  }

  startModel(format: 'step' | 'glb', boardId?: string): KicadJob & { stale: boolean } {
    if (format !== 'step' && format !== 'glb') throw new Error('PCB model format must be step or glb.');
    return this.start('model', boardId, { format });
  }

  job(id: string): KicadJob & { stale: boolean } {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Unknown KiCad job ${id}.`);
    return { ...structuredClone(job.info), stale: this.isStale(job.info.source) };
  }

  cancel(id: string): KicadJob & { stale: boolean } {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Unknown KiCad job ${id}.`);
    if (job.info.status === 'running') job.controller.abort();
    return this.job(id);
  }

  close(): void {
    for (const job of this.jobs.values()) if (job.info.status === 'running') job.controller.abort();
  }

  /**
   * What KiCad writes of a board beside its Gerbers and drills (brief 158): ODB++ and IPC-2581 — the formats a board
   * house or an assembler takes in their place —, the IPC-D-356 netlist a bare board is tested by, assembly drawings of
   * each side, every copper layer as a PDF to review, and the board's statistics. Paths are the package's own.
   */
  private async manufacturingOutputs(folder: string, board: string, pcb: Pcb, invoke: (args: string[]) => Promise<unknown>): Promise<string[]> {
    const written: string[] = [], at = (path: string) => { const full = join(folder, path); mkdirSync(dirname(full), { recursive: true }); written.push(path); return full; };
    await invoke(['pcb', 'export', 'odb', '--units', 'mm', '--output', at('odb/robot-odb.zip'), board]);
    await invoke(['pcb', 'export', 'ipc2581', '--units', 'mm', '--version', 'C', '--output', at('ipc2581/robot.xml'), board]);
    await invoke(['pcb', 'export', 'ipcd356', '--output', at('netlist/robot.d356'), board]);
    const { stack } = pcbConfiguration(pcb).stackup, copper = nativePlotLayers(pcb).filter((layer) => layer.endsWith('.Cu'));
    const side = (front: boolean) => [front ? 'F.Fab' : 'B.Fab', front ? 'F.Courtyard' : 'B.Courtyard', ...(stack.silkscreen[front ? 'top' : 'bottom'] ? [front ? 'F.SilkS' : 'B.SilkS'] : [])].join(',');
    for (const front of [true, false]) await invoke(['pcb', 'export', 'pdf', '--mode-single', '--include-border-title', '--sketch-pads-on-fab-layers', '--layers', `${side(front)},Edge.Cuts`, ...(front ? [] : ['--mirror']), '--output', at(`assembly/assembly-${front ? 'top' : 'bottom'}.pdf`), board]);
    await invoke(['pcb', 'export', 'pdf', '--mode-multipage', '--include-border-title', '--layers', copper.join(','), '--common-layers', 'Edge.Cuts', '--output', at('review/copper-layers.pdf'), board]);
    // The fabrication drawing (brief 159): its dimensions and notes with the board's outline, when the board has one.
    if (pcb.graphics?.some((graphic) => isDrawingLayer(graphic.layer))) await invoke(['pcb', 'export', 'pdf', '--mode-single', '--include-border-title', '--black-and-white', '--layers', 'Dwgs.User,Edge.Cuts', '--output', at('fabrication/drawing.pdf'), board]);
    await invoke(['pcb', 'export', 'stats', '--format', 'json', '--units', 'mm', '--output', at('stats.json'), board]);
    for (const path of written) if (!existsSync(join(folder, path)) || !statSync(join(folder, path)).size) throw new Error(`KiCad returned success without ${path}.`);
    return written;
  }

  /** The files of a release, each one file in the job's folder; the KiCad project first, before anything else is written beside it. */
  private async releaseFiles(job: KicadJob, board: string, pcb: Pcb, invoke: (args: string[]) => Promise<unknown>, warnings: string[]): Promise<ReleaseResult> {
    const asked = new Set(job.release ?? []);
    const files: Partial<Record<BoardRelease, string>> = {};
    let gerberDir: string | undefined;
    const out = (name: string) => join(job.folder, 'release', name);
    mkdirSync(join(job.folder, 'release'));
    if (asked.has('kicad')) {
      // What the folder holds now is the project: the board, its project and rules, its local footprint library and models.
      const project: Record<string, Buffer> = {};
      const walk = (dir: string, rel: string) => {
        for (const name of readdirSync(dir)) {
          if (rel === '' && name === 'release') continue;
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full, `${rel}${name}/`);
          else project[`robot/${rel}${name}`] = readFileSync(full);
        }
      };
      walk(job.folder, '');
      writeFileSync((files.kicad = out('kicad.zip')), zipFiles(project));
    }
    if (asked.has('gerber')) {
      gerberDir = join(job.folder, 'gerbers');
      mkdirSync(gerberDir, { recursive: true });
      await invoke(['pcb', 'export', 'gerbers', '--layers', nativePlotLayers(pcb).join(','), '--no-protel-ext', '--output', gerberDir, board]);
      await invoke(['pcb', 'export', 'drill', '--format', 'excellon', '--excellon-units', 'mm', '--excellon-separate-th', '--generate-map', '--map-format', 'pdf', '--output', gerberDir, board]);
      const layers = readdirSync(gerberDir).filter((name) => /^[A-Za-z0-9_.-]+$/.test(name));
      if (!layers.some((name) => name.endsWith('.gbr')) || !layers.some((name) => name.endsWith('.drl'))) throw new Error('KiCad returned success without the Gerber and drill files.');
      writeFileSync((files.gerber = out('gerbers.zip')), zipFiles(Object.fromEntries(layers.map((name) => [name, readFileSync(join(gerberDir!, name))]))));
    }
    if (asked.has('odb')) await invoke(['pcb', 'export', 'odb', '--units', 'mm', '--output', (files.odb = out('odb.zip')), board]);
    if (asked.has('ipc2581')) await invoke(['pcb', 'export', 'ipc2581', '--units', 'mm', '--version', 'C', '--output', (files.ipc2581 = out('ipc2581.xml')), board]);
    if (asked.has('netlist')) await invoke(['pcb', 'export', 'ipcd356', '--output', (files.netlist = out('netlist.d356')), board]);
    for (const path of Object.values(files)) if (!existsSync(path) || !statSync(path).size) throw new Error(`KiCad returned success without ${basename(path)}.`);
    return { files, warnings, ...(gerberDir ? { gerberDir } : {}) };
  }

  private isStale(source: DesignSnapshot['source']): boolean {
    return source.projectId !== this.store.project.id || source.revision !== this.store.rev || source.catalogHash !== catalogIdentity(this.store);
  }

  private start(kind: KicadJob['kind'], boardId?: string, options: { format?: 'step' | 'glb'; formats?: SchematicExportFormat[]; release?: BoardRelease[]; folder?: () => string } = {}): KicadJob & { stale: boolean } {
    if ([...this.jobs.values()].some((job) => job.info.status === 'running')) throw new Error('A KiCad job is already running. Poll or cancel it before starting another.');
    const snapshot = designSnapshot(this.store, kind === 'erc' || kind === 'schematic' ? boardId : boardById(this.store.project, boardId).id);
    const { format, formats, release } = options;
    const info: KicadJob = { id: randomUUID(), kind, ...(format ? { format } : {}), ...(formats ? { formats } : {}), ...(release ? { release } : {}), status: 'running', source: snapshot.source, folder: options.folder?.() ?? exportFolder(this.exportsDir, snapshot.project), startedAt: new Date().toISOString() };
    const controller = new AbortController();
    const done = this.run(info, snapshot, controller.signal).then((result) => {
      info.status = controller.signal.aborted ? 'cancelled' : 'completed';
      if (!controller.signal.aborted) info.result = result;
    }).catch((error: unknown) => {
      info.status = controller.signal.aborted ? 'cancelled' : 'failed';
      info.error = error instanceof Error ? error.message : String(error);
    }).finally(() => { info.finishedAt = new Date().toISOString(); });
    this.jobs.set(info.id, { info, controller, done });
    while (this.jobs.size > 12) this.jobs.delete(this.jobs.keys().next().value!);
    return this.job(info.id);
  }

  /** A schematic export: KiCad is looked for only when a format needs it. */
  private async exportSchematicJob(job: KicadJob, snapshot: DesignSnapshot, signal: AbortSignal): Promise<unknown> {
    const formats = job.formats!;
    const generated = await generateSchematic(snapshot.project, snapshot.lookup);
    signal.throwIfAborted();
    let cli: string | undefined;
    const files = await writeSchematicExport({
      generated, folder: job.folder, formats,
      // The folder's name without the number newExportFolder may have added: "robot-schematic-2" → "robot-schematic".
      name: basename(job.folder).replace(/(-schematic)-\d+$/, '$1'),
      write: (folder, name) => writeSchematicFiles(folder, generated, name),
      staging: () => exportFolder(this.exportsDir, snapshot.project),
      plot: async (args) => {
        if (!cli) {
          const found = await locateKicad(join(dirname(this.exportsDir), 'tools'), signal);
          if (!found.available || !found.supported || !found.path) throw new Error(`${found.error ?? 'KiCad is unavailable.'} Only the KiCad schematic can be exported without it.`);
          cli = found.path;
        }
        signal.throwIfAborted();
        const result = await runKicad(cli, args, { timeoutMs: 120_000, signal, cwd: job.folder });
        if (result.cancelled || result.timedOut || result.error || result.code !== 0) throw new Error(processFailure(result));
      },
    });
    return { folder: job.folder, files, formats, warnings: generated.warnings };
  }

  private async run(job: KicadJob, snapshot: DesignSnapshot, signal: AbortSignal): Promise<unknown> {
    if (job.kind === 'schematic') return this.exportSchematicJob(job, snapshot, signal);
    const cli = await locateKicad(join(dirname(this.exportsDir), 'tools'), signal);
    if (!cli.available || !cli.supported || !cli.path) throw new Error(cli.error ?? 'KiCad is unavailable.');
    const modelCapability = modelPlacementCapability(cli.version);
    const hasModels = Object.keys(snapshot.project.pcb.placements).some((id) => {
      const part = snapshot.project.parts.find((part) => part.id === id);
      return part && snapshot.lookup(part.moduleId)?.footprint?.models?.length;
    });
    if (job.kind === 'model' && hasModels && !modelCapability.supported) throw new Error(modelCapability.reason);
    const invoke = async (args: string[], violations = false) => {
      signal.throwIfAborted();
      const result = await runKicad(cli.path!, args, { timeoutMs: 120_000, signal, cwd: job.folder });
      if (result.cancelled || result.timedOut || result.error || (result.code !== 0 && !(violations && result.code === 5))) throw new Error(processFailure(result));
      return result;
    };
    const readReport = (path: string, kind: 'erc' | 'drc', exitCode: number | null, uuidParts?: Record<string, string>, uuidPins?: Record<string, PinRef>, project: Project = snapshot.project) => {
      if (statSync(path).size > 16 * 1024 * 1024) throw new Error('KiCad rule-check report exceeds the supported 16 MiB size.');
      const report = parseReport(readFileSync(path, 'utf8'), kind, project, uuidParts, uuidPins);
      if (exitCode === 5 && report.ok) throw new Error('KiCad reported rule violations but its JSON report contains none. The check could not be verified.');
      return report;
    };

    if (job.kind === 'erc') {
      const generated = await generateSchematic(snapshot.project, snapshot.lookup);
      signal.throwIfAborted();
      const path = writeSchematicFiles(job.folder, generated);
      const reportPath = join(job.folder, 'erc.json');
      writeFileSync(join(job.folder, 'source-map.json'), JSON.stringify({ ...snapshot.source, uuidParts: generated.uuidParts, uuidPins: generated.uuidPins, pinPolicy: generated.pinPolicy }, null, 2), 'utf8');
      const ercRun = await invoke(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', reportPath, path], true);
      return { ...readReport(reportPath, 'erc', ercRun.code, generated.uuidParts, generated.uuidPins), reportPath, schematic: path, warnings: generated.warnings, coordinates: 'KiCad schematic sheet, mm' };
    }

    if (!Object.keys(snapshot.project.pcb.placements).length && job.kind !== 'model') throw new Error('There are no placed PCB parts. Place the wired modules before using KiCad PCB tools.');
    const board = join(job.folder, 'robot.kicad_pcb');
    const circuit = boardCircuit(snapshot.project, snapshot.lookup);
    const bundle = await nativeFootprintBundle(await configureNativeBoard(await this.eda.kicadPcb(circuit), snapshot.project.pcb), snapshot.project, snapshot.lookup, resolvePcbModel);
    if (needsNativeFill(snapshot.project.pcb)) {
      const native = await fillNativeZones(snapshot.project, snapshot.lookup, this.eda, { toolsDir: join(dirname(this.exportsDir), 'tools'), signal });
      bundle.text = native.boardText;
      attachPcbZoneFill(snapshot.project, snapshot.lookup, native.fill, native.fill.source);
    }
    signal.throwIfAborted();
    writeFileSync(board, bundle.text, 'utf8');
    writeFootprintBundle(job.folder, bundle.files);
    writeFileSync(join(job.folder, 'robot.kicad_pro'), await nativeProject(circuit, snapshot.project.pcb, snapshot.project.nets), 'utf8');
    writeFileSync(join(job.folder, 'robot.kicad_dru'), nativeDrcRules(snapshot.project.pcb, snapshot.project.nets, circuit), 'utf8');
    const configuration = pcbConfiguration(snapshot.project.pcb);
    writeFileSync(join(job.folder, 'stackup.json'), JSON.stringify({ ...configuration, source: snapshot.source, note: 'Generic equal-gap FR4 stack; not a manufacturer-qualified impedance specification.' }, null, 2));
    if (job.kind === 'release') return this.releaseFiles(job, board, snapshot.project.pcb, invoke, bundle.warnings);
    if (job.kind === 'model') {
      const path = join(job.folder, `robot.${job.format!}`);
      await invoke(['pcb', 'export', job.format!, '--include-tracks', '--include-pads', '--include-zones', '--include-inner-copper', '--include-silkscreen', '--include-soldermask', '--cut-vias-in-body', '--output', path, board]);
      const size = statSync(path).size;
      if (!size || size > 256 * 1024 * 1024) throw new Error('KiCad model export is empty or exceeds 256 MiB.');
      const bytes = readFileSync(path);
      const valid = job.format === 'glb' ? size >= 12 && bytes.toString('ascii', 0, 4) === 'glTF' && bytes.readUInt32LE(4) === 2 && bytes.readUInt32LE(8) === size : bytes.toString('utf8').includes('ISO-10303-21;') && bytes.toString('utf8').includes('END-ISO-10303-21;');
      if (!valid) throw new Error('KiCad returned success without a valid model artifact.');
      return { format: job.format, path, bytes: size, board, stackup: configuration.stackup, models: bundle.models, componentModels: modelCapability, warnings: [...bundle.warnings, ...(bundle.models ? ['Attached component models retain the documented vendor/library/envelope accuracy in assets.json.'] : ['No component 3D models are attached to this board.'])] };
    }
    const carrier = carrierSchematic(snapshot.project, snapshot.lookup);
    const generated = await generateSchematic(carrier.project, carrier.lookup, { physicalPinIds: true, markUnused: true, footprintNames: bundle.footprintNames, drawing: false });
    const schematic = writeCarrierFiles(job.folder, generated);
    const reportPath = join(job.folder, 'drc.json');
    const drcRun = await invoke(['pcb', 'drc', '--schematic-parity', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', reportPath, board], true);
    const checked = readReport(reportPath, 'drc', drcRun.code);
    // The PCB converter translates its center-origin circuit to a KiCad page; preserve native coordinates.
    if (job.kind === 'drc') return { ...checked, reportPath, board, warnings: bundle.warnings, coordinates: 'KiCad PCB file coordinates, mm' };
    signal.throwIfAborted();
    const ercPath = join(job.folder, 'erc.json');
    const ercRun = await invoke(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', ercPath, schematic], true);
    const erc = readReport(ercPath, 'erc', ercRun.code, generated.uuidParts, Object.fromEntries(Object.entries(generated.uuidPins).map(([uuid, pin]) => [uuid, carrier.logicalPin(pin)])));
    const systemFolder = join(job.folder, 'system-schematic');
    mkdirSync(systemFolder);
    const systemSchematic = await generateSchematic(snapshot.systemProject, snapshot.lookup);
    const sourceSchematic = writeCarrierFiles(systemFolder, systemSchematic);
    const sourceErcPath = join(job.folder, 'source-erc.json');
    const sourceErcRun = await invoke(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', sourceErcPath, sourceSchematic], true);
    const sourceErc = readReport(sourceErcPath, 'erc', sourceErcRun.code, systemSchematic.uuidParts, systemSchematic.uuidPins, snapshot.systemProject);
    // The sheets to print, as KiCad draws them: wires, hops where wires of two nets cross, pictures.
    const sourcePdf = join(systemFolder, 'robot.pdf');
    await invoke(['sch', 'export', 'pdf', '--draw-hop-over', '--output', sourcePdf, sourceSchematic]);
    if (!existsSync(sourcePdf) || !statSync(sourcePdf).size) throw new Error('KiCad returned success without the schematic PDF.');
    const gerberDir = join(job.folder, 'gerbers');
    const drillDir = join(job.folder, 'drill');
    mkdirSync(gerberDir); mkdirSync(drillDir);
    await invoke(['pcb', 'export', 'gerbers', '--layers', nativePlotLayers(snapshot.project.pcb).join(','), '--no-protel-ext', '--output', gerberDir, board]);
    // With the drill files, KiCad's drill map (the board's outline with a symbol per hole size and the table of them)
    // and its drill report: what a board house checks the drilling against (brief 158).
    await invoke(['pcb', 'export', 'drill', '--format', 'excellon', '--excellon-units', 'mm', '--excellon-separate-th', '--generate-map', '--map-format', 'pdf', '--generate-report', '--report-path', join(drillDir, 'drill-report.txt'), '--output', drillDir, board]);
    // The formats a board house and an assembler take in place of Gerbers, and the netlist it tests bare boards by.
    const outputs = await this.manufacturingOutputs(job.folder, board, snapshot.project.pcb, invoke);
    const bom = join(job.folder, 'bom.csv');
    await invoke(['sch', 'export', 'bom', '--output', bom, schematic]);
    const positions = join(job.folder, 'positions.csv');
    await invoke(['pcb', 'export', 'pos', '--format', 'csv', '--units', 'mm', '--side', 'both', '--output', positions, board]);
    const gerbers = readdirSync(gerberDir).filter((file) => file.endsWith('.gbr'));
    const drills = readdirSync(drillDir).filter((file) => file.endsWith('.drl'));
    const drillExtras = readdirSync(drillDir).filter((file) => /\.(pdf|txt)$/.test(file));
    if (!gerbers.length || !drills.length || !statSync(bom).size || !statSync(positions).size) throw new Error('KiCad returned success without the expected Gerber, drill, BOM or placement files.');
    const open = ratsnest(snapshot.project, snapshot.lookup).length;
    const engineering = snapshot.project.pcb.engineering ? pcbEngineeringReport(snapshot.project, snapshot.lookup, snapshot.project.pcb.engineering) : undefined;
    const engineeringPath = join(job.folder, 'engineering.json');
    const readiness = fabricationReadiness(snapshot.systemProject, snapshot.lookup, { drc: checked.findings, erc: erc.findings, sourceErc: sourceErc.findings, engineering, unrouted: open, footprintsVerified: bundle.verified });
    const ok = readiness.ready;
    const warnings = [...bundle.warnings, ...generated.warnings, ...(bundle.models && !modelCapability.supported ? [modelCapability.reason!] : []), 'The fabrication schematic describes actual carrier mating contacts; off-board module terminals stay in system-schematic/.', ...readiness.limitations, ...(engineering?.ok ? [] : [engineering ? 'Actual copper/through-hole engineering screening reports failures; review engineering.json.' : 'PCB engineering profile is missing; current capacity has not been reviewed.']), ...(checked.ok ? [] : ['KiCad reports rule violations. Review drc.json before ordering.']), ...(erc.ok ? [] : ['Carrier ERC reports findings. Review erc.json before ordering.']), ...(sourceErc.ok ? [] : ['Whole-system ERC reports findings. Review source-erc.json before ordering.']), ...(open ? [`${open} connection(s) remain unrouted.`] : []), 'Fabrication output requires review; it has not been approved or sent to a manufacturer.'];
    const metadata = {
      'source.json': JSON.stringify({ ...snapshot.source, jobId: job.id, kicadVersion: cli.version, ok, unrouted: open, readiness, warnings }, null, 2),
      'readiness.json': JSON.stringify(readiness, null, 2),
      'engineering.json': JSON.stringify(engineering ?? { available: false, reason: 'No PCB engineering profile is configured. Define source current budgets, material minima, tolerances and operating conditions.' }, null, 2),
      'pin-policy.json': JSON.stringify({ carrier: generated.pinPolicy, system: systemSchematic.pinPolicy }, null, 2),
      'README.txt': `Robot Studio native KiCad fabrication package\n\nGerbers: gerbers/\nPlated and nonplated drills: drill/ (with the drill map, a PDF, and the drill report)\nThe same board for houses that take it instead of Gerbers: odb/robot-odb.zip (ODB++) and ipc2581/robot.xml (IPC-2581 rev C)\nBare-board electrical test netlist: netlist/robot.d356 (IPC-D-356)\nAssembly drawings: assembly/assembly-top.pdf and assembly/assembly-bottom.pdf (seen from below); every copper layer for review: review/copper-layers.pdf${outputs.includes('fabrication/drawing.pdf') ? '\nFabrication drawing — the outline dimensioned, with its notes: fabrication/drawing.pdf' : ''}\nBoard statistics for a quote (size, layers, holes, pads, components): stats.json\nCarrier-contact BOM and placements: bom.csv and positions.csv (not a complete purchased assembly BOM)\nPurchased manufacturer/MPNs, mating headers/sockets, seating/support, external fuse/star-harness instructions: assembly.txt\nOpen standalone project: robot.kicad_pro\nCarrier mating-contact schematic: robot.kicad_sch and every child .kicad_sch\nWhole-system source schematic with off-board ports: system-schematic/ (all pages included; robot.pdf prints them)\nLocal libraries: fp-lib-table, sym-lib-table, RobotStudio.pretty/, RobotStudio.kicad_sym\nComponent STEP models:3dmodels/; provenance, physical/logical pad map and accuracy: assets.json\nRedistributed asset licences: asset-notices.txt and symbol-notices.txt\nStack: stackup.json\nSnapshot and checks: source.json, readiness.json, drc.json, erc.json, source-erc.json, pin-policy.json\nActual copper/current screening and fabrication material/tolerance contract: engineering.json\n\nFabrication process readiness does not mean hardware validation. The fabricator must confirm the engineering profile's minimum finished copper/plating and width/drill tolerances; these are explicit assumptions, not vendor qualification. Hardware validation remains false until physical tests are completed.\n\n${warnings.join('\n')}\n`,
    };
    for (const [name, text] of Object.entries(metadata)) writeFileSync(join(job.folder, name), text, 'utf8');
    const files: Record<string, string | Buffer> = { ...metadata, ...bundle.files, ...carrierFiles(generated) };
    for (const name of ['bom.csv', 'positions.csv', 'stackup.json', 'robot.kicad_pcb', 'robot.kicad_pro', 'robot.kicad_dru', 'drc.json', 'erc.json', 'source-erc.json']) files[name] = readFileSync(join(job.folder, name), 'utf8');
    for (const [name, text] of Object.entries(carrierFiles(systemSchematic))) files[`system-schematic/${name}`] = text;
    files['system-schematic/robot.kicad_pro'] = readFileSync(join(systemFolder, 'robot.kicad_pro'), 'utf8');
    files['system-schematic/robot.pdf'] = readFileSync(sourcePdf);
    for (const [directory, names] of [['gerbers', readdirSync(gerberDir).filter((name) => /\.gbr(?:job)?$/.test(name))], ['drill', drills]] as const) {
      for (const name of names) {
        if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error('KiCad produced an unsafe fabrication filename.');
        files[`${directory}/${name}`] = readFileSync(join(job.folder, directory, name), 'utf8');
      }
    }
    for (const name of drillExtras) {
      if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error('KiCad produced an unsafe fabrication filename.');
      files[`drill/${name}`] = readFileSync(join(drillDir, name));
    }
    for (const path of outputs) files[path] = readFileSync(join(job.folder, path));
    signal.throwIfAborted();
    const zip = join(job.folder, 'fabrication.zip');
    writeFileSync(zip, zipFiles(files), { flag: 'wx' });
    return { ok, readiness, engineering, engineeringPath, zip, board, schematic, schematicPdf: sourcePdf, reportPath, ercPath, sourceErcPath, findings: checked.findings, ercFindings: erc.findings, sourceErcFindings: sourceErc.findings, bom, positions, stackup: join(job.folder, 'stackup.json'), gerbers: gerbers.map((file) => join(gerberDir, file)), drills: drills.map((file) => join(drillDir, file)), unrouted: open, warnings };
  }
}
