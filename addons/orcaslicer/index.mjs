// OrcaSlicer as a slicer of Robot Studio: an add-on (host contract 2).
//
// For the printers PrusaSlicer has no profiles of. Which printers and profiles there are is read from OrcaSlicer's
// own vendor files (profiles.mjs). To slice, a data folder of the studio's own is prepared in which the vendor is
// installed — the files as the slicer ships them — and three presets are written there that inherit the chosen
// system presets by name, the part's settings laid over the process: that is how its command line resolves a
// system preset in a release build. The person's own OrcaSlicer settings are never read or changed.
//
// OrcaSlicer itself is a program of its own (AGPL-3.0): this add-on only runs it. The studio installs its pinned
// release, which the manifest names, when the person asks for it.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { bedType, choices, filamentValues, printers, readVendor } from './profiles.mjs';

/** The vendor file every other vendor's filaments may inherit from: it is installed beside each of them. */
const LIBRARY = 'OrcaFilamentLibrary';

/** What OrcaSlicer's exit codes mean, for the ones a slice of one part can end with (libslic3r/Utils.hpp). */
const REFUSED = {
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
 * The bed plates in the order they are tried when nobody said which is on the printer: the command line starts
 * from "Cool Plate", which a filament that wants a hot bed (PETG) refuses, so a plate is always named — the one the
 * printer profile says the printer comes with, else the textured PEI plate most printers ship with, then the next
 * one the filament takes.
 */
const PLATES = ['Textured PEI Plate', 'High Temp Plate', 'Cool Plate', 'Engineering Plate'];

/** The bed's temperature on each plate, as a filament profile holds it; 0 there means the filament is not printed on that plate. */
const PLATE_TEMP = {
  'Cool Plate': 'cool_plate_temp',
  'Engineering Plate': 'eng_plate_temp',
  'High Temp Plate': 'hot_plate_temp',
  'Textured PEI Plate': 'textured_plate_temp',
  'Textured Cool Plate': 'textured_cool_plate_temp',
  'Supertack Plate': 'supertack_plate_temp',
};

/** What it writes before a message: the function it comes from. */
const said = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/^Slic3r::\S+(\([^)]*\))?(::\S+)*:\s*/, '').trim())
    .filter((line) => line && !/found error, exit$/.test(line) && !/^Error: Not precalculated Placeable areas/.test(line));

/** Runs a program without a shell, collecting its output. Never rejects. */
function run(file, args, { timeoutMs, signal }) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let child;
    try {
      child = spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ code: null, stdout, stderr: e.message, timedOut });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    const stop = () => child.kill();
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
    child.stdout.on('data', (d) => (stdout += d.toString('utf8')));
    child.stderr.on('data', (d) => (stderr += d.toString('utf8')));
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: stderr || e.message, timedOut });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

/**
 * A part's own print settings and its printer's calibration as OrcaSlicer's settings, each as "key=value", laid
 * over its process profile. A setting the part leaves out is the profile's. The infill patterns a part may name
 * are OrcaSlicer's words too. `compensation` is a number for holes and one for outsides, each per side.
 * @param {{ layer_mm?: number, walls?: number, infill?: number, pattern?: string, supports?: string, brim_mm?: number } | undefined} print
 * @param {{ hole_mm?: number, contour_mm?: number } | undefined} [compensation]
 */
export function options(print, compensation) {
  const out = [];
  const set = (key, value) => out.push(`${key}=${value}`);
  if (print?.layer_mm !== undefined) set('layer_height', print.layer_mm);
  if (print?.walls !== undefined) set('wall_loops', print.walls);
  if (print?.infill !== undefined) set('sparse_infill_density', `${Math.round(print.infill * 100)}%`);
  // A part printed solid is filled in straight lines.
  if (print?.infill !== undefined && print.infill >= 1) set('sparse_infill_pattern', 'rectilinear');
  else if (print?.pattern) set('sparse_infill_pattern', print.pattern);
  if (print?.supports === 'none') set('enable_support', 0);
  if (print?.supports === 'bed' || print?.supports === 'everywhere') {
    set('enable_support', 1);
    set('support_on_build_plate_only', print.supports === 'bed' ? 1 : 0);
  }
  if (print?.brim_mm !== undefined) {
    // A width of the part's own: OrcaSlicer's "auto" brim would choose another.
    set('brim_type', print.brim_mm > 0 ? 'outer_only' : 'no_brim');
    set('brim_width', print.brim_mm);
  }
  if (compensation?.hole_mm) set('xy_hole_compensation', compensation.hole_mm);
  if (compensation?.contour_mm) set('xy_contour_compensation', compensation.contour_mm);
  return out;
}

