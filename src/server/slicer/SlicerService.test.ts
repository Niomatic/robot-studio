import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OWN_SOURCE } from '@core/addons';
import { slicePlan } from '@core/build';
import { parseGcode } from '@core/gcode';
import { AddonService } from '../addons/AddonService';
import { localCompute } from '../compute/ComputeApi';
import { GcodeService } from '../gcode/GcodeService';
import { Jobs } from '../jobs/Jobs';
import { localKernel } from '../kernel/Kernel';
import { PrinterService } from '../printer/PrinterService';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { WorkshopService } from '../workshop/WorkshopService';
import { SlicerService } from './SlicerService';

/**
 * Slicing through the real PrusaSlicer, where one is given (ROBOT_STUDIO_PRUSASLICER names its console program):
 * its profiles asked of it, a part sliced as it is turned onto the bed, what it refuses. Without one, what the
 * service says while the slicer is not there. And a slicer an add-on brings — OrcaSlicer, the project's own add-on
 * (addons/orcaslicer), added here as a person adds it — through the same service: no part of it before its add-on
 * is added, the real program where one is given (ROBOT_STUDIO_ORCASLICER), and gone again with its add-on.
 */

const exe = process.env.ROBOT_STUDIO_PRUSASLICER;
/** The real OrcaSlicer, where one is given: its program. */
const orca = process.env.ROBOT_STUDIO_ORCASLICER;
const MK4S = { vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', printer: 'Original Prusa MK4S 0.4 nozzle', print: '0.20mm STRUCTURAL @MK4S 0.4', filaments: { PETG: 'Generic PETG @MK4S' } };

let dataDir: string;
let store: ProjectStore;
let workshop: WorkshopService;
let slicer: SlicerService;
let addons: AddonService;

/** A printed bar 60 × 20 × 8 mm, its length along X. */
const bar = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: id.replace('t.', 'Test '),
  category: 'custom',
  description: 'A bar for the slicer test.',
  manufacturing: { process: '3d-print', material: 'PETG', steps: [{ op: 'print' }], ...extra },
  solid: { features: [{ op: 'box', size: [60, 20, 8] }] },
});

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-slicer-'));
  store = new ProjectStore(dataDir);
  const solids = new SolidService(store, localKernel, dataDir);
  workshop = new WorkshopService(dataDir, localKernel, solids.exportsDir);
  const jobs = new Jobs();
  // The add-ons of the project's own folder: none is added yet.
  addons = new AddonService(dataDir, jobs, join(process.cwd(), 'addons'));
  slicer = new SlicerService(store, localKernel, solids, workshop, jobs, dataDir, () => addons.slicerDrivers(), () => addons.start());
  for (const module of [bar('t.bar', { print: { down: '-z', layer_mm: 0.2, walls: 3, infill: 0.2 } }), bar('t.upright', { print: { down: '-x', layer_mm: 0.2 } }), { ...bar('t.huge', { print: { down: '-z' } }), solid: { features: [{ op: 'box', size: [400, 300, 5] }] } }])
    await solids.defineModule(module, 'test');
}, 120_000);
afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe.skipIf(!!exe)('without PrusaSlicer on this computer', () => {
  it('says so, with what installing it would fetch, and slices nothing', async () => {
    const state = await slicer.current();
    expect(state.cores.prusaslicer.available).toBe(false);
    if (process.platform === 'win32' && process.arch === 'x64') expect(state.cores.prusaslicer.installable).toMatchObject({ version: '2.9.7', file: 'PrusaSlicer-2.9.7.zip', sizeBytes: 106602381 });
    workshop.setMachine({ name: 'MK4S', kind: 'printer', size: [250, 210, 220], materials: ['PETG'], slicer: MK4S });
    await expect(slicer.slice('t.bar')).rejects.toThrow(/PrusaSlicer is not on this computer/);
    await expect(slicer.vendors()).rejects.toThrow(/install_slicer/);
  });
});

