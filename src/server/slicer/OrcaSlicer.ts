import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { orcaBedType, orcaChoices, orcaPrinters, readOrcaVendor, type OrcaVendorFile } from '@core/orcaProfiles';
import { orcaSettings, type SlicerChoices, type SlicerPrinter, type SlicerVendor } from '@core/slicing';
import { runProcess } from '../firmware/process';
import type { LocatedSlicer } from './SlicerLocator';
import type { Pick3, SliceJob, SlicerProgram } from './program';

/** The vendor file every other vendor's filaments may inherit from: it is installed beside each of them. */
const LIBRARY = 'OrcaFilamentLibrary';

/** What OrcaSlicer's exit codes mean, for the ones a slice of one part can end with (libslic3r/Utils.hpp). */
const REFUSED: Record<number, string> = {
  [-5]: 'it could not read one of the profiles',
  [-17]: 'the print profile does not go with the printer profile',
  [-51]: 'the settings do not go together',
  [-61]: 'the filament does not go with the bed type',
  [-100]: 'slicing failed',
  [-101]: 'the paths of the G-code run into each other',
  [-102]: 'the G-code reaches outside the printable area',
};
/** No object fully inside the print volume; an object partly outside it. */
const OUTSIDE = [-50, -52];
/** The filament is not printed on the bed plate named. */
const WRONG_PLATE = -61;
/**
 * The bed plates OrcaSlicer knows, in the order they are tried: its command line starts from "Cool Plate", which
 * a filament that wants a hot bed (PETG) refuses, so a plate is always named — the one the printer profile says
 * the printer comes with, else the textured PEI plate most printers ship with, then the next one the filament takes.
 */
const PLATES = ['Textured PEI Plate', 'High Temp Plate', 'Cool Plate', 'Engineering Plate'];

/** What it writes before a message: the function it comes from. */
const said = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/^Slic3r::\S+(\([^)]*\))?(::\S+)*:\s*/, '').trim())
    .filter((line) => line && !/found error, exit$/.test(line) && !/^Error: Not precalculated Placeable areas/.test(line));

/**
 * OrcaSlicer's program (brief 185): the second slicer, for the printers PrusaSlicer has no profiles of. Which
 * printers and profiles there are is read from its own vendor files (core/orcaProfiles.ts). To slice, Robot Studio
 * prepares a data folder of its own in which the vendor is installed — the files as the slicer ships them — and
 * writes three presets of its own there that inherit the chosen system presets by name, the part's settings laid
 * over the process: that is how its command line resolves a system preset in a release build. The person's own
 * OrcaSlicer settings are never read or changed. The only file that starts the program.
 */
export class OrcaSlicer implements SlicerProgram {
  private vendorList?: SlicerVendor[];
  private readonly files = new Map<string, OrcaVendorFile>();
  /** One slice at a time: each run reads every preset of the data folder, and the next one's must not come and go under it. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(readonly located: LocatedSlicer, private readonly workDir: string) {}

  private path(vendor: string): string {
    return join(this.located.profilesDir, `${vendor}.opc`);
  }

  vendors(): SlicerVendor[] {
    this.vendorList ??= readdirSync(this.located.profilesDir)
      .filter((file) => file.endsWith('.opc') && file !== `${LIBRARY}.opc`)
      .flatMap((file) => {
        try {
          const vendor = readOrcaVendor(file.slice(0, -4), readFileSync(join(this.located.profilesDir, file)), { presets: false });
          return vendor.models.length ? [{ id: vendor.id, name: vendor.name, models: vendor.models }] : [];
        } catch {
          // A vendor file this reader cannot read is a vendor it does not offer; the others are still there.
          return [];
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return this.vendorList;
  }

  /** A vendor's whole profile file, read once. */
  private file(vendor: string): OrcaVendorFile {
    const known = this.files.get(vendor);
    if (known) return known;
    if (!/^[A-Za-z0-9][A-Za-z0-9 ._+-]*$/.test(vendor) || !existsSync(this.path(vendor))) throw new Error(`OrcaSlicer ${this.located.version} has no profiles of a vendor "${vendor}". Vendors: ${this.vendors().map((v) => v.id).join(', ')}.`);
    const file = readOrcaVendor(vendor, readFileSync(this.path(vendor)));
    this.files.set(vendor, file);
    return file;
  }

  private checked(pick: Pick3): OrcaVendorFile {
    const file = this.file(pick.vendor);
    const model = file.models.find((m) => m.id === pick.model);
    if (!model) throw new Error(`${file.name} has no printer model "${pick.model}" in OrcaSlicer ${this.located.version}. Models: ${file.models.map((m) => m.id).join(', ')}.`);
    if (!model.variants.includes(pick.variant)) throw new Error(`${model.name} has no variant "${pick.variant}". Variants (nozzles): ${model.variants.join(', ')}.`);
    return file;
  }

  async printers(pick: Pick3): Promise<SlicerPrinter[]> {
    return orcaPrinters(this.checked(pick), pick.model, pick.variant);
  }