/**
 * The printer's own setting for the part's material (temperatures, flow, fan, retraction) as OrcaSlicer's filament
 * settings, each as "key=value", laid over the filament profile. The bed's temperature is set for the plate the part is
 * sliced for, and only where the profile prints on that plate (`printedOn`): a plate it refuses stays refused.
 * @param {{ nozzle_c?: number, first_layer_c?: number, bed_c?: number, flow?: number, fan_pct?: number, max_flow_mm3s?: number, retract_mm?: number } | undefined} f
 * @param {string} [plate]
 */
export function filamentOptions(f, plate, printedOn = true) {
  const out = [];
  const set = (key, value) => out.push(`${key}=${value}`);
  if (f?.nozzle_c !== undefined) set('nozzle_temperature', f.nozzle_c);
  if (f?.first_layer_c !== undefined || f?.nozzle_c !== undefined) set('nozzle_temperature_initial_layer', f.first_layer_c ?? f.nozzle_c);
  const bed = plate ? PLATE_TEMP[plate] : undefined;
  // 0 would say "not printed on this plate": an unheated bed is the profile's to say.
  if (f?.bed_c && bed && printedOn) {
    set(bed, f.bed_c);
    set(`${bed}_initial_layer`, f.bed_c);
  }
  if (f?.flow !== undefined) set('filament_flow_ratio', f.flow);
  // The fan at that speed throughout, once it is on: its least and most the same.
  if (f?.fan_pct !== undefined) {
    set('fan_min_speed', f.fan_pct);
    set('fan_max_speed', f.fan_pct);
  }
  if (f?.max_flow_mm3s !== undefined) set('filament_max_volumetric_speed', f.max_flow_mm3s);
  if (f?.retract_mm !== undefined) set('filament_retraction_length', f.retract_mm);
  return out;
}

/** "key=value" options as a filament preset's own values: each a list of one, as OrcaSlicer writes a filament's options. */
const filamentOwn = (list) => Object.fromEntries(list.map((option) => [option.slice(0, option.indexOf('=')), [option.slice(option.indexOf('=') + 1)]]));

/** "key=value" options as the settings they are. */
export const settings = (list) => Object.fromEntries(list.map((option) => [option.slice(0, option.indexOf('=')), option.slice(option.indexOf('=') + 1)]));

const profilesOf = (exe) => join(dirname(exe), 'resources', 'profiles');

/**
 * The version the program at `exe` says it is; undefined when it is not OrcaSlicer. It has no console of its own —
 * its help would open one — so it is asked to do nothing ("--info" of no file) and to keep a log, whose first
 * line says it.
 */
export async function version(exe, tmp) {
  if (!existsSync(profilesOf(exe))) return undefined;
  const log = join(tmp, `orca-${process.pid}-${Date.now().toString(36)}.log`);
  try {
    await run(exe, ['--debug', '3', '--logfile', log, '--info'], { timeoutMs: 30_000 });
    return existsSync(log) ? /Current OrcaSlicer Version (\d+\.\d+\.\d+\S*)/.exec(readFileSync(log, 'utf8'))?.[1] : undefined;
  } finally {
    rmSync(log, { force: true });
  }
}

/** OrcaSlicer's program, ready to be asked. The only code that starts it. */
class Engine {
  /**
   * @param {{ exe: string, version: string }} program
   * @param {string} work a folder of the studio's this add-on may keep its own files in
   */
  constructor(program, work) {
    this.program = program;
    this.work = work;
    this.profiles = profilesOf(program.exe);
    this.files = new Map();
    /** One slice at a time: each run reads every preset of the data folder, and the next one's must not come and go under it. */
    this.queue = Promise.resolve();
  }

  path(vendor) {
    return join(this.profiles, `${vendor}.opc`);
  }