describe.skipIf(!exe)('with PrusaSlicer', () => {
  it('reads the printers PrusaSlicer has profiles for, and the profiles that go with one', async () => {
    const state = await slicer.current();
    expect(state.cores.prusaslicer).toMatchObject({ available: true, managed: false, version: expect.stringMatching(/^2\./) });
    const vendors = await slicer.vendors();
    expect(vendors.find((v) => v.id === 'PrusaResearch')?.models.find((m) => m.id === 'MK4S')).toMatchObject({ name: 'Original Prusa MK4S', variants: expect.arrayContaining(['0.4', '0.6']) });
    // Resin printers are left out: nothing here slices for them.
    expect(vendors.some((v) => v.id === 'PrusaResearchSLA')).toBe(false);
    const profiles = await slicer.profiles({ vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', materials: ['PETG', 'TPU'] });
    expect(profiles.printers).toEqual([{ name: MK4S.printer, bed_mm: [250, 210], height_mm: 220 }]);
    expect(profiles.prints).toContain(MK4S.print);
    expect(profiles.filaments).toContain('Generic PETG @MK4S');
    expect(profiles.suggested).toEqual({ PETG: 'Generic PETG @MK4S', TPU: 'Generic FLEX @MK4S' });
    await expect(slicer.printers({ vendor: 'PrusaResearch', model: 'MK99', variant: '0.4' })).rejects.toThrow(/no printer model "MK99"/);
  }, 120_000);

  it('keeps a printer\'s profiles only when every name is one PrusaSlicer has', async () => {
    expect(await slicer.checked(MK4S)).toEqual(MK4S);
    await expect(slicer.checked({ ...MK4S, print: '0.20mm QUALITY @MK4S 0.4' })).rejects.toThrow(/is not a print profile of "Original Prusa MK4S 0\.4 nozzle"\. Print profiles: .*STRUCTURAL/);
    await expect(slicer.checked({ ...MK4S, filaments: { PETG: 'Generic PETG @MK3' } })).rejects.toThrow(/is not a filament profile.*For PETG: /);
  }, 120_000);

  it('slices a part as it lies on the bed, with its own settings and the printer\'s calibration', async () => {
    await expect(slicer.slice('t.bar')).rejects.toThrow(/no 3D printer yet/);
    workshop.setMachine({ name: 'MK4S', kind: 'printer', size: [250, 210, 220], materials: ['PETG'] });
    // No profiles of its maker: it is sliced for all the same, with a generic profile made from the machine's own numbers
    // and the filament template PrusaSlicer has for the part's material.
    const generic = await slicer.slice('t.bar');
    expect(generic).toMatchObject({ generic: true, printer: 'Generic profile of MK4S', filament: 'Generic PETG', machine: 'mk4s' });
    expect(generic.time_s).toBeGreaterThan(60);
    expect(generic.filament_g).toBeGreaterThan(1);
    const plain = readFileSync(generic.path, 'utf8');
    expect(plain).toMatch(/^; bed_shape = 0x0,250x0,250x210,0x210$/m);
    expect(plain).toMatch(/^; gcode_flavor = marlin2$/m);
    expect(plain).toMatch(/^; nozzle_diameter = 0.4$/m);
    expect(plain).toMatch(/^; filament_type = PETG$/m);
    expect(plain).toMatch(/^; temperature = 240$/m);
    expect(plain).toMatch(/^; perimeters = 3$/m);
    expect(plain).toMatch(/^M140 S0 ; bed off$/m);
    // Its firmware and its own start G-code, when the printer says them: another dialect, and another slice.
    workshop.setMachine({ id: 'mk4s', firmware: 'klipper', start_gcode: 'START_PRINT\nG28' });
    expect(slicePlan(store.lookup('t.bar')!, workshop.machine('mk4s'))!.key).not.toBe(generic.key);
    const klipper = readFileSync((await slicer.slice('t.bar')).path, 'utf8');
    expect(klipper).toMatch(/^; gcode_flavor = klipper$/m);
    expect(klipper).toMatch(/^START_PRINT$/m);
    // A material PrusaSlicer has no template for is said, not guessed.
    store.dispatch({ type: 'module.making', id: 't.upright', material: 'Unobtainium' }, 'test');
    await expect(slicer.slice('t.upright')).rejects.toThrow(/no filament template for "Unobtainium"/);
    store.dispatch({ type: 'module.making', id: 't.upright', material: 'PETG' }, 'test');
    workshop.setMachine({ id: 'mk4s', firmware: null, start_gcode: null });
    workshop.setMachine({ id: 'mk4s', slicer: { ...MK4S, filaments: {} } });
    await expect(slicer.slice('t.bar')).rejects.toThrow(/names no filament profile for PETG/);
    workshop.setMachine({ id: 'mk4s', slicer: MK4S });
    workshop.setCalibration('mk4s', { material: 'PETG', source: 'measured', holes: [{ nominal: 4, measured: 3.9 }], outsides: [{ nominal: 10, measured: 10.1 }] });

    const flat = await slicer.slice('t.bar');
    expect(flat).toMatchObject({ moduleId: 't.bar', machine: 'mk4s', printer: MK4S.printer, filament: 'Generic PETG @MK4S', options: ['--layer-height', '0.2', '--perimeters', '3', '--fill-density', '20%', '--xy-size-compensation', '-0.05'] });
    expect(flat.time_s).toBeGreaterThan(60);
    expect(flat.filament_g).toBeGreaterThan(1);
    expect(flat.filament_mm).toBeGreaterThan(100);
    const gcode = readFileSync(flat.path, 'utf8');
    // The settings reached the slicer, and the file is plain G-code for that printer.
    expect(gcode).toMatch(/^; perimeters = 3$/m);
    expect(gcode).toMatch(/^; fill_density = 20%$/m);
    expect(gcode).toMatch(/^; xy_size_compensation = -0\.05$/m);
    expect(gcode).toMatch(/^; printer_model = MK4S$/m);
    // The simulation reads it as the slicer wrote it (brief 211): every layer, the filament pushed, the slicer's own time.
    const tp = parseGcode(readFileSync(flat.path));
    expect(tp.process).toBe('additive');
    expect(tp.layerZ.length).toBe((gcode.match(/^;LAYER_CHANGE$/gm) ?? []).length);
    expect(Math.abs(tp.totals.filament_mm - flat.filament_mm!) / flat.filament_mm!).toBeLessThan(0.01);
    expect(tp.timeSource).toBe('slicer');
    expect(tp.totals.time_s).toBeCloseTo(flat.time_s!, 0);
    const top = (text: string) => Math.max(...[...text.matchAll(/^;Z:([0-9.]+)/gm)].map((m) => Number(m[1])));
    expect(top(gcode)).toBeCloseTo(8, 1);
    expect(slicer.state.slices).toHaveLength(1);

    // Standing on its end, as it says: 60 mm high.
    const upright = await slicer.slice('t.upright');
    expect(top(readFileSync(upright.path, 'utf8'))).toBeCloseTo(60, 1);

    // A slice names what it was made of: another setting, and it is out of date.
    const machine = workshop.machine('mk4s');
    expect(slicePlan(store.lookup('t.bar')!, machine)!.key).toBe(flat.key);
    store.dispatch({ type: 'module.making', id: 't.bar', print: { walls: 4 } }, 'test');
    expect(slicePlan(store.lookup('t.bar')!, machine)!.key).not.toBe(flat.key);

    // What does not fit the printer is refused by the slicer, and nothing is written.
    await expect(slicer.slice('t.huge')).rejects.toThrow(/does not fit the print volume of "Original Prusa MK4S 0\.4 nozzle"/);
    expect(readdirSync(join(dataDir, 'exports', 'gcode')).some((file) => file.startsWith('test-huge'))).toBe(false);
    await expect(slicer.slice('bearing.ball.608zz')).rejects.toThrow(/not a 3D-printed part/);
  }, 300_000);

  it('keeps G-code for the same part separate per printer, even in the same export folder', async () => {
    const link = { kind: 'folder', address: mkdtempSync(join(dataDir, 'printer-card-')) };
    const first = workshop.setMachine({ name: 'Comparison One', kind: 'printer', size: [220, 220, 250], start_gcode: 'G28 ; comparison one', link });
    const second = workshop.setMachine({ name: 'Comparison Two', kind: 'printer', size: [230, 230, 250], start_gcode: 'G28 ; comparison two', link });
    const folder = join(dataDir, 'exports', 'gcode');
    mkdirSync(folder, { recursive: true });
    const [a, b] = await Promise.all([slicer.slice('t.upright', { machine: first.id }), slicer.slice('t.upright', { machine: second.id, folder })]);
    expect(dirname(a.path)).toBe(folder);
    expect(dirname(b.path)).toBe(folder);
    expect(a.path).not.toBe(b.path);
    expect(readFileSync(a.path, 'utf8')).toContain('G28 ; comparison one');
    expect(readFileSync(b.path, 'utf8')).toContain('G28 ; comparison two');
    expect(slicer.currentResult('t.upright', first)).toBe(a);
    expect(slicer.currentResult('t.upright', second)).toBe(b);

    const updated = await slicer.slice('t.upright', { machine: first.id });
    expect(updated.path).toBe(a.path);
    expect(slicer.state.slices[0]).toBe(updated);
    expect(slicer.state.slices).not.toContain(a);
    expect(slicer.currentResult('t.upright', second)).toBe(b);
    const gcode = new GcodeService(store, slicer, workshop, localCompute);
    expect(gcode.ofSlice('t.upright').machine).toBe(first.id);
    expect(gcode.ofSlice('t.upright', second.id).path).toBe(b.path);
    const printers = new PrinterService(workshop, (id, machine) => slicer.currentResult(id, machine), new Jobs(), dataDir);
    const sent = await printers.send('t.upright', { machine: second.id });
    expect(readFileSync(sent.file, 'utf8')).toBe(readFileSync(b.path, 'utf8'));
    workshop.removeMachine(first.id);
    workshop.removeMachine(second.id);
  }, 300_000);

  it('lays the printer\'s setting for the part\'s material over its profiles: temperatures, flow, fan, retraction, the structure and a print profile of its own', async () => {
    const prints = (await slicer.profiles({ vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4' })).prints;
    const other = prints.find((p) => p !== MK4S.print && p.startsWith('0.20mm'))!;
    workshop.setMaterialSetting('mk4s', { material: 'PETG', source: 'tested', values: { nozzle_c: 245, bed_c: 85, flow: 0.95, fan_pct: 40, max_flow_mm3s: 8, retract_mm: 0.6 }, print: { infill: 0.35, brim_mm: 4 }, print_profile: other });
    const sliced = await slicer.slice('t.bar', { machine: 'mk4s' });
    expect(sliced.print).toBe(other);
    const gcode = readFileSync(sliced.path, 'utf8');
    for (const line of ['; temperature = 245', '; first_layer_temperature = 245', '; bed_temperature = 85', '; first_layer_bed_temperature = 85', '; extrusion_multiplier = 0.95', '; min_fan_speed = 40', '; max_fan_speed = 40', '; filament_max_volumetric_speed = 8', '; filament_retract_length = 0.6', `; print_settings_id = ${other}`]) expect(gcode).toContain(line);
    // The material's structure under the part's own: the bar's own infill wins, the material's brim is laid. The heaters are set as said.
    expect(gcode).toMatch(/^; fill_density = 20%$/m);
    expect(gcode).toMatch(/^; brim_width = 4$/m);
    expect(gcode).toMatch(/^M104 S245/m);
    expect(gcode).toMatch(/^M140 S85/m);
    // A printer without profiles of its maker takes them too, over its generic profile.
    workshop.setMachine({ name: 'Bench printer', kind: 'printer', size: [220, 220, 250], materials: ['PETG'] });
    workshop.setMaterialSetting('bench-printer', { material: 'PETG', source: 'estimated', values: { nozzle_c: 235, bed_c: 75 } });
    const generic = await slicer.slice('t.bar', { machine: 'bench-printer' });
    expect(generic.generic).toBe(true);
    expect(readFileSync(generic.path, 'utf8')).toMatch(/^; temperature = 235$/m);
    workshop.removeMachine('bench-printer');
    workshop.removeMaterialSetting('mk4s', 'PETG');
  }, 300_000);

  it('finds a printer\'s maker profiles by itself from its name, when its bed agrees — and asks nobody', async () => {
    // Named as its maker names it, with the bed that model has: its own profiles, chosen by the studio.
    workshop.setMachine({ name: 'The big one', kind: 'printer', model: 'Original Prusa MK4S', size: [250, 210, 220], nozzle_mm: 0.4, materials: ['PETG'] });
    workshop.choose('3d-print', 'the-big-one');
    const sliced = await slicer.slice('t.bar');
    expect(sliced).toMatchObject({ machine: 'the-big-one', printer: MK4S.printer, filament: 'Generic PETG @MK4S' });
    expect(sliced.generic).toBeUndefined();
    expect(workshop.machine('the-big-one').slicer).toMatchObject({ vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', auto: true, filaments: { PETG: 'Generic PETG @MK4S' } });
    // The same name with another bed is not that printer: a generic profile, and nothing kept.
    workshop.setMachine({ name: 'Rebuilt', kind: 'printer', model: 'Original Prusa MK4S', size: [300, 300, 300], nozzle_mm: 0.4 });
    workshop.choose('3d-print', 'rebuilt');
    expect(await slicer.slice('t.bar')).toMatchObject({ machine: 'rebuilt', generic: true });
    expect(workshop.machine('rebuilt').slicer).toBeUndefined();
    // A maker's profile may state the area that is printed on, a little less than the bed: an Ender-3 V2's 220 mm bed is 210 there.
    workshop.setMachine({ name: 'Shop Ender', kind: 'printer', model: 'Creality Ender-3 V2', size: [220, 220, 250], materials: ['PLA'] });
    expect(await slicer.match(workshop.machine('shop-ender'))).toMatchObject({ vendor: 'Creality', model: 'ENDER3V2', printer: 'Creality Ender-3 V2 (0.4 mm nozzle)', print: expect.stringMatching(/^0\.20 mm/), filaments: { PLA: 'Generic PLA @CREALITY' }, auto: true });
    // What a person or an agent chose is never replaced.
    expect(workshop.machine('mk4s').slicer?.auto).toBeUndefined();
  }, 300_000);
});

describe('a slicer that comes with an add-on, before its add-on is added', () => {
  it('is no part of the studio: not among its slicers — and a printer whose profiles are its keeps them and is not sliced', async () => {
    const state = await slicer.current();
    expect(Object.keys(state.cores)).toEqual(['prusaslicer']);
    await expect(slicer.vendors('orcaslicer')).rejects.toThrow(/"orcaslicer" is a slicer that comes with an add-on, which is not added on this computer.*Settings → Add-ons \(agents: list_addons, install_addon\)/);
    await expect(slicer.install('orcaslicer')).rejects.toThrow(/comes with an add-on, which is not added/);
    // A workshop made where the add-on was there: its printer is read with its profiles, as they were.
    workshop.setMachine({ name: 'Kept P1S', kind: 'printer', size: [256, 256, 256], materials: ['PETG'], slicer: { core: 'orcaslicer', vendor: 'BBL', model: 'Bambu Lab P1S', variant: '0.4', printer: 'Bambu Lab P1S 0.4 nozzle', print: '0.20mm Standard @BBL X1C', filaments: { PETG: 'Generic PETG' } } });
    expect(workshop.machine('kept-p1s').slicer).toMatchObject({ core: 'orcaslicer', printer: 'Bambu Lab P1S 0.4 nozzle' });
    await expect(slicer.slice('t.bar', { machine: 'kept-p1s' })).rejects.toThrow(/comes with an add-on, which is not added on this computer/);
    workshop.removeMachine('kept-p1s');
  }, 120_000);
});

/** Adds the project's OrcaSlicer add-on, as a person does in Settings → Add-ons, and has the service look again. */
const addOrcaSlicer = async () => {
  await addons.install(OWN_SOURCE, 'robotstudio.orcaslicer');
  await slicer.refresh();
};

describe.skipIf(!!orca)('with the OrcaSlicer add-on added, and its program not on this computer', () => {
  beforeAll(addOrcaSlicer, 120_000);

  it('says so, with what installing it would fetch — as its add-on declares it —, and that a printer whose profiles are its cannot be sliced', async () => {
    const state = await slicer.current();
    expect(Object.keys(state.cores)).toEqual(['prusaslicer', 'orcaslicer']);
    expect(state.cores.orcaslicer.available).toBe(false);
    if (process.platform === 'win32' && process.arch === 'x64') expect(state.cores.orcaslicer.installable).toMatchObject({ version: '2.5.1', file: 'OrcaSlicer_Windows_V2.5.1_x64_portable.zip', sizeBytes: 201859696 });
    await expect(slicer.vendors('orcaslicer')).rejects.toThrow(/OrcaSlicer is not on this computer.*install_slicer core "orcaslicer"/);
    workshop.setMachine({ name: 'Desk P1S', kind: 'printer', size: [256, 256, 256], materials: ['PETG'], slicer: { core: 'orcaslicer', vendor: 'BBL', model: 'Bambu Lab P1S', variant: '0.4', printer: 'Bambu Lab P1S 0.4 nozzle', print: '0.20mm Standard @BBL X1C', filaments: { PETG: 'Generic PETG' } } });
    await expect(slicer.slice('t.bar', { machine: 'desk-p1s' })).rejects.toThrow(/OrcaSlicer is not on this computer/);
  });
});

describe.skipIf(!orca)('with the OrcaSlicer add-on added, and OrcaSlicer', () => {
  const P1S = { core: 'orcaslicer' as const, vendor: 'BBL', model: 'Bambu Lab P1S', variant: '0.4' };
  beforeAll(addOrcaSlicer, 120_000);

  it('reads the printers OrcaSlicer has profiles for out of its own files, and the profiles that go with one', async () => {
    const state = await slicer.current();
    expect(state.cores.orcaslicer).toMatchObject({ available: true, managed: false, version: expect.stringMatching(/^2\./) });
    const vendors = await slicer.vendors('orcaslicer');
    expect(vendors.length).toBeGreaterThan(40);
    expect(vendors.find((v) => v.id === 'BBL')).toMatchObject({ name: 'Bambulab' });
    expect(vendors.find((v) => v.id === 'BBL')?.models.find((m) => m.id === 'Bambu Lab P1S')).toMatchObject({ variants: expect.arrayContaining(['0.4', '0.6']) });
    // The filament library is no maker of printers.
    expect(vendors.find((v) => v.id === 'OrcaFilamentLibrary')).toBeUndefined();
    const got = await slicer.profiles({ ...P1S, materials: ['PETG', 'PLA'] });
    // The bed and the height come from the presets this one inherits.
    expect(got.printers).toEqual([{ name: 'Bambu Lab P1S 0.4 nozzle', bed_mm: [256, 256], height_mm: 250 }]);
    expect(got.prints).toContain('0.20mm Standard @BBL X1C');
    expect(got.suggested).toMatchObject({ PETG: 'Generic PETG', PLA: 'Generic PLA' });
    // The library's filaments for any printer are offered after the maker's own.
    expect(got.filaments).toContain('Generic PLA @System');
    await expect(slicer.profiles({ ...P1S, model: 'Bambu Lab P9' })).rejects.toThrow(/has no printer model "Bambu Lab P9"/);
    await expect(slicer.checked({ ...P1S, printer: 'Bambu Lab P1S 0.4 nozzle', print: 'No such profile', filaments: {} })).rejects.toThrow(/is not a print profile of "Bambu Lab P1S 0.4 nozzle"/);
  }, 120_000);

  it('finds a Bambu Lab printer\'s profiles by itself, and slices a part with them: its settings and both compensations laid over', async () => {
    // Named as its maker names it: PrusaSlicer has no such printer, OrcaSlicer has.
    workshop.setMachine({ name: 'Desk P1S', kind: 'printer', model: 'Bambu Lab P1S', size: [256, 256, 256], nozzle_mm: 0.4, materials: ['PETG'] });
    workshop.setCalibration('desk-p1s', { material: 'PETG', source: 'measured', holes: [{ nominal: 4, measured: 3.8 }], outsides: [{ nominal: 10, measured: 9.9 }] });
    const sliced = await slicer.slice('t.bar', { machine: 'desk-p1s' });
    expect(workshop.machine('desk-p1s').slicer).toMatchObject({ ...P1S, printer: 'Bambu Lab P1S 0.4 nozzle', print: '0.20mm Standard @BBL X1C', filaments: { PETG: 'Generic PETG' }, auto: true });
    expect(sliced).toMatchObject({ core: 'orcaslicer', machine: 'desk-p1s', printer: 'Bambu Lab P1S 0.4 nozzle', print: '0.20mm Standard @BBL X1C', filament: 'Generic PETG' });
    expect(sliced.generic).toBeUndefined();
    // Holes that come out 0.2 mm small are opened by 0.1 a side; outsides 0.1 mm small are moved out by 0.05.
    const walls = store.lookup('t.bar')!.manufacturing!.print!.walls;
    expect(sliced.options).toEqual(['layer_height=0.2', `wall_loops=${walls}`, 'sparse_infill_density=20%', 'xy_hole_compensation=0.1', 'xy_contour_compensation=0.05']);
    // PETG is not printed on the cool plate the slicer starts from: the textured one is named.
    expect(sliced.plate).toBe('Textured PEI Plate');
    expect(sliced.time_s).toBeGreaterThan(60);
    expect(sliced.filament_g).toBeGreaterThan(1);
    expect(sliced.filament_mm).toBeGreaterThan(100);
    const gcode = readFileSync(sliced.path, 'utf8');
    // The maker's own profile, with what the part and the calibration say laid over it.
    for (const line of ['; printer_model = Bambu Lab P1S', '; printable_area = 0x0,256x0,256x256,0x256', `; wall_loops = ${walls}`, '; sparse_infill_density = 20%', '; curr_bed_type = Textured PEI Plate', '; xy_hole_compensation = 0.1', '; xy_contour_compensation = 0.05', '; filament_type = PETG']) expect(gcode).toContain(line);
    // The bar lies flat: 8 mm high.
    expect(gcode).toMatch(/; max_z_height: 8\.00/);
    // What the add-on wrote into the slicer's data folder for this slice is gone again.
    for (const kind of ['machine', 'process', 'filament']) expect(readdirSync(join(dataDir, 'slicer', 'orcaslicer', 'BBL', 'user', 'default', kind))).toEqual([]);
    expect(slicePlan(store.lookup('t.bar')!, workshop.machine('desk-p1s'))).toMatchObject({ key: sliced.key, both: { hole_mm: 0.1, contour_mm: 0.05 } });
    expect(slicer.currentResult('t.bar', workshop.machine('desk-p1s'))).toBe(sliced);
    // A part larger than its bed is refused as that.
    await expect(slicer.slice('t.huge', { machine: 'desk-p1s' })).rejects.toThrow(/does not fit the print volume of "Bambu Lab P1S 0\.4 nozzle"/);
  }, 300_000);

  it('slices for the bed plate said to be on the printer, and for no other', async () => {
    const before = slicer.currentResult('t.bar', workshop.machine('desk-p1s'));
    expect(before?.plate).toBe('Textured PEI Plate');
    // PETG is not printed on the cool plate: said to be on the printer, the part is refused rather than sliced for another.
    workshop.setMachine({ id: 'desk-p1s', plate: 'Cool Plate' });
    // Another plate is another file: the slice there was is out of date.
    expect(slicer.currentResult('t.bar', workshop.machine('desk-p1s'))).toBeUndefined();
    await expect(slicer.slice('t.bar', { machine: 'desk-p1s' })).rejects.toThrow(/"Generic PETG" is not printed on the Cool Plate, which is the plate this printer is said to carry/);
    workshop.setMachine({ id: 'desk-p1s', plate: 'High Temp Plate' });
    const sliced = await slicer.slice('t.bar', { machine: 'desk-p1s' });
    expect(sliced).toMatchObject({ plate: 'High Temp Plate', material: 'PETG' });
    expect(readFileSync(sliced.path, 'utf8')).toContain('; curr_bed_type = High Temp Plate');
    expect(slicePlan(store.lookup('t.bar')!, workshop.machine('desk-p1s'))).toMatchObject({ key: sliced.key, plate: 'High Temp Plate' });
    // Not said any more, the studio chooses again.
    workshop.setMachine({ id: 'desk-p1s', plate: null });
    expect(slicePlan(store.lookup('t.bar')!, workshop.machine('desk-p1s'))).toMatchObject({ key: before!.key });
  }, 300_000);

  it('lays the printer\'s setting for the material over the filament profile — the bed\'s temperature for the plate it is sliced for', async () => {
    workshop.setMaterialSetting('desk-p1s', { material: 'PETG', source: 'tested', values: { nozzle_c: 250, bed_c: 75, flow: 0.96, fan_pct: 30, retract_mm: 0.6 } });
    const sliced = await slicer.slice('t.bar', { machine: 'desk-p1s' });
    expect(sliced.plate).toBe('Textured PEI Plate');
    expect(sliced.options).toEqual(expect.arrayContaining(['nozzle_temperature=250', 'nozzle_temperature_initial_layer=250', 'textured_plate_temp=75', 'textured_plate_temp_initial_layer=75', 'filament_flow_ratio=0.96', 'fan_min_speed=30', 'fan_max_speed=30', 'filament_retraction_length=0.6']));
    const gcode = readFileSync(sliced.path, 'utf8');
    for (const line of ['; nozzle_temperature = 250', '; textured_plate_temp = 75', '; filament_flow_ratio = 0.96', '; fan_max_speed = 30', '; filament_retraction_length = 0.6']) expect(gcode).toContain(line);
    // A plate the filament is not printed on stays refused: the setting does not make PETG a cool plate's.
    workshop.setMachine({ id: 'desk-p1s', plate: 'Cool Plate' });
    await expect(slicer.slice('t.bar', { machine: 'desk-p1s' })).rejects.toThrow(/is not printed on the Cool Plate/);
    workshop.setMachine({ id: 'desk-p1s', plate: null });
    workshop.removeMaterialSetting('desk-p1s', 'PETG');
  }, 300_000);

  it('slices for a printer of another maker, whose G-code says its time at the end', async () => {
    workshop.setMachine({ name: 'Orca Ender', kind: 'printer', size: [220, 220, 250], materials: ['PETG'], slicer: { core: 'orcaslicer', vendor: 'Creality', model: 'Creality Ender-3 V2', variant: '0.4', printer: 'Creality Ender-3 V2 0.4 nozzle', print: '0.20mm Standard @Creality Ender3V2', filaments: { PETG: 'Generic PETG @Creality' } } });
    const sliced = await slicer.slice('t.upright', { machine: 'orca-ender' });
    expect(sliced).toMatchObject({ core: 'orcaslicer', printer: 'Creality Ender-3 V2 0.4 nozzle' });
    expect(sliced.time_s).toBeGreaterThan(60);
    expect(sliced.filament_g).toBeGreaterThan(1);
    // On its end: 60 mm high.
    expect(readFileSync(sliced.path, 'utf8')).toMatch(/; max_z_height: 60\.00/);
  }, 300_000);
});

describe('a slicer that comes with an add-on, once its add-on is taken out again', () => {
  it('is gone from the studio at once, and the printers that named its profiles keep them', async () => {
    expect(Object.keys((await slicer.current()).cores)).toEqual(['prusaslicer', 'orcaslicer']);
    addons.remove('robotstudio.orcaslicer');
    expect(Object.keys((await slicer.refresh()).cores)).toEqual(['prusaslicer']);
    expect(workshop.machine('desk-p1s').slicer).toMatchObject({ core: 'orcaslicer', printer: 'Bambu Lab P1S 0.4 nozzle' });
    await expect(slicer.slice('t.bar', { machine: 'desk-p1s' })).rejects.toThrow(/comes with an add-on, which is not added on this computer/);
    await expect(slicer.profiles({ core: 'orcaslicer', vendor: 'BBL', model: 'Bambu Lab P1S', variant: '0.4' })).rejects.toThrow(/comes with an add-on/);
  }, 120_000);
});
