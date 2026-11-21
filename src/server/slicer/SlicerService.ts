import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import type { AddonSlicer } from '@core/addons';
import { slicePlan } from '@core/build';
import { stlOnBed } from '@core/printing';
import { NO_SLICER, PRUSASLICER, coreOf, matchModel, normalizeSlicerSetup, sliceSummary, slicerName, suggestFilament, type SliceResult, type SlicerChoices, type SlicerCore, type SlicerPrinter, type SlicerProgramSpec, type SlicerSetup, type SlicerState, type SlicerStatus, type SlicerVendor } from '@core/slicing';
import { machineFor, type Machine } from '@core/workshop';
import type { SlicerDriver } from '../addons/host';
import type { Jobs } from '../jobs/Jobs';
import { isJobAbort } from '../jobs/Jobs';
import type { KernelApi } from '../kernel/Kernel';
import { slug, type SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';
import type { WorkshopService } from '../workshop/WorkshopService';
import { PrusaSlicer } from './PrusaSlicer';
import { installSlicer } from './SlicerInstaller';
import { locateSlicer, prusaVersion, type LocatedSlicer } from './SlicerLocator';
import type { Pick3, SlicerProgram } from './program';
import { PRUSASLICER_PROGRAM, assetFor } from './releases';

/** A printer model as it is asked for: in the slicer named, PrusaSlicer when none is. */
type Pick4 = Pick3 & { core?: SlicerCore };

/** A slicer the service runs: what its program is, how it is asked what it is, and how it is opened. */
interface Core {
  id: SlicerCore;
  name: string;
  program: SlicerProgramSpec;
  version(exe: string, tmp: string): Promise<string | undefined>;
  open(located: LocatedSlicer): SlicerProgram;
}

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

const lines = (value: unknown): string[] => (Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string').map((line) => line.slice(0, 400)).slice(0, 60) : []);
const sliceId = (moduleId: string, machineId: string) => `${machineId}:${moduleId}`;

/**
 * Slicing printed parts (brief 174): whether each slicer is on this computer, installing its pinned release, which
 * profiles of which slicer a printer of the workshop is sliced with, and slicing a part — the solid from the CAD
 * kernel, turned onto the bed as the part says, its own settings and the printer's calibration laid over the
 * profiles. PrusaSlicer is the app's own slicer; any other is brought by an add-on (brief 202), whose driver is
 * asked through `addOns`. A slice runs as a background job; its result is kept until the app closes. Emits "change".
 */
export class SlicerService extends EventEmitter {
  private readonly toolsDir: string;
  private readonly workDir: string;
  private programs = new Map<SlicerCore, SlicerProgram>();
  /** PrusaSlicer's own program: the one that also makes a generic profile. */
  private prusa: PrusaSlicer | null = null;
  private status: Record<SlicerCore, SlicerStatus> = { [PRUSASLICER.id]: NO_SLICER };
  private readonly results = new Map<string, SliceResult>();
  private readonly asked = new Map<string, Promise<unknown>>();
  private located: Promise<void> | null = null;
  /** The printers whose maker profiles were looked for already, as they then were: each is tried once. */
  private readonly tried = new Set<string>();

  /** `addOns` gives the slicers the added add-ons bring, each with its driver; `addOnsReady` resolves once the add-ons are loaded. */
  constructor(private readonly store: ProjectStore, private readonly kernel: KernelApi, private readonly solids: SolidService, private readonly workshop: WorkshopService, private readonly jobs: Jobs, dataDir: string, private readonly addOns: () => { spec: AddonSlicer; driver: SlicerDriver }[] = () => [], private readonly addOnsReady: () => Promise<unknown> = async () => undefined) {
    super();
    this.toolsDir = join(dataDir, 'tools');
    this.workDir = join(dataDir, 'slicer');
  }

  /** The slicers there are: the app's own first, then those of the added add-ons. */
  private cores(): Core[] {
    const own: Core = {
      id: PRUSASLICER.id,
      name: PRUSASLICER.name,
      program: PRUSASLICER_PROGRAM,
      version: (exe) => prusaVersion(exe),
      open: (located) => (this.prusa = new PrusaSlicer(located, this.workDir)),
    };
    return [
      own,
      ...this.addOns().map(({ spec, driver }): Core => ({
        id: spec.id,
        name: spec.name,
        program: spec.program,
        version: (exe, tmp) => driver.version(exe, tmp),
        open: (located) => {
          // The add-on's own engine, in a folder of its own; what it answers is taken as data.
          const engine = driver.open({ exe: located.exe, version: located.version }, join(this.workDir, spec.id));
          return {
            located,
            vendors: () => engine.vendors(),
            printers: (pick) => engine.printers(pick),
            choices: (pick) => engine.choices(pick),
            slice: async (job) => {
              const sliced = await engine.slice(job);
              return { warnings: lines(sliced?.warnings), options: lines(sliced?.options), ...(typeof sliced?.plate === 'string' && sliced.plate ? { plate: sliced.plate.slice(0, 40) } : {}) };
            },
          };
        },
      })),
    ];
  }

  get state(): SlicerState {
    return { cores: this.status, slices: [...this.results.values()].reverse() };
  }

  /** The state once the slicers have been looked for. */
  current(): Promise<SlicerState> {
    return (this.located ?? this.refresh().then(() => undefined)).then(() => this.state);
  }

  /** Looks for the slicers again: also when an add-on that brings one was added or taken out. */
  refresh(): Promise<SlicerState> {
    this.located = (async () => {
      // The add-ons are loaded first: one of them may bring a slicer.
      await this.addOnsReady().catch(() => undefined);
      const cores = this.cores();
      this.prusa = null;
      const found = await Promise.all(cores.map((core) => locateSlicer(this.toolsDir, core.id, core.program, core.version)));
      const programs = new Map<SlicerCore, SlicerProgram>();
      const next: Record<SlicerCore, SlicerStatus> = {};
      cores.forEach((core, i) => {
        const [at, asset, was] = [found[i], assetFor(core.program), this.status[core.id] ?? NO_SLICER];
        if (at) {
          try {
            programs.set(core.id, core.open(at));
          } catch {
            /* a slicer whose add-on cannot open it is not there */
          }
        }
        next[core.id] = {
          available: programs.has(core.id),
          ...(at && programs.has(core.id) ? { version: at.version, managed: at.managed, path: at.exe } : {}),
          installable: asset ? { version: core.program.version, file: asset.file, sizeBytes: asset.size, source: core.program.source, licence: core.program.licence } : null,
          installing: was.installing,
          ...(was.lastFailure ? { lastFailure: was.lastFailure } : {}),
        };
      });
      this.programs = programs;
      this.asked.clear();
      this.status = next;
      this.emit('change');
      // Now that the slicers are known: the printers that name no profiles get their maker's, where they are found.
      if (programs.size) void this.matchAll().catch(() => undefined);
    })();
    return this.located.then(() => this.state);
  }

  private set(core: SlicerCore, change: Partial<SlicerStatus>): void {
    this.status = { ...this.status, [core]: { ...(this.status[core] ?? NO_SLICER), ...change } };
  }

  /** A slicer by its id — refused, with where it comes from, when it is one no added add-on brings. */
  private core(id: SlicerCore): Core {
    const core = this.cores().find((c) => c.id === id);
    if (!core) throw new Error(`"${id}" is a slicer that comes with an add-on, which is not added on this computer. The person adds it in Settings → Add-ons (agents: list_addons, install_addon).`);
    return core;
  }

  /** Downloads and unpacks the pinned release of a slicer's program. Whoever calls it has the person's yes. */
  async install(id: SlicerCore = PRUSASLICER.id): Promise<SlicerState> {
    await (this.located ?? this.refresh());
    const core = this.core(id);
    if (this.status[id]?.available) return this.state;
    this.set(id, { installing: true, lastFailure: undefined });
    this.emit('change');
    try {
      await this.jobs.run({ key: `slicer.install:${id}`, label: `Installing ${core.name} ${core.program.version}`, place: 'build', cancellable: true, mode: 'queue' }, (job) => installSlicer(this.toolsDir, id, core.name, core.program, (share, detail) => job.progress(share, detail), job.signal));
      this.set(id, { installing: false });
    } catch (error) {
      this.set(id, { installing: false, ...(isJobAbort(error) ? {} : { lastFailure: (error as Error).message }) });
      this.emit('change');
      throw error;
    }
    return this.refresh();
  }

  private async need(id: SlicerCore = PRUSASLICER.id): Promise<SlicerProgram> {
    await (this.located ?? this.refresh());
    const core = this.core(id);
    const program = this.programs.get(id);
    const pkg = this.status[id]?.installable;
    if (!program) throw new Error(`${core.name} is not on this computer. Install it in Build → Workshop (a printer's Slicer tab), or with install_slicer${id === PRUSASLICER.id ? '' : ` core "${id}"`}${pkg ? `: ${pkg.file}, ${(pkg.sizeBytes / 1e6).toFixed(0)} MB from ${pkg.source}` : core.program.env ? ` — or point ${core.program.env} at its program` : ''}.`);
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
  async vendors(core: SlicerCore = PRUSASLICER.id): Promise<SlicerVendor[]> {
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
   * A print profile a material's setting names for a printer (brief 207): refused when the printer's slicer is here and
   * has no such print profile for its printer profile. While the slicer is not installed it cannot be checked, and is kept.
   */
  async checkPrintProfile(machine: Machine, name: string | undefined): Promise<void> {
    if (!name || !machine.slicer) return;
    const prints = await this.choices(machine.slicer).then((c) => c.prints.map((p) => p.name)).catch(() => undefined);
    if (prints && !prints.includes(name)) throw new Error(`"${name}" is not a print profile of "${machine.slicer.printer}". Print profiles: ${prints.slice(0, 40).join(', ')}.`);
  }

  /**
   * The maker's profiles of a printer, found by the studio itself: the model its name says, in the variant of its nozzle,
   * whose printer profile states the bed the machine has — so a likeness of names alone never decides. Then the 0.2 mm
   * print profile and, for each material, the filament profile most likely meant. Undefined when it is not sure.
   */
  async match(machine: Machine): Promise<SlicerSetup | undefined> {
    await (this.located ?? this.refresh());
    // PrusaSlicer first, as it was before there were others; a printer it has no profiles of is looked for in the next.
    for (const core of this.programs.keys()) {
      const found = await this.matchIn(core, machine).catch(() => undefined);
      if (found) return found;
    }
    return undefined;
  }

  private async matchIn(core: SlicerCore, machine: Machine): Promise<SlicerSetup | undefined> {
    const slicer = await this.need(core);
    const model = matchModel(machine, slicer.vendors());
    if (!model) return undefined;
    const pick = { ...(core !== PRUSASLICER.id ? { core } : {}), ...model };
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
    const have = [...this.programs.keys()];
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
    const plan = slicePlan(def, machine)!;
    // A material's setting may name a print profile of its own (a slower one for a flexible filament).
    const setup = machine.slicer && plan.printProfile ? { ...machine.slicer, print: plan.printProfile } : machine.slicer;
    if (setup && !plan.filament) throw new Error(`${machine.name} names no filament profile for ${made.material ?? 'a part without a material'}. Choose one in Build → Workshop → ${machine.name} → Slicer (agents: set_machine slicer.filaments).`);
    const features = def.solid.features;
    // A printer that names no profiles of its maker is sliced for all the same: a generic profile from its own numbers,
    // with the filament template PrusaSlicer has for the part's material.
    const filament = plan.filament ?? suggestFilament(made.material ?? '', this.prusa?.filamentTemplates() ?? []);
    if (!filament) throw new Error(`PrusaSlicer has no filament template for ${made.material ? `"${made.material}"` : 'a part without a material'}. Name the part's material as the plastic it is (PLA, PETG, ABS, ASA, TPU, PC, PA …) with set_making, or give ${machine.name} its maker's profiles (list_slicer_profiles).`);

    const id = sliceId(moduleId, machine.id);
    return this.jobs.run({ key: `slice:${id}`, label: `Slicing ${def.name} for ${machine.name}`, place: 'build', cancellable: true }, async (job) => {
      job.progress(0.02, 'Making the solid');
      const stl = await this.kernel.exportAs(features, this.solids.assetsFor(features), 'stl');
      job.check();
      const folder = opts.folder ?? join(this.solids.exportsDir, 'gcode');
      mkdirSync(folder, { recursive: true });
      const partTag = createHash('sha256').update(moduleId).digest('hex').slice(0, 12);
      const out = join(folder, `${slug(def.name).slice(0, 80)}--${machine.id}--${partTag}.gcode`);
      mkdirSync(this.workDir, { recursive: true });
      const work = mkdtempSync(join(this.workDir, 'slice-'));
      const staged = join(folder, `.${basename(work)}.gcode`);
      try {
        const model = join(work, 'part.stl');
        // Turned as the part says it lies on the bed: the slicer is not asked to turn anything.
        writeFileSync(model, stlOnBed(stl, made.print?.down));
        const generic = { name: machine.name, size: machine.size, nozzle_mm: machine.nozzle_mm, firmware: machine.firmware, start_gcode: machine.start_gcode, end_gcode: machine.end_gcode };
        // A failed or interrupted slice cannot replace the previous file.
        const sliced = await slicer.slice({ setup: setup ?? generic, filament, stl: model, out: staged, ...(plan.print ? { print: plan.print } : {}), ...(plan.compensation ? { compensation: plan.compensation } : {}), ...(plan.filament_settings ? { filament_settings: plan.filament_settings } : {}), ...(plan.plate ? { plate: plan.plate } : {}), signal: job.signal, onProgress: (share, text) => job.progress(0.05 + share * 0.95, text) });
        job.check();
        if (!existsSync(staged)) throw new Error(`${slicerName(core)} said it sliced ${def.name} and wrote no file.`);
        const summary = sliceSummary(ends(staged));
        renameSync(staged, out);
        const result: SliceResult = { moduleId, machine: machine.id, printer: setup?.printer ?? `Generic profile of ${machine.name}`, print: setup?.print ?? 'PrusaSlicer\'s defaults', filament, path: out, at: new Date().toISOString(), key: plan.key, options: sliced.options ?? [], warnings: sliced.warnings, ...(setup ? {} : { generic: true }), ...(core !== PRUSASLICER.id ? { core } : {}), ...(sliced.plate ? { plate: sliced.plate } : {}), ...(made.material ? { material: made.material } : {}), ...summary };
        this.results.delete(id);
        this.results.set(id, result);
        this.emit('change');
        return result;
      } finally {
        rmSync(staged, { force: true });
        rmSync(work, { recursive: true, force: true });
      }
    });
  }

  /** The slice of a part for a printer, when there is one of the part as it is now: what may be sent to that printer. */
  currentResult(moduleId: string, machine: Machine): SliceResult | undefined {
    const result = this.results.get(sliceId(moduleId, machine.id));
    const def = this.store.lookup(moduleId);
    return result && def && slicePlan(def, machine)?.key === result.key ? result : undefined;
  }
}
