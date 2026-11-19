import { EventEmitter } from 'node:events';
import { closeSync, existsSync, mkdirSync, openSync, readSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { slicePlan } from '@core/build';
import { stlOnBed } from '@core/printing';
import { NO_SLICER, SLICER_CORES, SLICER_NAME, coreOf, matchModel, normalizeSlicerSetup, sliceSummary, suggestFilament, type SliceResult, type SlicerChoices, type SlicerCore, type SlicerPrinter, type SlicerSetup, type SlicerState, type SlicerStatus, type SlicerVendor } from '@core/slicing';
import { machineFor, type Machine } from '@core/workshop';
import type { Jobs } from '../jobs/Jobs';
import { isJobAbort } from '../jobs/Jobs';
import type { KernelApi } from '../kernel/Kernel';
import { slug, type SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';
import type { WorkshopService } from '../workshop/WorkshopService';
import { OrcaSlicer } from './OrcaSlicer';
import { PrusaSlicer } from './PrusaSlicer';
import { installSlicer } from './SlicerInstaller';
import { locateSlicer, slicerEnv } from './SlicerLocator';
import type { Pick3, SlicerProgram } from './program';
import { SLICER_RELEASES, slicerAsset } from './releases';

/** A printer model as it is asked for: in the slicer named, PrusaSlicer when none is. */
type Pick4 = Pick3 & { core?: SlicerCore };

/** The first 4 kB and the last 64 kB of a file: where a slicer says what the job takes. */
function ends(path: string, head = 4096, tail = 65536): string {
  const size = statSync(path).size;
  const file = openSync(path, 'r');
  try {
    const first = Buffer.alloc(Math.min(size, head));
    readSync(file, first, 0, first.length, 0);
    const last = Buffer.alloc(Math.min(Math.max(0, size - first.length), tail));
    readSync(file, last, 0, last.length, size - last.length);
    return `${first.toString('utf8')}\n${last.toString('utf8')}`;
  } finally {
    closeSync(file);
  }
}

/**
 * Slicing printed parts with PrusaSlicer or OrcaSlicer (brief 174): whether each slicer is on this computer,
 * installing its pinned release, which profiles of which slicer a printer of the workshop is sliced with, and
 * slicing a part — the solid from the CAD kernel, turned onto the bed as the part says, its own settings and the
 * printer's calibration laid over the profiles. A slice runs as a background job; its result is kept until the app
 * closes. Emits "change".
 */
export class SlicerService extends EventEmitter {
  private readonly toolsDir: string;
  private readonly workDir: string;
  private programs: { prusaslicer: PrusaSlicer | null; orcaslicer: OrcaSlicer | null } = { prusaslicer: null, orcaslicer: null };
  private status: Record<SlicerCore, SlicerStatus> = { prusaslicer: NO_SLICER, orcaslicer: NO_SLICER };
  private readonly results = new Map<string, SliceResult>();
  private readonly asked = new Map<string, Promise<unknown>>();
  private located: Promise<void> | null = null;
  /** The printers whose maker profiles were looked for already, as they then were: each is tried once. */
  private readonly tried = new Set<string>();

  constructor(private readonly store: ProjectStore, private readonly kernel: KernelApi, private readonly solids: SolidService, private readonly workshop: WorkshopService, private readonly jobs: Jobs, dataDir: string) {
    super();
    this.toolsDir = join(dataDir, 'tools');
    this.workDir = join(dataDir, 'slicer');
  }

  get state(): SlicerState {
    return { cores: this.status, slices: [...this.results.values()] };
  }

  /** The state once the slicer has been looked for. */
  current(): Promise<SlicerState> {
    return (this.located ?? this.refresh().then(() => undefined)).then(() => this.state);
  }

  /** Looks for the slicers again. */
  refresh(): Promise<SlicerState> {
    this.located = (async () => {
      const found = await Promise.all(SLICER_CORES.map((core) => locateSlicer(this.toolsDir, core)));
      const [prusa, orca] = found;
      this.programs = { prusaslicer: prusa ? new PrusaSlicer(prusa, this.workDir) : null, orcaslicer: orca ? new OrcaSlicer(orca, this.workDir) : null };
      this.asked.clear();
      const next = {} as Record<SlicerCore, SlicerStatus>;
      SLICER_CORES.forEach((core, i) => {
        const [at, asset, release, was] = [found[i], slicerAsset(core), SLICER_RELEASES[core], this.status[core]];
        next[core] = {
          available: !!at,
          ...(at ? { version: at.version, managed: at.managed, path: at.exe } : {}),
          installable: asset ? { version: release.version, file: asset.file, sizeBytes: asset.size, source: release.source, licence: release.licence } : null,
          installing: was.installing,
          ...(was.lastFailure ? { lastFailure: was.lastFailure } : {}),
        };
      });
      this.status = next;
      this.emit('change');
      // Now that the slicers are known: the printers that name no profiles get their maker's, where they are found.
      if (prusa || orca) void this.matchAll().catch(() => undefined);
    })();
    return this.located.then(() => this.state);
  }

  private set(core: SlicerCore, change: Partial<SlicerStatus>): void {
    this.status = { ...this.status, [core]: { ...this.status[core], ...change } };
  }

  /** Downloads and unpacks the pinned release of a slicer. Whoever calls it has the person's yes. */
  async install(core: SlicerCore = 'prusaslicer'): Promise<SlicerState> {
    await (this.located ?? this.refresh());
    if (this.status[core].available) return this.state;
    const release = SLICER_RELEASES[core];
    this.set(core, { installing: true, lastFailure: undefined });
    this.emit('change');
    try {
      await this.jobs.run({ key: `slicer.install:${core}`, label: `Installing ${release.name} ${release.version}`, place: 'build', cancellable: true, mode: 'queue' }, (job) => installSlicer(this.toolsDir, core, (share, detail) => job.progress(share, detail), job.signal));
      this.set(core, { installing: false });
    } catch (error) {
      this.set(core, { installing: false, ...(isJobAbort(error) ? {} : { lastFailure: (error as Error).message }) });
      this.emit('change');
      throw error;
    }
    return this.refresh();
  }

  private async need(core: SlicerCore = 'prusaslicer'): Promise<SlicerProgram> {
    await (this.located ?? this.refresh());
    const program = this.programs[core];
    const pkg = this.status[core].installable;
    if (!program) throw new Error(`${SLICER_NAME[core]} is not on this computer. Install it in Build → Workshop (a printer's Slicer tab), or with install_slicer${core === 'orcaslicer' ? ' core "orcaslicer"' : ''}${pkg ? `: ${pkg.file}, ${(pkg.sizeBytes / 1e6).toFixed(0)} MB from ${pkg.source}` : ` — or point ${slicerEnv(core)} at its program`}.`);
    return program;
  }

  /** An answer of the slicer that does not change while it is the same slicer: asked once. */
  private askOnce<T>(key: string, ask: () => Promise<T>): Promise<T> {
    const known = this.asked.get(key) as Promise<T> | undefined;
    if (known) return known;
    const answer = ask();
    this.asked.set(key, answer);
    answer.catch(() => this.asked.delete(key));
    return answer;
  }

  /** Every maker a slicer has printer profiles for, with their printer models and nozzle variants. */
  async vendors(core: SlicerCore = 'prusaslicer'): Promise<SlicerVendor[]> {
    return (await this.need(core)).vendors();
  }

  async printers(pick: Pick4): Promise<SlicerPrinter[]> {
    const core = coreOf(pick);
    const slicer = await this.need(core);
    return this.askOnce(`printers:${core}:${pick.vendor}:${pick.model}:${pick.variant}`, () => slicer.printers(pick));
  }

  async choices(pick: Pick4 & { printer: string }): Promise<SlicerChoices> {
    const core = coreOf(pick);
    const slicer = await this.need(core);
    return this.askOnce(`choices:${core}:${pick.vendor}:${pick.model}:${pick.variant}:${pick.printer}`, () => slicer.choices(pick));
  }

  /**
   * What a person or an agent chooses from for one printer model: its printer profiles, the print profiles of the
   * first (or the named) one, their filament profiles — and, as a suggestion, a filament profile for each material.
   */
  async profiles(pick: Pick4 & { printer?: string; materials?: string[] }): Promise<{ printers: SlicerPrinter[]; printer?: string; prints: string[]; filaments: string[]; suggested: Record<string, string> }> {
    const printers = await this.printers(pick);
    const printer = pick.printer ?? printers[0]?.name;
    if (!printer) return { printers, prints: [], filaments: [], suggested: {} };
    const choices = await this.choices({ ...pick, printer });
    const filaments = [...new Set(choices.prints.flatMap((p) => p.filaments))];
    const suggested: Record<string, string> = {};
    for (const material of pick.materials ?? []) {
      const guess = suggestFilament(material, filaments);
      if (guess) suggested[material] = guess;
    }
    return { printers, printer, prints: choices.prints.map((p) => p.name), filaments, suggested };
  }

  /** A setup as it may be kept with a printer: every name in it is one this slicer has. */
  async checked(raw: unknown): Promise<SlicerSetup> {
    const setup = normalizeSlicerSetup(raw);
    const printers = await this.printers(setup);
    if (!printers.some((p) => p.name === setup.printer)) throw new Error(`"${setup.printer}" is not a printer profile of ${setup.model} ${setup.variant}. Printer profiles: ${printers.map((p) => p.name).join(', ') || 'none'}.`);
    const { prints } = await this.choices(setup);
    const print = prints.find((p) => p.name === setup.print);
    if (!print) throw new Error(`"${setup.print}" is not a print profile of "${setup.printer}". Print profiles: ${prints.map((p) => p.name).join(', ') || 'none'}.`);
    for (const [material, filament] of Object.entries(setup.filaments)) {
      if (print.filaments.includes(filament)) continue;
      const near = print.filaments.filter((f) => f.toLowerCase().includes(material.toLowerCase())).slice(0, 8);
      throw new Error(`"${filament}" is not a filament profile that goes with "${setup.print}".${near.length ? ` For ${material}: ${near.join(', ')}.` : ''} list_slicer_profiles gives them all.`);
    }
    return setup;
  }

  /**
   * The maker's profiles of a printer, found by the studio itself: the model its name says, in the variant of its nozzle,
   * whose printer profile states the bed the machine has — so a likeness of names alone never decides. Then the 0.2 mm
   * print profile and, for each material, the filament profile most likely meant. Undefined when it is not sure.
   */
  async match(machine: Machine): Promise<SlicerSetup | undefined> {
    await (this.located ?? this.refresh());
    // PrusaSlicer first, as it was before there were two; a printer it has no profiles of is looked for in OrcaSlicer.
    for (const core of SLICER_CORES) {
      const found = this.programs[core] ? await this.matchIn(core, machine).catch(() => undefined) : undefined;
      if (found) return found;
    }
    return undefined;
  }

  private async matchIn(core: SlicerCore, machine: Machine): Promise<SlicerSetup | undefined> {
    const slicer = await this.need(core);
    const model = matchModel(machine, slicer.vendors());
    if (!model) return undefined;
    const pick = { ...(core === 'orcaslicer' ? { core } : {}), ...model };
    // A maker's profile often states a little less than the bed's full size (an Ender-3 V2: 210 of its 220 mm): the area it
    // prints on. So the profile's bed is the machine's, or up to 15 mm less — never more, and never another printer's.
    const near = (profile: number | undefined, machine: number) => profile !== undefined && profile <= machine + 2 && machine - profile <= 15;
    const printer = (await this.printers(pick)).find((p) => near(p.bed_mm?.[0], machine.size[0]) && near(p.bed_mm?.[1], machine.size[1]) && (p.height_mm === undefined || near(p.height_mm, machine.size[2])));
    if (!printer) return undefined;
    const { prints } = await this.choices({ ...pick, printer: printer.name });
    // The everyday profile: 0.2 mm layers, the plain one of them where a slicer has several.
    const print = prints.find((p) => /^0\.20 ?mm standard/i.test(p.name)) ?? prints.find((p) => p.name.startsWith('0.20')) ?? prints[0];
    if (!print) return undefined;
    const filaments: Record<string, string> = {};
    for (const material of new Set([...machine.materials, ...machine.calibrations.map((c) => c.material)])) {
      const filament = suggestFilament(material, print.filaments);
      if (filament) filaments[material] = filament;
    }
    return { ...pick, printer: printer.name, print: print.name, filaments, auto: true };
  }

  /**
   * Gives every printer of the workshop that names no profiles its maker's, where they are found — once for a printer
   * as it is. Nothing is asked: a printer nothing is found for is sliced with a generic profile.
   */
  async matchAll(): Promise<void> {
    const have = SLICER_CORES.filter((core) => this.programs[core]);
    if (!have.length) return;
    for (const machine of this.workshop.state.machines) {
      // Tried once with the slicers there are: a slicer installed later is asked again.
      const as = `${have.join('+')}|${machine.id}|${machine.name}|${machine.model ?? ''}|${machine.size.join('x')}|${machine.nozzle_mm ?? ''}`;
      if (machine.kind !== 'printer' || machine.slicer || this.tried.has(as)) continue;
      this.tried.add(as);
      const found = await this.match(machine).catch(() => undefined);
      // Only if nobody gave it profiles meanwhile.
      if (found && !this.workshop.state.machines.find((m) => m.id === machine.id)?.slicer) this.workshop.setMachine({ id: machine.id, slicer: found });
    }
  }

  /** The printer a part is sliced for: the one named, else the one the workshop prints on. */
  private printer(ref?: string): Machine {
    const machine = ref ? this.workshop.machine(ref) : machineFor(this.workshop.state, '3d-print');
    if (!machine) throw new Error('This workshop has no 3D printer yet: add the person\'s printer in Build → Workshop (set_machine).');
    if (machine.kind !== 'printer') throw new Error(`${machine.name} is not a 3D printer.`);
    return machine;
  }

  /**
   * Slices one printed part for a printer of the workshop and writes its G-code: into `folder`, else into the
   * app's exports folder. One piece of the part — the Make sheet says how many it takes.
   */
  async slice(moduleId: string, opts: { machine?: string; folder?: string } = {}): Promise<SliceResult> {
    const def = this.store.lookup(moduleId);
    if (!def) throw new Error(`Module "${moduleId}" does not exist.`);
    const made = def.manufacturing;
    if (made?.process !== '3d-print') throw new Error(`${def.name} is not a 3D-printed part: only a part whose process is "3d-print" is sliced.`);
    if (!def.solid) throw new Error(`${def.name} is drawn from simple shapes, not from solid features: there is no exact geometry to slice.`);
    if (opts.folder !== undefined && (!isAbsolute(opts.folder) || !existsSync(opts.folder) || !statSync(opts.folder).isDirectory())) throw new Error(`"${opts.folder}" is not an existing folder. Give the full path of a folder.`);
    await (this.located ?? this.refresh());
    // A printer that names no profiles gets its maker's first, where the studio finds them by itself.
    await this.matchAll();
    let machine = this.printer(opts.machine);
    // Its profiles say which slicer; a printer without profiles is PrusaSlicer's, which makes a generic one.
    const core = coreOf(machine.slicer);
    const slicer = await this.need(core);
    // Profiles the studio chose take the filament profile of a material they do not name yet the same way.
    if (machine.slicer?.auto && made.material && !slicePlan(def, machine)?.filament) {
      const choices = await this.choices(machine.slicer).catch(() => undefined);
      const filament = suggestFilament(made.material, choices?.prints.find((p) => p.name === machine.slicer!.print)?.filaments ?? []);
      if (filament) machine = this.workshop.setMachine({ id: machine.id, slicer: { ...machine.slicer, filaments: { ...machine.slicer.filaments, [made.material]: filament } } });
    }
    const setup = machine.slicer;
    const plan = slicePlan(def, machine)!;
    if (setup && !plan.filament) throw new Error(`${machine.name} names no filament profile for ${made.material ?? 'a part without a material'}. Choose one in Build → Workshop → ${machine.name} → Slicer (agents: set_machine slicer.filaments).`);
    const features = def.solid.features;
    // A printer that names no profiles of its maker is sliced for all the same: a generic profile from its own numbers,
    // with the filament template PrusaSlicer has for the part's material.
    const filament = plan.filament ?? suggestFilament(made.material ?? '', this.programs.prusaslicer?.filamentTemplates() ?? []);
    if (!filament) throw new Error(`PrusaSlicer has no filament template for ${made.material ? `"${made.material}"` : 'a part without a material'}. Name the part's material as the plastic it is (PLA, PETG, ABS, ASA, TPU, PC, PA …) with set_making, or give ${machine.name} its maker's profiles (list_slicer_profiles).`);

    return this.jobs.run({ key: `slice:${moduleId}`, label: `Slicing ${def.name}`, place: 'build', cancellable: true }, async (job) => {
      job.progress(0.02, 'Making the solid');
      const stl = await this.kernel.exportAs(features, this.solids.assetsFor(features), 'stl');
      job.check();
      const work = join(this.workDir, 'work', slug(moduleId));
      mkdirSync(work, { recursive: true });
      const model = join(work, 'part.stl');
      // Turned as the part says it lies on the bed: the slicer is not asked to turn anything.
      writeFileSync(model, stlOnBed(stl, made.print?.down));
      const out = join(opts.folder ?? join(this.solids.exportsDir, 'gcode'), `${slug(def.name)}.gcode`);
      mkdirSync(dirname(out), { recursive: true });
      const generic = { name: machine.name, size: machine.size, nozzle_mm: machine.nozzle_mm, firmware: machine.firmware, start_gcode: machine.start_gcode, end_gcode: machine.end_gcode };
      const { warnings, plate } = await slicer.slice({ setup: setup ?? generic, filament, stl: model, out, options: plan.options, ...(plan.plate ? { plate: plan.plate } : {}), signal: job.signal, onProgress: (share, text) => job.progress(0.05 + share * 0.95, text) });
      const result: SliceResult = { moduleId, machine: machine.id, printer: setup?.printer ?? `Generic profile of ${machine.name}`, print: setup?.print ?? 'PrusaSlicer\'s defaults', filament, path: out, at: new Date().toISOString(), key: plan.key, options: plan.options, warnings, ...(setup ? {} : { generic: true }), ...(core === 'orcaslicer' ? { core } : {}), ...(plate ? { plate } : {}), ...(made.material ? { material: made.material } : {}), ...sliceSummary(ends(out)) };
      this.results.set(moduleId, result);
      this.emit('change');
      return result;
    });
  }

  /** The slice of a part for a printer, when there is one of the part as it is now: what may be sent to that printer. */
  currentResult(moduleId: string, machine: Machine): SliceResult | undefined {
    const result = this.results.get(moduleId);
    const def = this.store.lookup(moduleId);
    return result && def && result.machine === machine.id && slicePlan(def, machine)?.key === result.key ? result : undefined;
  }
}
