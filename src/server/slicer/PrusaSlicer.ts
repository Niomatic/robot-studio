import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { appConfig, flatPreset, genericConfig, presetNames, progressOf, vendorOf, type GenericPrinter, type SlicerChoices, type SlicerPrinter, type SlicerSetup, type SlicerVendor } from '@core/slicing';
import { runProcess } from '../firmware/process';
import type { LocatedSlicer } from './SlicerLocator';

type Pick3 = Pick<SlicerSetup, 'vendor' | 'model' | 'variant'>;

export interface SliceJob {
  /** The printer's own profiles in PrusaSlicer — or, for a printer without them, the printer itself: a generic profile is made of it. */
  setup: SlicerSetup | GenericPrinter;
  /** A filament profile that goes with those profiles; for a generic profile, one of PrusaSlicer's filament templates. */
  filament: string;
  /** The part, already turned onto the bed. */
  stl: string;
  /** The G-code file to write. */
  out: string;
  /** What the part's own settings and the printer's calibration lay over the profiles. */
  options: string[];
  onProgress?: (share: number, text: string) => void;
  signal?: AbortSignal;
}

/** What PrusaSlicer writes before a message on its error stream: a time stamp, a thread and a level. */
const LOG_PREFIX = /^\[[^\]]*\]\s*\[[^\]]*\]\s*\[(\w+)\]\s*/;
const plain = (text: string): string[] => text.split(/\r?\n/).map((line) => line.replace(LOG_PREFIX, '').trim()).filter(Boolean);

/**
 * PrusaSlicer's console program (brief 174). Which profiles there are, which go together and what a profile holds
 * is asked of the slicer itself: Robot Studio prepares a data folder in which one printer model is installed — the
 * vendor's bundle as the slicer ships it — and names profiles in it. The only file that starts the program.
 */
export class PrusaSlicer {
  private vendorList?: SlicerVendor[];
  private templates?: string;

  constructor(readonly located: LocatedSlicer, private readonly workDir: string) {}

  /** Every maker whose printers the slicer has profiles for, with their printer models. */
  vendors(): SlicerVendor[] {
    this.vendorList ??= readdirSync(this.located.profilesDir)
      .filter((file) => file.endsWith('.ini'))
      .map((file) => vendorOf(file.slice(0, -4), readFileSync(join(this.located.profilesDir, file), 'utf8')))
      .filter((vendor) => vendor.models.length)
      .sort((a, b) => a.name.localeCompare(b.name));
    return this.vendorList;
  }

  /** PrusaSlicer's filament templates: profiles of a material for any printer, which a generic profile takes. */
  private templateBundle(): string {
    this.templates ??= existsSync(join(this.located.profilesDir, 'Templates.ini')) ? readFileSync(join(this.located.profilesDir, 'Templates.ini'), 'utf8') : '';
    return this.templates;
  }

  filamentTemplates(): string[] {
    return presetNames(this.templateBundle(), 'filament');
  }

  /** A data folder of the slicer in which this one printer model is installed. */
  private dataDir(pick: Pick3): string {
    const vendor = this.vendors().find((v) => v.id === pick.vendor);
    if (!vendor) throw new Error(`PrusaSlicer ${this.located.version} has no profiles of a vendor "${pick.vendor}". Vendors: ${this.vendors().map((v) => v.id).join(', ')}.`);
    const model = vendor.models.find((m) => m.id === pick.model);
    if (!model) throw new Error(`${vendor.name} has no printer model "${pick.model}" in PrusaSlicer ${this.located.version}. Models: ${vendor.models.map((m) => `${m.id} (${m.name})`).join(', ')}.`);
    if (!model.variants.includes(pick.variant)) throw new Error(`${model.name} has no variant "${pick.variant}". Variants (nozzles): ${model.variants.join(', ')}.`);
    const dir = join(this.workDir, 'profiles', `${pick.vendor}~${pick.model}~${pick.variant}`);
    const bundle = join(dir, 'vendor', `${pick.vendor}.ini`);
    const source = join(this.located.profilesDir, `${pick.vendor}.ini`);
    // The bundle as this slicer ships it: copied again when another version of the slicer brings another.
    if (!existsSync(bundle) || statSync(bundle).size !== statSync(source).size) {
      mkdirSync(join(dir, 'vendor'), { recursive: true });
      copyFileSync(source, bundle);
    }
    const config = join(dir, 'PrusaSlicer.ini');
    if (!existsSync(config) || readFileSync(config, 'utf8') !== appConfig(pick)) writeFileSync(config, appConfig(pick));
    return dir;
  }

