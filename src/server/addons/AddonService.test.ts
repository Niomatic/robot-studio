import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OWN_SOURCE, addonIndex, addonManifest } from '@core/addons';
import { trainerSpecs } from '@core/ai/training';
import { printerLinkSpec } from '@core/printerLink';
import { slicerSpec, type SliceResult } from '@core/slicing';
import { Jobs } from '../jobs/Jobs';
import { localKernel } from '../kernel/Kernel';
import { PrinterService } from '../printer/PrinterService';
import { WorkshopService } from '../workshop/WorkshopService';
import { AddonService } from './AddonService';

const OWN = join(process.cwd(), 'addons');
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** A source of add-ons on this computer: what it serves is set by the tests, file by file. */
const served = new Map<string, string>();
let server: Server;
let source: string;
let dataDir: string;

/** The code of a small add-on: a link "demo" whose driver says which version of the code answered. */
const code = (says: string, kind = 'demo') => `export function activate(host) {
  host.printerLink({
    kind: ${JSON.stringify(kind)},
    send: async (job) => ({ file: job.name, note: ${JSON.stringify(says)} + (job.key ? ' with a key' : '') }),
    find: async () => [{ kind: 'demo', name: 'Demo printer', address: '192.168.1.77', fields: { serial: 'D1' } }, { kind: 'other', name: 'Not mine', address: '192.168.1.78' }],
    says: (link, about) => (about.start ? 'It starts at once.' : undefined),
  });
}
`;

