import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { BUILD_STEPS, MAKE_FORMATS, MANIFEST, README, STEP_FOLDER, assemblyText, benchText, boardFiles, boardGuideHtml, boardMap, bringUpText, buildFolderName, buildPlan, controllersOf, howToText, programFolder, readmeText, shoppingCsv, shoppingPdf, stepNow, type BuildExport, type BuildPlan, type BuildState, type BuildStepId, type WrittenFile } from '@core/build';
import { extensionPath } from '@core/extensions';
import { generatedFiles } from '@core/codegen';
import type { BoardFiles } from '../board/BoardFiles';
import type { BoardService } from '../board/BoardService';
import { zipFiles } from '../board/zip';
import type { FirmwareService } from '../firmware/FirmwareService';
import type { DrawingService } from '../solids/DrawingService';
import type { SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';

interface Manifest {
  robotStudio: 'build';
  project: { id: string; name: string };
  writtenAt: string;
  files: WrittenFile[];
}

const today = () => new Date().toISOString().slice(0, 10);

type Put = (step: BuildStepId | null, path: string, data: string | Uint8Array, encoding?: BufferEncoding) => void;

/**
 * Writes the build folder (brief 94): every file it takes to build the robot, in the
 * layout of `@core/build`. It only ever writes inside a folder it made itself, and only
 * removes the files its own manifest says it wrote there.
 */
export class BuildService {
  private parent: string | null = null;
  private last: BuildExport | null = null;
  private lastShoppingList: string | null = null;
  private running = false;

  constructor(private store: ProjectStore, private solids: SolidService, private board: BoardService, private firmware: FirmwareService, private exportsDir: string, private drawings: DrawingService, private boardFiles?: BoardFiles) {}

  get state(): BuildState {
    return { folder: this.folder(), chosen: this.parent !== null, last: this.last?.folder === this.folder() ? this.last : null };
  }

  /** The folder the person's settings name for builds (brief 180); '' = the app's exports folder. */
  defaultParent: () => string = () => '';

  folder(parent = this.parent ?? this.settledParent()): string {
    return join(parent, buildFolderName(this.store.project.name));
  }

  /** The folder of the settings while it is there; a folder that went (an unplugged drive) gives the exports folder back. */
  private settledParent(): string {
    const parent = this.defaultParent();
    return parent && existsSync(parent) && statSync(parent).isDirectory() ? parent : this.exportsDir;
  }

  /** Where the build goes from now on: inside this existing folder. */
  choose(parent: string): BuildState {
    this.parent = this.parentPath(parent);
    return this.state;
  }

  private parentPath(parent: string): string {
    if (!isAbsolute(parent) || !existsSync(parent) || !statSync(parent).isDirectory()) throw new Error(`"${parent}" is not an existing folder. Give the full path of a folder; the build is written into a new folder inside it.`);
    return resolve(parent);
  }

  async export(steps: BuildStepId[] = BUILD_STEPS, parent?: string, { rememberDestination = true } = {}): Promise<BuildExport> {
    if (this.running) throw new Error('The build is being written already. Wait until it finishes.');
    const destination = parent ? this.parentPath(parent) : undefined;
    if (destination && rememberDestination) this.parent = destination;
    this.running = true;
    try {
      const done = await this.write(steps.length ? steps : BUILD_STEPS, this.folder(destination));
      if (done.folder === this.folder()) this.last = done;
      if (done.steps.includes('buy')) this.lastShoppingList = done.files.some((file) => file.step === 'buy') ? done.folder : null;
      return done;
    } finally {
      this.running = false;
    }
  }

  shoppingListFolder(folder: string): string {
    if (folder !== this.lastShoppingList) throw new Error('This is not the destination of the latest shopping list export.');
    return join(folder, STEP_FOLDER.buy);
  }

  private async write(steps: BuildStepId[], folder: string): Promise<BuildExport> {
    const started = Date.now();
    const { project, lookup } = this.store;
    const plan = buildPlan(project, lookup);
    const before = this.manifest(folder);
    mkdirSync(folder, { recursive: true });

    const written: WrittenFile[] = [];
    const warnings: string[] = [];
    const at = (path: string) => {
      const target = resolve(folder, path);
      if (!target.startsWith(folder + sep)) throw new Error(`"${path}" would be written outside the build folder.`);
      mkdirSync(dirname(target), { recursive: true });
      return target;
    };
    const put: Put = (step, path, data, encoding = 'utf8') => {
      const buffer = typeof data === 'string' ? Buffer.from(data, encoding) : data;
      writeFileSync(at(path), buffer);
      written.push({ path, step, bytes: buffer.byteLength });
    };
    const record = (files: WrittenFile[]) => {
      const manifest: Manifest = { robotStudio: 'build', project: { id: project.id, name: project.name }, writtenAt: new Date().toISOString(), files };
      writeFileSync(join(folder, MANIFEST), JSON.stringify(manifest, null, 1));
      return manifest.writtenAt;
    };
    // Marked as ours before its first file: an export that fails half-way must not lock the folder against the next one.
    const old = before?.files ?? [];
    record(old);
    try {
      await this.writeSteps(plan, steps, put, at, written, warnings);
    } catch (e) {
      const now = new Set(written.map((f) => f.path));
      record([...old.filter((f) => !now.has(f.path)), ...written]);
      throw e;
    }

    // Files this folder held from an earlier export of the same steps, and that are not part of the build any more.
    const kept = new Set(written.map((f) => f.path));
    for (const prior of old) {
      if (!prior.step || !steps.includes(prior.step) || kept.has(prior.path)) continue;
      const target = resolve(folder, prior.path);
      if (target.startsWith(folder + sep) && existsSync(target)) unlinkSync(target);
    }
    put(null, README, readmeText(plan, today()));
    const files = [...old.filter((f) => f.step && !steps.includes(f.step)), ...written];
    return { folder, steps, files, warnings, finishedAt: record(files), ms: Date.now() - started };
  }

  /** The files of each step asked for. */
  private async writeSteps(plan: BuildPlan, steps: BuildStepId[], put: Put, at: (path: string) => string, written: WrittenFile[], warnings: string[]): Promise<void> {
    const { project, lookup } = this.store;
    const inStep = (step: BuildStepId, path: string) => `${STEP_FOLDER[step]}/${path}`;
    if (steps.includes('buy') && (plan.buy.length || plan.wires.length)) {
      put('buy', inStep('buy', 'shopping-list.pdf'), shoppingPdf(plan, today()), 'latin1');
      put('buy', inStep('buy', 'shopping-list.csv'), shoppingCsv(plan));
    }
    if (steps.includes('make')) {
      await this.writeMake(plan, (path) => at(inStep('make', path)), written, warnings);
      if (plan.bench.length) put('make', inStep('make', 'bench-work.txt'), benchText(plan.robot, plan.bench));
    }
    if (steps.includes('make')) {
      // The circuit boards are made with the parts (brief 214): ordered, soldered, checked.
      for (const board of plan.boards) {
        if (!board.facts) continue;
        const f = boardFiles(plan, board);
        const { gerbers, tables, warnings: problems } = await this.board.fabricationFiles(board.id);
        warnings.push(...problems.map((w) => `${board.name}: ${w}`));
        // KiCad's own files when it is found (brief 211): its Gerbers with the pours filled, ODB++, IPC-2581, the test netlist, the project.
        const native = this.boardFiles ? await this.boardFiles.kicadFiles(board.id) : { files: {}, warnings: [] };
        warnings.push(...native.warnings.map((w) => `${board.name}: ${w}`));
        const copy = (from: string, rel: string) => {
          copyFileSync(from, at(inStep('make', rel)));
          written.push({ path: inStep('make', rel), step: 'make', bytes: statSync(from).size });
        };
        if (native.gerberDir) for (const name of readdirSync(native.gerberDir)) copy(join(native.gerberDir, name), `${f.gerbers}${name}`);
        else for (const [name, text] of Object.entries(gerbers)) put('make', inStep('make', `${f.gerbers}${name}`), text);
        if (native.files.gerber) copy(native.files.gerber, f.zip);
        else put('make', inStep('make', f.zip), zipFiles(gerbers));
        for (const [format, rel] of [['odb', f.odb], ['ipc2581', f.ipc2581], ['netlist', f.netlist], ['kicad', f.project]] as const) {
          const from = native.files[format];
          if (from) copy(from, rel);
        }
        // The parts list and the positions are for whoever solders it; the stack-up goes to the board house with the layers.
        for (const [name, text] of Object.entries(tables)) put('make', inStep('make', `${f.folder}/${name === 'stackup.json' ? 'fabrication' : 'assembly'}/${name}`), text);
        put('make', inStep('make', f.guide), boardGuideHtml(plan.robot, board, boardMap(project, lookup, board.id), today()));
        put('make', inStep('make', f.bringUp), bringUpText(board));
        put('make', inStep('make', f.kicad), await this.board.kicadText(board.id));
      }
    }
    if (steps.includes('program')) {
      for (const item of controllersOf(plan)) {
        const src = item.sketch ? `${item.sketch}/` : '';
        const path = (file: string) => inStep('program', `${programFolder(item)}/${file}`);
        for (const file of project.firmware.filter((f) => f.partId === item.partId)) put('program', path(`${src}${file.path}`), file.content);
        const own = new Set(project.firmware.filter((f) => f.partId === item.partId).map((f) => f.path));
        for (const g of generatedFiles(project, lookup, item.partId)) if (!own.has(g.path)) put('program', path(`${src}${g.path}`), g.content);
        const binaries = item.route === 'built-in' ? this.firmware.binaries(item.partId) : [];
        for (const b of binaries) {
          const rel = path(`compiled/${b.file}`);
          copyFileSync(b.path, at(rel));
          written.push({ path: rel, step: 'program', bytes: statSync(b.path).size });
        }
        put('program', path('HOW-TO.txt'), howToText(item, binaries.map((b) => b.file)));
        if (item.route === 'built-in' && !binaries.length) warnings.push(`${item.partId} has not been compiled from its current code in this session, so only its sources were written. Build it, then export again.`);
        if (item.route === 'vendor') warnings.push(`${item.partId} (${item.board}) cannot be built here: its sources were written for the tool its maker provides.`);
      }
    }
    if (steps.includes('assemble') && plan.assembly.stages.length) put('assemble', inStep('assemble', 'assembly.txt'), assemblyText(plan.robot, plan.assembly));
    if (steps.includes('apps')) {
      // An app's files are on disk in the project folder: they are copied as they are.
      for (const app of plan.apps.flatMap((g) => g.apps)) {
        for (const file of app.files) {
          const from = join(this.store.folderPath, extensionPath(app.id, file));
          if (!existsSync(from)) {
            warnings.push(`${app.title}: ${file} is missing from the project folder, so it was not written.`);
            continue;
          }
          const rel = inStep('apps', `${app.id}/${file}`);
          copyFileSync(from, at(rel));
          written.push({ path: rel, step: 'apps', bytes: statSync(from).size });
        }
      }
    }
  }

  /** Each made part in the formats of its process, through the CAD kernel: its solid or its mesh, its outline when it is cut from sheet, and its drawing. */
  private async writeMake(plan: BuildPlan, at: (path: string) => string, written: WrittenFile[], warnings: string[]): Promise<void> {
    for (const group of plan.make) {
      for (const item of group.items) {
        if (!item.formats.length) warnings.push(`${item.name} is drawn from simple shapes, not as an exact solid, so no file was written for it.`);
        // A circuit board's files are written from its board's design, with the board.
        if (item.boardId) continue;
        for (const format of item.formats) {
          const path = `${group.shop}/${item.file}${MAKE_FORMATS[format].ext}`;
          let bytes: number;
          if (format === 'pdf' || format === 'drawing-dxf') ({ bytes } = await this.drawings.export(item.moduleId, format === 'pdf' ? 'pdf' : 'dxf', at(path)));
          else if (format === 'dxf' || format === 'svg') {
            // A part that is more than its outline is still written, and says what the outline leaves out.
            const cut = await this.drawings.outline(item.moduleId, at(path), format);
            bytes = cut.bytes;
            if (cut.warning && format === 'dxf') warnings.push(cut.warning);
          } else if (format === 'stl' || format === '3mf' || format === 'step') ({ bytes } = await this.solids.export(item.moduleId, format, at(path)));
          else continue;
          written.push({ path: `${STEP_FOLDER.make}/${path}`, step: 'make', bytes });
        }
      }
    }
  }

  /** The manifest of an earlier export in this folder. A folder that holds other files is never written into. */
  private manifest(folder: string): Manifest | null {
    if (!existsSync(folder)) return null;
    const file = join(folder, MANIFEST);
    if (!existsSync(file)) {
      if (readdirSync(folder).length) throw new Error(`${folder} already holds files that Robot Studio did not write. Choose another folder for the build.`);
      return null;
    }
    try {
      const m = JSON.parse(readFileSync(file, 'utf8')) as Manifest;
      if (m.robotStudio !== 'build' || !Array.isArray(m.files)) return null;
      // A folder written before the steps were as they are: each file goes with the step it belongs to now.
      for (const f of m.files) f.step = stepNow(f);
      return m;
    } catch {
      return null;
    }
  }
}