  private async query(args: string[]): Promise<any> {
    const r = await runProcess(this.located.exe, args, { timeoutMs: 120_000 });
    try {
      return JSON.parse(r.stdout);
    } catch {
      throw new Error(`PrusaSlicer did not answer: ${plain(r.stderr).join(' ') || plain(r.stdout).join(' ') || `it ended with ${r.code}`}`);
    }
  }

  /** The printer profiles of a model and variant, each with the bed it says the printer has. */
  async printers(pick: Pick3): Promise<SlicerPrinter[]> {
    const answer = await this.query(['--query-printer-models', '--datadir', this.dataDir(pick)]);
    const profiles = (answer?.printer_models ?? []).flatMap((m: any) => (m.variants ?? []).flatMap((v: any) => v.printer_profiles ?? []));
    return profiles.map((p: any): SlicerPrinter => ({
      name: String(p.name),
      ...(Number(p.bed?.width) > 0 && Number(p.bed?.height) > 0 ? { bed_mm: [Number(p.bed.width), Number(p.bed.height)] as [number, number] } : {}),
      ...(Number(p.bed?.max_print_height) > 0 ? { height_mm: Number(p.bed.max_print_height) } : {}),
    }));
  }

  /** The print profiles that go with a printer profile, each with the filament profiles it may be used with. */
  async choices(pick: Pick3 & { printer: string }): Promise<SlicerChoices> {
    const answer = await this.query(['--query-print-filament-profiles', '--printer-profile', pick.printer, '--datadir', this.dataDir(pick)]);
    return { prints: (answer?.print_profiles ?? []).map((p: any) => ({ name: String(p.name), filaments: (p.filament_profiles ?? []).map(String) })) };
  }

  /** Slices one part into G-code. Resolves with what the slicer warned of; rejects with what it refused. */
  async slice(job: SliceJob): Promise<{ warnings: string[] }> {
    let args: string[];
    let where: string;
    if ('vendor' in job.setup) {
      args = ['--export-gcode', '--datadir', this.dataDir(job.setup), '--printer-profile', job.setup.printer, '--print-profile', job.setup.print, '--material-profile', job.filament];
      where = `"${job.setup.printer}"`;
    } else {
      // No profile of its maker: a flat configuration from the printer's own numbers and a filament template.
      const filament = flatPreset(this.templateBundle(), 'filament', job.filament);
      if (!filament) throw new Error(`PrusaSlicer has no filament template "${job.filament}".`);
      const config = join(dirname(job.stl), 'generic.ini');
      writeFileSync(config, genericConfig(job.setup, filament));
      // An empty data folder of our own: the person's own PrusaSlicer settings are never read or changed.
      const data = join(this.workDir, 'profiles', 'generic');
      mkdirSync(data, { recursive: true });
      args = ['--export-gcode', '--datadir', data, '--load', config];
      where = `${job.setup.name} (${job.setup.size.join(' × ')} mm)`;
    }
    // Plain G-code: its last lines say the time and the filament, which a binary file keeps elsewhere.
    args.push('--no-binary-gcode', ...job.options, '--output', job.out, job.stl);
    let pending = '';
    const r = await runProcess(this.located.exe, args, {
      timeoutMs: 45 * 60_000,
      signal: job.signal,
      onOutput: (text) => {
        const lines = (pending + text).split(/\r?\n/);
        pending = lines.pop() ?? '';
        for (const line of lines) {
          const at = progressOf(line);
          if (at) job.onProgress?.(at.share, at.text);
        }
      },
    });
    if (job.signal?.aborted) throw job.signal.reason instanceof Error ? job.signal.reason : new Error('Slicing was stopped.');
    const said = plain(r.stderr);
    // The slicer ends with 0 also when it wrote nothing (a part outside the print volume): the file decides.
    if (r.timedOut || !r.stdout.includes('Slicing result exported to') || !existsSync(job.out)) {
      const outside = said.some((line) => /outside of the print volume/i.test(line));
      throw new Error(r.timedOut ? 'PrusaSlicer did not finish within 45 minutes.' : outside ? `It does not fit the print volume of ${where} as it is turned onto the bed.` : `PrusaSlicer refused it: ${said.join(' ') || `it ended with ${r.code} and wrote no file`}`);
    }
    return { warnings: said };
  }
}
