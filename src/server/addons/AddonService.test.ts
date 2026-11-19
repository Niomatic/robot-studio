import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OWN_SOURCE, addonIndex, addonManifest } from '@core/addons';
import { printerLinkSpec } from '@core/printerLink';
import type { SliceResult } from '@core/slicing';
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
    }
  });

  it('are offered and not installed; installed, their code runs and what they bring is in effect — also after a restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-studio-addons-own-'));
    try {
      const addons = new AddonService(dir, new Jobs(), OWN);
      await addons.start();
      const offered = await addons.refresh();
      expect(offered.installed).toEqual([]);
      expect(offered.sources).toEqual([{ id: OWN_SOURCE, name: 'Beside Robot Studio' }]);
      expect(offered.offers).toMatchObject([{ id: 'robotstudio.bambu-lab', source: OWN_SOURCE, state: 'new', provides: { printerLinks: [{ kind: 'bambu', label: 'Bambu Lab (LAN)', finds: true }] } }]);
      // Nothing of it is in the app until it is installed.
      expect(printerLinkSpec('bambu')).toBeUndefined();
      expect(addons.linkDriver('bambu')).toBeUndefined();
      expect(addons.finders()).toEqual([]);

      const installed = await addons.install(OWN_SOURCE, 'robotstudio.bambu-lab');
      expect(installed).toMatchObject({ id: 'robotstudio.bambu-lab', name: 'Bambu Lab printers', source: OWN_SOURCE, loaded: true });
      expect(installed.problem).toBeUndefined();
      expect(printerLinkSpec('bambu')).toMatchObject({ label: 'Bambu Lab (LAN)', reach: 'host', key: { label: 'Access code', required: true }, fields: [{ key: 'serial' }, { key: 'ams', kind: 'list', max: 16 }] });
      expect(addons.linkDriver('bambu')).toMatchObject({ kind: 'bambu' });
      expect(addons.finders()).toHaveLength(1);
      expect(addons.state.offers).toMatchObject([{ id: 'robotstudio.bambu-lab', state: 'installed' }]);
      // What was written is the add-on, file for file, and where it came from.
      expect(readdirSync(join(dir, 'addons', 'robotstudio.bambu-lab')).sort()).toEqual(['_installed.json', 'addon.json', 'index.mjs']);

      // Another start of the studio finds it installed and loads it.
      const again = new AddonService(dir, new Jobs(), OWN);
      await again.start();
      expect(again.state.installed).toMatchObject([{ id: 'robotstudio.bambu-lab', loaded: true }]);
      expect(again.linkDriver('bambu')).toMatchObject({ kind: 'bambu' });

      // A file changed after it was installed is not run.
      writeFileSync(join(dir, 'addons', 'robotstudio.bambu-lab', 'index.mjs'), 'export function activate() {}\n');
      const tampered = new AddonService(dir, new Jobs(), OWN);
      await tampered.start();
      expect(tampered.state.installed).toMatchObject([{ id: 'robotstudio.bambu-lab', loaded: false, problem: 'index.mjs is not as it was installed' }]);
      expect(tampered.linkDriver('bambu')).toBeUndefined();
      expect(printerLinkSpec('bambu')).toBeUndefined();

      // Taken out, its files are gone.
      tampered.remove('robotstudio.bambu-lab');
      expect(tampered.state.installed).toEqual([]);
      expect(existsSync(join(dir, 'addons', 'robotstudio.bambu-lab'))).toBe(false);
      expect(() => tampered.remove('robotstudio.bambu-lab')).toThrow(/no installed add-on/);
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
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/index\.mjs of Demo printers is not the file its manifest describes \(size or SHA-256 differs\)\. Nothing was installed/);
    expect(addons.state.installed).toMatchObject([{ id: 'demo.printers', version: '1.1.0', loaded: true }]);
    expect((await addons.linkDriver('demo')!.send({ link: { kind: 'demo', address: 'x' }, printer: 'Demo', name: 'x.gcode', data: new Uint8Array(1), start: false, slice: {}, signal: new AbortController().signal })).note).toBe('sent by 1.1.0');
  });

  it('is not installed when its code does not do what its manifest says, or cannot start', async () => {
    // It gives a driver for a kind its manifest does not declare.
    publish('1.3.0', code('x', 'cloud'));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/could not be loaded, and was not installed: it gives a driver for "cloud", which its manifest does not declare/);
    // It declares a link and gives no driver.
    publish('1.3.1', 'export function activate() {}\n');
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/declares the link "demo" and its code gives no driver for it/);
    // It throws while starting.
    publish('1.3.2', 'export function activate() { throw new Error("no licence"); }\n');
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/was not installed: no licence/);
    // It has no activate at all.
    publish('1.3.3', 'export const nothing = 1;\n');
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/exports no activate\(host\)/);
    // It is for a newer studio.
    publish('1.4.0', code('x'), (manifest) => (manifest.host = 99));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/written for a newer Robot Studio \(host contract 99; this one offers 1\)/);
    // It names a file outside itself.
    publish('1.4.1', code('x'), (manifest) => (manifest.files = [{ ...manifest.files[0], path: '../index.mjs' }]));
    await expect(addons.install(source, 'demo.printers')).rejects.toThrow(/is not the path of a file inside it/);
    // After all that the version that worked is still the one installed and running.
    expect(addons.state.installed).toMatchObject([{ id: 'demo.printers', version: '1.1.0', loaded: true }]);
    expect(printerLinkSpec('demo')).toBeDefined();
    expect(readdirSync(join(dataDir, 'addons')).filter((name) => /\.(new|old)$/.test(name))).toEqual([]);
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
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/Files reach Demo by "demo", which comes with an add-on that is not installed on this computer/);
    // A source that is forgotten offers nothing more.
    expect(addons.removeSource(source)).toEqual({ installed: [], offers: [], sources: [] });
  });
});