  /** Every maker whose printers it has profiles for, with their printer models and nozzle variants. */
  vendors() {
    this.vendorList ??= readdirSync(this.profiles)
      .filter((file) => file.endsWith('.opc') && file !== `${LIBRARY}.opc`)
      .flatMap((file) => {
        try {
          const vendor = readVendor(file.slice(0, -4), readFileSync(join(this.profiles, file)), { presets: false });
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
  file(vendor) {
    const known = this.files.get(vendor);
    if (known) return known;
    if (!/^[A-Za-z0-9][A-Za-z0-9 ._+-]*$/.test(vendor) || !existsSync(this.path(vendor))) throw new Error(`OrcaSlicer ${this.program.version} has no profiles of a vendor "${vendor}". Vendors: ${this.vendors().map((v) => v.id).join(', ')}.`);
    const file = readVendor(vendor, readFileSync(this.path(vendor)));
    this.files.set(vendor, file);
    return file;
  }

  checked(pick) {
    const file = this.file(pick.vendor);
    const model = file.models.find((m) => m.id === pick.model);
    if (!model) throw new Error(`${file.name} has no printer model "${pick.model}" in OrcaSlicer ${this.program.version}. Models: ${file.models.map((m) => m.id).join(', ')}.`);
    if (!model.variants.includes(pick.variant)) throw new Error(`${model.name} has no variant "${pick.variant}". Variants (nozzles): ${model.variants.join(', ')}.`);
    return file;
  }

  /** The printer profiles of a model and variant, each with the bed it says the printer has. */
  async printers(pick) {
    return printers(this.checked(pick), pick.model, pick.variant);
  }

  /** The print profiles that go with a printer profile, each with the filament profiles it may be used with. */
  async choices(pick) {
    return choices(this.checked(pick), pick.vendor === LIBRARY || !existsSync(this.path(LIBRARY)) ? undefined : this.file(LIBRARY), pick.printer);
  }

  /** A data folder of the slicer in which this vendor is installed, with the filament library its presets may inherit. */
  dataDir(vendor) {
    const dir = join(this.work, vendor);
    mkdirSync(join(dir, 'system'), { recursive: true });
    for (const name of [vendor, LIBRARY]) {
      const [source, target] = [this.path(name), join(dir, 'system', `${name}.opc`)];
      // The file as this slicer ships it: copied again when another version of the slicer brings another.
      if (existsSync(source) && (!existsSync(target) || statSync(target).size !== statSync(source).size)) copyFileSync(source, target);
    }
    return dir;
  }

  /** Slices one part into G-code. Resolves with what it warned of, the bed plate the file is for and the settings laid over the profiles. */
  slice(job) {
    const next = this.queue.then(() => this.sliceNow(job));
    this.queue = next.catch(() => undefined);
    return next;
  }

  async sliceNow(job) {
    const setup = job.setup;
    if (!setup || !('vendor' in setup)) throw new Error('OrcaSlicer slices a printer with its maker\'s profiles; a generic profile is PrusaSlicer\'s.');
    const data = this.dataDir(setup.vendor);
    const token = randomBytes(4).toString('hex');
    const release = /^\d+\.\d+\.\d+$/.test(this.program.version) ? `${this.program.version}.0` : this.program.version;
    const laid = options(job.print, job.compensation);
    // Three presets of our own that inherit the system ones by name: the slicer resolves a preset of the data folder's
    // own, and nothing else, against the vendor installed there. The part's settings lie over the process.
    const preset = (kind, parent, own = {}) => {
      const name = `Robot Studio ${token} ${kind}`;
      const dir = join(data, 'user', 'default', kind);
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${name}.json`);
      writeFileSync(file, JSON.stringify({ type: kind, name, from: 'User', inherits: parent, version: release, ...own }));
      return file;
    };
    const out = join(dirname(job.stl), `orca-${token}`);
    mkdirSync(out, { recursive: true });
    // Whether the filament profile is printed on a plate: its bed temperature there is not 0.
    const values = job.filament_settings ? filamentValues(this.file(setup.vendor), setup.vendor === LIBRARY || !existsSync(this.path(LIBRARY)) ? undefined : this.file(LIBRARY), job.filament) : {};
    const printedOn = (plate) => {
      const held = values[PLATE_TEMP[plate]];
      return held === undefined || Number(Array.isArray(held) ? held[0] : held) > 0;
    };
    const filamentLaid = (plate) => filamentOptions(job.filament_settings, plate, printedOn(plate));
    const presets = [preset('machine', setup.printer), preset('process', setup.print, settings(laid)), preset('filament', job.filament)];
    try {
      // The filament preset is written for the plate each attempt is for: the bed's temperature is that plate's.
      const attempt = (plate, turning) =>
        (preset('filament', job.filament, filamentOwn(filamentLaid(plate))),
        run(this.program.exe, ['--datadir', data, '--slice', '0', '--curr-bed-type', plate, ...(turning ? ['--allow-rotations'] : []), '--load-settings', `${presets[0]};${presets[1]}`, '--load-filaments', presets[2], '--outputdir', out, job.stl], { timeoutMs: 45 * 60_000, signal: job.signal }));
      job.onProgress?.(0.1, 'OrcaSlicer is slicing');
      // Windows gives the exit code without its sign.
      const code = (n) => (n !== null && n > 0x7fffffff ? n - 0x100000000 : n);
      // The plate said to be on the printer is the one sliced for; not said, the profile's own and then the next the filament takes.
      const own = bedType(this.file(setup.vendor), setup.printer);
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
      return { warnings: said(r.stderr), plate, options: [...laid, ...filamentLaid(plate)] };
    } finally {
      for (const file of presets) rmSync(file, { force: true });
      rmSync(out, { recursive: true, force: true });
    }
  }
}

/** The slicer "orcaslicer" as Robot Studio drives it. */
export function createDriver() {
  return { id: 'orcaslicer', version, open: (program, work) => new Engine(program, work) };
}

/** What Robot Studio calls once, when the add-on is loaded. */
export function activate(host) {
  host.slicer(createDriver());
}