/** Puts an add-on "demo.printers" on the source: its code, its manifest sealed to that code, and the index. */
function publish(version: string, module: string, change: (manifest: any) => void = () => undefined): void {
  const bytes = Buffer.from(module, 'utf8');
  const manifest = {
    format: 'robot-studio-addon', formatVersion: 1, id: 'demo.printers', name: 'Demo printers', version, description: 'A printer link for the tests.', host: 1, main: 'index.mjs',
    files: [{ path: 'index.mjs', bytes: bytes.length, sha256: sha256(bytes) }],
    provides: { printerLinks: [{ kind: 'demo', label: 'Demo link', what: 'a printer of the tests', reach: 'host', example: '192.168.1.77', key: { label: 'Code', hint: 'On its screen', required: false }, canStart: true, fields: [{ key: 'serial', label: 'Serial number' }] }] },
  };
  change(manifest);
  served.set('/index.json', JSON.stringify({ format: 'robot-studio-addons', formatVersion: 1, name: 'Test add-ons', addons: [{ id: 'demo.printers', name: 'Demo printers', version, description: 'A printer link for the tests.', manifest: 'demo/addon.json', bytes: bytes.length, provides: { printerLinks: [{ kind: 'demo', label: 'Demo link', finds: true }] } }] }));
  served.set('/demo/addon.json', JSON.stringify(manifest));
  served.set('/demo/index.mjs', module);
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-addons-'));
  server = createServer((req, res) => {
    const body = served.get(req.url ?? '');
    if (body === undefined) return void res.writeHead(404).end('not found');
    res.writeHead(200).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  source = `http://127.0.0.1:${(server.address() as AddressInfo).port}/index.json`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(dataDir, { recursive: true, force: true });
});

describe('the add-ons that come beside the app', () => {
  it('are sealed: every file is the size and SHA-256 its manifest gives, and the index lists each as it is', () => {
    const index = addonIndex(JSON.parse(readFileSync(join(OWN, 'index.json'), 'utf8')));
    const folders = readdirSync(OWN, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(OWN, entry.name, 'addon.json'))).map((entry) => entry.name);
    expect(index.addons.map((entry) => entry.manifest).sort()).toEqual(folders.map((folder) => `${folder}/addon.json`).sort());
    for (const entry of index.addons) {
      const folder = entry.manifest.split('/')[0];
      const manifest = addonManifest(JSON.parse(readFileSync(join(OWN, entry.manifest), 'utf8')));
      // Run "npm run addons" after changing an add-on: it seals the folder again.
      for (const file of manifest.files) {
        const bytes = readFileSync(join(OWN, folder, ...file.path.split('/')));
        expect({ path: file.path, bytes: bytes.length, sha256: sha256(bytes) }).toEqual(file);
      }
      expect(entry).toMatchObject({ id: manifest.id, name: manifest.name, version: manifest.version, description: manifest.description, bytes: manifest.files.reduce((sum, file) => sum + file.bytes, 0) });
      expect((entry.provides.printerLinks ?? []).map((link) => link.kind)).toEqual((manifest.provides.printerLinks ?? []).map((spec) => spec.kind));
      expect((entry.provides.slicers ?? []).map((slicer) => slicer.id)).toEqual((manifest.provides.slicers ?? []).map((spec) => spec.id));
    }
  });

  it('are all offered and none is part of the studio; added, one is used in place — its code runs, what it brings is in effect, also after a restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-studio-addons-own-'));
    // A copy of the project's folder, so that a file of it can be changed here.
    const own = join(dir, 'beside');
    cpSync(OWN, own, { recursive: true });
    try {
      const addons = new AddonService(dir, new Jobs(), own);
      await addons.start();
      const offered = await addons.refresh();
      expect(offered.installed).toEqual([]);
      expect(offered.sources).toEqual([{ id: OWN_SOURCE, name: 'Robot Studio\'s own' }]);
      expect(offered.offers).toMatchObject([
        { id: 'robotstudio.bambu-lab', source: OWN_SOURCE, state: 'new', provides: { printerLinks: [{ kind: 'bambu', label: 'Bambu Lab (LAN)', finds: true }] } },
        { id: 'robotstudio.isaac-lab', source: OWN_SOURCE, state: 'new', provides: { trainers: [{ id: 'isaac-lab', name: 'Isaac Lab' }] } },
        { id: 'robotstudio.orcaslicer', source: OWN_SOURCE, state: 'new', provides: { slicers: [{ id: 'orcaslicer', name: 'OrcaSlicer' }] } },
      ]);
      // Nothing of them is in the app until they are added.
      expect(printerLinkSpec('bambu')).toBeUndefined();
      expect(addons.linkDriver('bambu')).toBeUndefined();
      expect(addons.finders()).toEqual([]);
      expect(slicerSpec('orcaslicer')).toBeUndefined();
      expect(addons.slicerDrivers()).toEqual([]);

      const added = await addons.install(OWN_SOURCE, 'robotstudio.bambu-lab');
      expect(added).toMatchObject({ id: 'robotstudio.bambu-lab', name: 'Bambu Lab printers', source: OWN_SOURCE, loaded: true });
      expect(added.problem).toBeUndefined();
      expect(printerLinkSpec('bambu')).toMatchObject({ label: 'Bambu Lab (LAN)', reach: 'host', key: { label: 'Access code', required: true }, fields: [{ key: 'serial' }, { key: 'ams', kind: 'list', max: 16 }] });
      expect(addons.linkDriver('bambu')).toMatchObject({ kind: 'bambu' });
      expect(addons.finders()).toHaveLength(1);
      expect(addons.state.offers).toMatchObject([{ id: 'robotstudio.bambu-lab', state: 'installed' }, { id: 'robotstudio.isaac-lab', state: 'new' }, { id: 'robotstudio.orcaslicer', state: 'new' }]);
      // Nothing was copied: it is used where it is, and only which ones were added is written down.
      expect(existsSync(join(dir, 'addons', 'robotstudio.bambu-lab'))).toBe(false);
      expect(JSON.parse(readFileSync(join(dir, 'addons', '_own.json'), 'utf8'))).toEqual({ added: ['robotstudio.bambu-lab'] });

      // A slicer comes the same way: declared by its manifest, driven by its code.
      expect(await addons.install(OWN_SOURCE, 'robotstudio.orcaslicer')).toMatchObject({ id: 'robotstudio.orcaslicer', loaded: true, provides: { slicers: [{ id: 'orcaslicer' }] } });
      expect(slicerSpec('orcaslicer')).toMatchObject({ name: 'OrcaSlicer', compensation: 'two' });
      // What the windows are told of a slicer is what it is, not the program it downloads.
      expect(slicerSpec('orcaslicer')).not.toHaveProperty('program');
      const [orca, ...rest] = addons.slicerDrivers();
      expect(rest).toEqual([]);
      expect(orca.spec.program).toMatchObject({ version: '2.5.1', exe: 'orca-slicer' });
      expect(orca.driver).toMatchObject({ id: 'orcaslicer' });

      // Another start of the studio finds them added and loads them.
      const again = new AddonService(dir, new Jobs(), own);
      await again.start();
      expect(again.state.installed).toMatchObject([{ id: 'robotstudio.bambu-lab', loaded: true }, { id: 'robotstudio.orcaslicer', loaded: true }]);
      expect(again.linkDriver('bambu')).toMatchObject({ kind: 'bambu' });
      expect(again.slicerDrivers().map((slicer) => slicer.spec.id)).toEqual(['orcaslicer']);

      // A file of the folder changed without sealing it again is not run.
      writeFileSync(join(own, 'bambu-lab', 'index.mjs'), 'export function activate() {}\n');
      const changed = new AddonService(dir, new Jobs(), own);
      await changed.start();
      expect(changed.state.installed).toMatchObject([{ id: 'robotstudio.bambu-lab', loaded: false, problem: expect.stringMatching(/^index\.mjs is not as its manifest describes it \(after changing an add-on of the project, seal the folder again: npm run addons\)$/) }, { id: 'robotstudio.orcaslicer', loaded: true }]);
      expect(changed.linkDriver('bambu')).toBeUndefined();
      expect(printerLinkSpec('bambu')).toBeUndefined();
      // And it cannot be added in that state either.
      await expect(changed.install(OWN_SOURCE, 'robotstudio.bambu-lab')).rejects.toThrow(/index\.mjs of Bambu Lab printers is not the file its manifest describes/);

      // A copy in the data folder, as the version before this one installed the app's own add-ons: the one in the
      // folder is used from now on, and the copy is gone.
      const copy = join(dir, 'addons', 'robotstudio.orcaslicer');
      changed.remove('robotstudio.orcaslicer');
      cpSync(join(own, 'orcaslicer'), copy, { recursive: true });
      writeFileSync(join(copy, '_installed.json'), JSON.stringify({ source: OWN_SOURCE, at: 'before' }));
      const migrated = new AddonService(dir, new Jobs(), own);
      await migrated.start();
      expect(migrated.state.installed.find((addon) => addon.id === 'robotstudio.orcaslicer')).toMatchObject({ loaded: true, source: OWN_SOURCE });
      expect(existsSync(copy)).toBe(false);
      expect(JSON.parse(readFileSync(join(dir, 'addons', '_own.json'), 'utf8')).added).toContain('robotstudio.orcaslicer');
      await changed.install(OWN_SOURCE, 'robotstudio.orcaslicer');

      // Taken out, it is no part of the studio — and stays in the folder, to be added again.
      changed.remove('robotstudio.orcaslicer');
      expect(changed.state.installed.map((addon) => addon.id)).toEqual(['robotstudio.bambu-lab']);
      expect(slicerSpec('orcaslicer')).toBeUndefined();
      expect(changed.slicerDrivers()).toEqual([]);
      expect(existsSync(join(own, 'orcaslicer', 'index.mjs'))).toBe(true);
      expect(changed.state.offers).toMatchObject([{ id: 'robotstudio.bambu-lab' }, { id: 'robotstudio.isaac-lab' }, { id: 'robotstudio.orcaslicer', state: 'new' }]);
      changed.remove('robotstudio.bambu-lab');
      expect(changed.state.installed).toEqual([]);
      expect(JSON.parse(readFileSync(join(dir, 'addons', '_own.json'), 'utf8'))).toEqual({ added: [] });
      expect(() => changed.remove('robotstudio.bambu-lab')).toThrow(/no added add-on/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('an add-on of a source the person added', () => {
  let addons: AddonService;
  const sliced = (dir: string): SliceResult => {
    writeFileSync(join(dir, 'tibia.gcode'), 'G28\n');
    return { moduleId: 'hexapod.tibia', machine: 'demo', printer: 'P', print: 'Q', filament: 'F', path: join(dir, 'tibia.gcode'), at: 'now', key: 'k', options: [], warnings: [] };
  };

  beforeAll(async () => {
    publish('1.0.0', code('sent by 1.0.0'));
    // No folder beside the app here: only what the person adds.
    addons = new AddonService(dataDir, new Jobs(), join(dataDir, 'no-such-folder'));
    await addons.start();
  });

  it('is offered once its source is added, installed with one call, and drives a printer through the studio\'s own service', async () => {
    expect(addons.state).toEqual({ installed: [], offers: [], sources: [] });
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/not one of the sources of add-ons/);
    await expect(addons.addSource('http://example.org/index.json')).rejects.toThrow(/has to be an https address/);
    const state = await addons.addSource(source);
    expect(state.sources).toEqual([{ id: source, name: 'Test add-ons' }]);
    expect(state.offers).toMatchObject([{ id: 'demo.printers', version: '1.0.0', source, state: 'new' }]);
    await expect(addons.offering(source, 'demo.missing')).rejects.toThrow(/offers no add-on "demo.missing"/);

    expect(await addons.install(source, 'demo.printers')).toMatchObject({ id: 'demo.printers', version: '1.0.0', source, loaded: true });
    expect(printerLinkSpec('demo')).toMatchObject({ label: 'Demo link' });

    // The studio's own printer service hands the file to the add-on's driver, with the key the person entered.
    const workshop = new WorkshopService(dataDir, localKernel, join(dataDir, 'exports'));
    workshop.setMachine({ id: 'demo', name: 'Demo', kind: 'printer', size: [200, 200, 200], link: { kind: 'demo', address: '192.168.1.77', fields: { serial: 'D1' } } });
    const slice = sliced(dataDir);
    const printers = new PrinterService(workshop, () => slice, new Jobs(), dataDir, (kind) => addons.linkDriver(kind));
    expect(await printers.send('hexapod.tibia')).toMatchObject({ file: 'tibia.gcode', started: false, note: 'sent by 1.0.0' });
    printers.setKey('demo', 'secret');
    expect((await printers.send('hexapod.tibia', { start: true })).note).toBe('sent by 1.0.0 with a key');
    expect(printers.describe('hexapod.tibia', { start: true })).toMatchObject({ label: 'Demo link', says: 'It starts at once.' });

    // What it finds on the network is its own kind only.
    const found = await Promise.all(addons.finders().map((find) => find(50)));
    expect(found.flat()).toEqual([{ kind: 'demo', name: 'Demo printer', address: '192.168.1.77', fields: { serial: 'D1' } }]);
  });

  it('is brought up to a newer version, whose code answers from then on', async () => {
    publish('1.1.0', code('sent by 1.1.0'));
    expect((await addons.refresh()).offers).toMatchObject([{ id: 'demo.printers', version: '1.1.0', state: 'update' }]);
    expect(await addons.install(source, 'demo.printers')).toMatchObject({ version: '1.1.0', loaded: true });
    expect(await addons.linkDriver('demo')!.send({ link: { kind: 'demo', address: '192.168.1.77' }, printer: 'Demo', name: 'x.gcode', data: new Uint8Array(1), start: false, slice: {}, signal: new AbortController().signal })).toEqual({ file: 'x.gcode', note: 'sent by 1.1.0' });
    expect(addons.state.offers).toMatchObject([{ state: 'installed' }]);
  });

  it('is not installed when a file is not what its manifest describes, and the version that was there stays', async () => {
    publish('1.2.0', code('sent by 1.2.0'));
    // The code on the source is changed after its manifest was sealed.
    served.set('/demo/index.mjs', code('something else'));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/index\.mjs of Demo printers is not the file its manifest describes \(size or SHA-256 differs\)\. Nothing was added/);
    expect(addons.state.installed).toMatchObject([{ id: 'demo.printers', version: '1.1.0', loaded: true }]);
    expect((await addons.linkDriver('demo')!.send({ link: { kind: 'demo', address: 'x' }, printer: 'Demo', name: 'x.gcode', data: new Uint8Array(1), start: false, slice: {}, signal: new AbortController().signal })).note).toBe('sent by 1.1.0');
  });

  it('is not installed when its code does not do what its manifest says, or cannot start', async () => {
    // It gives a driver for a kind its manifest does not declare.
    publish('1.3.0', code('x', 'cloud'));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/could not be loaded, and was not added: it gives a driver for "cloud", which its manifest does not declare/);
    // It declares a link and gives no driver.
    publish('1.3.1', 'export function activate() {}\n');
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/declares the link "demo" and its code gives no driver for it/);
    // It throws while starting.
    publish('1.3.2', 'export function activate() { throw new Error("no licence"); }\n');
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/was not added: no licence/);
    // It has no activate at all.
    publish('1.3.3', 'export const nothing = 1;\n');
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/exports no activate\(host\)/);
    // It is for a newer studio.
    publish('1.4.0', code('x'), (manifest) => (manifest.host = 99));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/written for a newer Robot Studio \(host contract 99; this one offers 4\)/);
    // It names a file outside itself.
    publish('1.4.1', code('x'), (manifest) => (manifest.files = [{ ...manifest.files[0], path: '../index.mjs' }]));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/is not the path of a file inside it/);
    // After all that the version that worked is still the one installed and running.
    expect(addons.state.installed).toMatchObject([{ id: 'demo.printers', version: '1.1.0', loaded: true }]);
    expect(printerLinkSpec('demo')).toBeDefined();
    expect(readdirSync(join(dataDir, 'addons')).filter((name) => /\.(new|old)$/.test(name))).toEqual([]);
  });

  it('brings a trainer it declares and gives (host contract 3), and is refused one it does not', async () => {
    const TRAINER = { id: 'demo-trainer', name: 'Demo trainer', what: 'A trainer of the tests.', makes: 'Nothing.', fields: [{ key: 'steps', label: 'Steps', kind: 'number', default: 2 }] };
    const trains = (id: string) => code('trains').replace('export function activate(host) {', `export function activate(host) {
  host.trainer({ id: ${JSON.stringify(id)}, ready: async () => ({ ready: true }), open: () => ({ next: () => undefined, result: () => ({}) }) });`);
    publish('1.5.0', trains('demo-trainer'), (manifest) => ((manifest.host = 3), (manifest.provides.trainers = [TRAINER])));
    expect(await addons.install(source, 'demo.printers')).toMatchObject({ version: '1.5.0', loaded: true, provides: { trainers: [{ id: 'demo-trainer' }] } });
    expect(addons.trainerDrivers().map((d) => d.id)).toEqual(['demo-trainer']);
    expect(trainerSpecs().map((t) => t.id)).toEqual(['script', 'demo-trainer']);
    // It gives a driver for a trainer its manifest does not declare.
    publish('1.5.1', trains('other-trainer'), (manifest) => ((manifest.host = 3), (manifest.provides.trainers = [TRAINER])));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/it gives a driver for the trainer "other-trainer", which its manifest does not declare/);
    // It declares a trainer and gives no driver.
    publish('1.5.2', code('x'), (manifest) => ((manifest.host = 3), (manifest.provides.trainers = [TRAINER])));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/declares the trainer "demo-trainer" and its code gives no driver for it/);
    // A trainer's declaration that is not one.
    publish('1.5.3', code('x'), (manifest) => ((manifest.host = 3), (manifest.provides.trainers = [{ ...TRAINER, id: 'Demo Trainer' }])));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/short lowercase word/);
    expect(addons.state.installed).toMatchObject([{ id: 'demo.printers', version: '1.5.0', loaded: true }]);
  });

  it('brings the kinds of learning task a trainer writes (host contract 4), and is refused them without a writer or a newer host', async () => {
    const KINDS = [{ id: 'walk', name: 'Walk', what: 'Walking.', fields: [{ key: 'top_speed', label: 'Top speed', kind: 'number', min: 0.02, max: 3 }] }];
    const TRAINER = { id: 'demo-trainer', name: 'Demo trainer', what: 'A trainer of the tests.', makes: 'Nothing.', fields: [{ key: 'learning', label: 'Learning task', kind: 'task' }], kinds: KINDS };
    const trains = (write: boolean) => code('trains').replace('export function activate(host) {', `export function activate(host) {
  host.trainer({ id: 'demo-trainer', ready: async () => ({ ready: true }), open: () => ({ next: () => undefined, result: () => ({}) })${write ? ", write: () => ({ files: { 'a.py': 'x = 1' }, trainerName: 'Demo-Walk' })" : ''} });`);
    publish('1.6.0', trains(true), (manifest) => ((manifest.host = 4), (manifest.provides.trainers = [TRAINER])));
    expect(await addons.install(source, 'demo.printers')).toMatchObject({ version: '1.6.0', loaded: true });
    expect(trainerSpecs().find((t) => t.id === 'demo-trainer')!.kinds).toEqual([{ ...KINDS[0], fields: [{ key: 'top_speed', label: 'Top speed', kind: 'number', min: 0.02, max: 3 }] }]);
    expect(typeof addons.trainerDrivers()[0]!.write).toBe('function');
    // Kinds declared and nothing to write them with.
    publish('1.6.1', trains(false), (manifest) => ((manifest.host = 4), (manifest.provides.trainers = [TRAINER])));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/declares kinds of learning task for the trainer "demo-trainer" and its driver has no write/);
    // Kinds in a manifest written for host contract 3.
    publish('1.6.2', trains(true), (manifest) => ((manifest.host = 3), (manifest.provides.trainers = [TRAINER])));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/need host contract 4/);
    expect(addons.state.installed).toMatchObject([{ id: 'demo.printers', version: '1.6.0', loaded: true }]);
  });

  it('leaves a printer its link when it is taken out: kept, and refused with where it comes from', async () => {
    addons.remove('demo.printers');
    expect(printerLinkSpec('demo')).toBeUndefined();
    expect(addons.state.offers).toMatchObject([{ id: 'demo.printers', state: 'new' }]);
    // The workshop's file still names the link: read again, the printer keeps it.
    const workshop = new WorkshopService(dataDir, localKernel, join(dataDir, 'exports'));
    expect(workshop.machine('demo').link).toEqual({ kind: 'demo', address: '192.168.1.77', fields: { serial: 'D1' } });
    const slice = sliced(dataDir);
    const printers = new PrinterService(workshop, () => slice, new Jobs(), dataDir, (kind) => addons.linkDriver(kind));
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/Files reach Demo by "demo", which comes with an add-on that is not added on this computer/);
    // A source that is forgotten offers nothing more.
    expect(addons.removeSource(source)).toEqual({ installed: [], offers: [], sources: [] });
  });
});