  async choices(pick: Pick3 & { printer: string }): Promise<SlicerChoices> {
    return orcaChoices(this.checked(pick), pick.vendor === LIBRARY || !existsSync(this.path(LIBRARY)) ? undefined : this.file(LIBRARY), pick.printer);
  }

  /** A data folder of the slicer in which this vendor is installed, with the filament library its presets may inherit. */
  private dataDir(vendor: string): string {
    const dir = join(this.workDir, 'orca', vendor);
    mkdirSync(join(dir, 'system'), { recursive: true });
    for (const name of [vendor, LIBRARY]) {
      const [source, target] = [this.path(name), join(dir, 'system', `${name}.opc`)];
      // The file as this slicer ships it: copied again when another version of the slicer brings another.
      if (existsSync(source) && (!existsSync(target) || statSync(target).size !== statSync(source).size)) copyFileSync(source, target);
    }
    return dir;
  }

  slice(job: SliceJob): Promise<{ warnings: string[]; plate?: string }> {
    const run = this.queue.then(() => this.sliceNow(job));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async sliceNow(job: SliceJob): Promise<{ warnings: string[]; plate: string }> {
    const setup = job.setup;
    if (!('vendor' in setup)) throw new Error('OrcaSlicer slices a printer with its maker\'s profiles; a generic profile is PrusaSlicer\'s.');
    const data = this.dataDir(setup.vendor);
    const token = randomBytes(4).toString('hex');
    const version = /^\d+\.\d+\.\d+$/.test(this.located.version) ? `${this.located.version}.0` : this.located.version;
    // Three presets of our own that inherit the system ones by name: the slicer resolves a preset of the data folder's
    // own, and nothing else, against the vendor installed there. The part's settings lie over the process.
    const preset = (kind: 'machine' | 'process' | 'filament', parent: string, own: Record<string, string> = {}): string => {
      const name = `Robot Studio ${token} ${kind}`;
      const dir = join(data, 'user', 'default', kind);
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${name}.json`);
      writeFileSync(file, JSON.stringify({ type: kind, name, from: 'User', inherits: parent, version, ...own }));
      return file;
    };
    const out = join(dirname(job.stl), `orca-${token}`);
    mkdirSync(out, { recursive: true });
    const presets = [preset('machine', setup.printer), preset('process', setup.print, orcaSettings(job.options)), preset('filament', job.filament)];
    try {
      const attempt = (plate: string, turning: boolean) =>
        runProcess(this.located.exe, ['--datadir', data, '--slice', '0', '--curr-bed-type', plate, ...(turning ? ['--allow-rotations'] : []), '--load-settings', `${presets[0]};${presets[1]}`, '--load-filaments', presets[2], '--outputdir', out, job.stl], { timeoutMs: 45 * 60_000, signal: job.signal });
      job.onProgress?.(0.1, 'OrcaSlicer is slicing');
      // Windows gives the exit code without its sign.
      const code = (n: number | null) => (n !== null && n > 0x7fffffff ? n - 0x100000000 : n);
      // The plate said to be on the printer is the one sliced for; not said, the profile's own and then the next the filament takes.
      const own = orcaBedType(this.file(setup.vendor), setup.printer);
      const plates = job.plate ? [job.plate] : [...new Set([...(own ? [own] : []), ...PLATES])];
      let [plate, turning] = [plates[0], false];
      let r = await attempt(plate, turning);
      for (let i = 1; !job.signal?.aborted; ) {
        const ended = code(r.code) ?? 0;
        // It lays the part on the bed as it is; one that only fits turned about the vertical is tried once more, turned.
        if (OUTSIDE.includes(ended) && !turning) turning = true;
        // A filament that is not printed on this plate is sliced for the next one it takes.
        else if (ended === WRONG_PLATE && i < plates.length) plate = plates[i++];
        else break;
        r = await attempt(plate, turning);
      }
      if (job.signal?.aborted) throw job.signal.reason instanceof Error ? job.signal.reason : new Error('Slicing was stopped.');
      const gcode = join(out, 'plate_1.gcode');
      const ended = code(r.code);
      if (r.timedOut || ended !== 0 || !existsSync(gcode)) {
        const why = said(r.stderr).join(' ') || REFUSED[ended ?? 0] || `it ended with ${ended} and wrote no file`;
        const wrongPlate = ended === WRONG_PLATE && job.plate ? `"${job.filament}" is not printed on the ${job.plate}, which is the plate this printer is said to carry. Put another plate on the printer and say so in its Slicer settings (agents: set_machine plate), or choose a filament profile that takes this one.` : undefined;
        throw new Error(r.timedOut ? 'OrcaSlicer did not finish within 45 minutes.' : OUTSIDE.includes(ended ?? 0) ? `It does not fit the print volume of "${setup.printer}" as it is turned onto the bed.` : wrongPlate ?? `OrcaSlicer refused it: ${why}`);
      }
      copyFileSync(gcode, job.out);
      return { warnings: said(r.stderr), plate };
    } finally {
      for (const file of presets) rmSync(file, { force: true });
      rmSync(out, { recursive: true, force: true });
    }
  }
}
