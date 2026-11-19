import { afterEach, describe, expect, it } from 'vitest';
import { ADDON_HOST, NO_ADDONS, addonIndex, addonLinks, addonManifest, addonPath, addonSlicers, normalizeAddonSlicer, offerOfLink, offerOfSlicer, providesText, type AddonsState } from './addons';
import { BUILTIN_LINKS, normalizeLinkSpec, normalizePrinterLink, printerLinkSpec, printerLinkSpecs, setAddonLinks } from './printerLink';
import { normalizeMachine, normalizeWorkshop } from './workshop';

const SHA = 'a'.repeat(64);
const LINK = { kind: 'acme', label: 'Acme (LAN)', what: 'an Acme printer on the local network', reach: 'host', example: '192.168.1.70', key: { label: 'Access code', hint: 'As its screen shows it' }, canStart: true, fields: [{ key: 'serial', label: 'Serial number', pattern: '^[A-Z0-9]{6,}$' }, { key: 'trays', label: 'Trays', kind: 'list', max: 4, item: 'Tray', of: 'material' }] };
const MANIFEST = { format: 'robot-studio-addon', formatVersion: 1, id: 'acme.printers', name: 'Acme printers', version: '1.2.0', description: 'Reaches Acme printers.', publisher: 'Acme', host: 1, main: 'index.mjs', files: [{ path: 'index.mjs', bytes: 120, sha256: SHA }, { path: 'lib/wire.mjs', bytes: 40, sha256: SHA }], provides: { printerLinks: [LINK] } };

afterEach(() => setAddonLinks([]));

describe('the manifest of an add-on', () => {
  it('is read whole: what it is, its files with their sizes and checksums, and what it brings as data', () => {
    const manifest = addonManifest(MANIFEST);
    expect(manifest).toMatchObject({ id: 'acme.printers', version: '1.2.0', host: 1, main: 'index.mjs', files: [{ path: 'index.mjs', bytes: 120 }, { path: 'lib/wire.mjs' }] });
    // A key asked for is required unless it says otherwise; a list has its limits.
    expect(manifest.provides.printerLinks).toEqual([{ kind: 'acme', label: 'Acme (LAN)', what: 'an Acme printer on the local network', reach: 'host', example: '192.168.1.70', canStart: true, key: { label: 'Access code', hint: 'As its screen shows it', required: true }, fields: [{ key: 'serial', label: 'Serial number', pattern: '^[A-Z0-9]{6,}$' }, { key: 'trays', label: 'Trays', kind: 'list', max: 4, item: 'Tray', of: 'material' }] }]);
    expect(providesText(manifest.provides)).toEqual(['Printer link: Acme (LAN)']);
  });

  it('is refused when it is not one, names a file outside itself, or brings what this studio does not know', () => {
    expect(() => addonManifest({ ...MANIFEST, format: 'robot-studio-library' })).toThrow(/not the manifest of a Robot Studio add-on/);
    expect(() => addonManifest({ ...MANIFEST, formatVersion: 2 })).toThrow(/format 2/);
    expect(() => addonManifest({ ...MANIFEST, id: 'Acme Printers' })).toThrow(/id is its publisher and its name/);
    expect(() => addonManifest({ ...MANIFEST, version: '1.2' })).toThrow(/three numbers/);
    expect(() => addonManifest({ ...MANIFEST, host: undefined })).toThrow(/which host contract/);
    for (const path of ['../evil.mjs', '/etc/x.mjs', 'C:\\x.mjs', 'a//b.mjs', 'a/./b.mjs', 'addon.json']) expect(() => addonManifest({ ...MANIFEST, files: [{ path, bytes: 1, sha256: SHA }], main: path })).toThrow(/is not the path of a file inside it/);
    expect(() => addonManifest({ ...MANIFEST, files: [{ path: 'index.mjs', bytes: 1, sha256: 'abc' }] })).toThrow(/its size in bytes and its SHA-256/);
    expect(() => addonManifest({ ...MANIFEST, main: 'other.mjs' })).toThrow(/"main" is the ES module/);
    expect(() => addonManifest({ ...MANIFEST, main: 'lib/wire.js', files: [{ path: 'lib/wire.js', bytes: 1, sha256: SHA }] })).toThrow(/"main" is the ES module/);
    expect(() => addonManifest({ ...MANIFEST, provides: { camDrivers: [] } })).toThrow(/provides "camDrivers", which this Robot Studio does not know/);
    expect(addonPath('lib/wire.mjs')).toBe(true);
    expect(addonPath('lib\\wire.mjs')).toBe(false);
  });

  it('cannot take the place of a link of the app, nor reach beyond the local network', () => {
    expect(() => normalizeLinkSpec({ ...LINK, kind: 'folder' })).toThrow(/"folder" is a link of Robot Studio's own/);
    expect(() => normalizeLinkSpec({ ...LINK, kind: 'Acme!' })).toThrow(/short lowercase word/);
    // A folder is the app's own way; an add-on's printer is a host or a web address of the local network.
    expect(() => normalizeLinkSpec({ ...LINK, reach: 'folder' })).toThrow(/"host".*or "web"/);
    expect(() => normalizeLinkSpec({ ...LINK, fields: [{ key: 'serial', label: 'Serial', pattern: '([' }] })).toThrow(/pattern that is not a regular expression/);
    expect(() => normalizeLinkSpec({ ...LINK, fields: [{ key: 'a', label: 'A' }, { key: 'a', label: 'B' }] })).toThrow(/names a field twice/);
    expect(() => addonManifest({ ...MANIFEST, provides: { printerLinks: [LINK, LINK] } })).toThrow(/names a kind of link twice/);
  });
});

describe('a slicer an add-on declares', () => {
  const ASSET = { file: 'Acme_Slicer_3.1.0.zip', url: 'https://example.org/acme/releases/Acme_Slicer_3.1.0.zip', sha256: SHA, size: 150_000_000, folder: 'AcmeSlicer-3.1.0', flat: true };
  const SLICER = { id: 'acmeslicer', name: 'Acme Slicer', what: 'A slicer for Acme printers.', compensation: 'two', example: { vendor: 'Acme', model: 'Acme One' }, plates: [{ name: 'Smooth Plate', is: 'smooth' }], program: { version: '3.1.0', source: 'example.org/acme', licence: 'AGPL-3.0', exe: 'acme-slicer', env: 'ROBOT_STUDIO_ACMESLICER', installed: ['Acme Slicer'], assets: { 'win32-x64': ASSET } } };

  it('is read whole: what it is, how a calibration is told to it, its plates, and the pinned program it runs', () => {
    expect(ADDON_HOST).toBe(2);
    const manifest = addonManifest({ ...MANIFEST, host: 2, provides: { slicers: [SLICER] } });
    expect(manifest.provides.slicers).toEqual([SLICER]);
    expect(providesText(manifest.provides)).toEqual(['Slicer: Acme Slicer']);
    // What a source's index says of it is told the same way.
    expect(providesText({ slicers: [{ name: 'Acme Slicer' }], printerLinks: [{ label: 'Acme (LAN)' }] })).toEqual(['Slicer: Acme Slicer', 'Printer link: Acme (LAN)']);
  });

  it('cannot take PrusaSlicer\'s place, and names a program that is fetched over https and held to its checksum', () => {
    expect(() => normalizeAddonSlicer({ ...SLICER, id: 'prusaslicer' })).toThrow(/is Robot Studio's own slicer/);
    expect(() => normalizeAddonSlicer({ ...SLICER, id: 'Acme Slicer' })).toThrow(/short lowercase word/);
    expect(() => normalizeAddonSlicer({ ...SLICER, compensation: 'three' })).toThrow(/"one" number for every wall, or "two"/);
    expect(() => normalizeAddonSlicer({ ...SLICER, plates: [{ name: 'Smooth Plate' }] })).toThrow(/needs its name and what tells it apart/);
    const program = (change: object) => ({ ...SLICER, program: { ...SLICER.program, ...change } });
    expect(() => normalizeAddonSlicer(program({ exe: '../acme-slicer' }))).toThrow(/names its program/);
    expect(() => normalizeAddonSlicer(program({ env: 'PATH' }))).toThrow(/"env" is a variable of Robot Studio's own/);
    expect(() => normalizeAddonSlicer(program({ installed: ['..'] }))).toThrow(/as plain names/);
    for (const asset of [{ ...ASSET, url: 'http://example.org/acme/x.zip' }, { ...ASSET, url: 'https://user:secret@example.org/acme/x.zip' }, { ...ASSET, sha256: 'abc' }, { ...ASSET, size: 0 }, { ...ASSET, folder: '../tools' }, { ...ASSET, file: 'a/b.zip' }]) expect(() => normalizeAddonSlicer(program({ assets: { 'win32-x64': asset } }))).toThrow(/its program for win32-x64 needs/);
    // The person is told where the program comes from: it is fetched from there, and from nowhere else.
    for (const url of ['https://example.org/other/x.zip', 'https://example.net/acme/x.zip', 'https://example.org/acme-mirror/x.zip']) expect(() => normalizeAddonSlicer(program({ assets: { 'win32-x64': { ...ASSET, url } } }))).toThrow(/is not fetched from the source it names \(example\.org\/acme\)/);
    expect(() => addonManifest({ ...MANIFEST, provides: { slicers: [SLICER, SLICER] } })).toThrow(/names a slicer twice/);
  });

  it('is in effect while its add-on\'s code runs — without its program, which a window has no use for — and is offered while it is not added', () => {
    const state = (loaded: boolean): AddonsState => ({
      installed: [{ id: 'acme.slicer', name: 'Acme slicer', version: '1.0.0', description: 'x', source: 'own', bytes: 1, loaded, provides: { slicers: [normalizeAddonSlicer(SLICER)] } }],
      offers: [{ id: 'other.slicer', name: 'Other slicer', version: '1.0.0', description: 'x', bytes: 1, source: 'own', state: 'new', provides: { slicers: [{ id: 'otherslicer', name: 'Other Slicer' }] } }],
      sources: [],
    });
    expect(addonSlicers(state(true))).toEqual([{ id: 'acmeslicer', name: 'Acme Slicer', what: 'A slicer for Acme printers.', compensation: 'two', example: { vendor: 'Acme', model: 'Acme One' }, plates: [{ name: 'Smooth Plate', is: 'smooth' }] }]);
    expect(addonSlicers(state(false))).toEqual([]);
    expect(offerOfSlicer(state(true), 'otherslicer')?.id).toBe('other.slicer');
    expect(offerOfSlicer(state(true), 'acmeslicer')).toBeUndefined();
  });
});

describe('the index of a source of add-ons', () => {
  it('lists what is offered, and leaves out an entry that is not well-formed', () => {
    const index = addonIndex({ format: 'robot-studio-addons', formatVersion: 1, name: 'Acme add-ons', addons: [{ id: 'acme.printers', name: 'Acme printers', version: '1.2.0', description: 'Reaches Acme printers.', manifest: 'printers/addon.json', bytes: 160, provides: { printerLinks: [{ kind: 'acme', label: 'Acme (LAN)', finds: true }] } }, { id: 'acme.bad', name: 'Bad', version: '1.0.0', description: 'x', manifest: '../addon.json' }, { name: 'No id' }] });
    expect(index).toEqual({ name: 'Acme add-ons', addons: [{ id: 'acme.printers', name: 'Acme printers', version: '1.2.0', description: 'Reaches Acme printers.', manifest: 'printers/addon.json', bytes: 160, provides: { printerLinks: [{ kind: 'acme', label: 'Acme (LAN)', finds: true }] } }] });
    expect(() => addonIndex({ format: 'robot-studio-library', formatVersion: 1, addons: [] })).toThrow(/not an index of Robot Studio add-ons/);
  });
});

describe('the kinds of printer link in effect', () => {
  const state = (loaded: boolean): AddonsState => ({ ...NO_ADDONS, installed: [{ id: 'acme.printers', name: 'Acme printers', version: '1.2.0', description: 'x', source: 'own', bytes: 160, provides: addonManifest(MANIFEST).provides, loaded }], offers: [{ id: 'other.printers', name: 'Other', version: '1.0.0', description: 'x', bytes: 10, provides: { printerLinks: [{ kind: 'other', label: 'Other' }] }, source: 'own', state: 'new' }] });

  it('are the app\'s own, and those of the add-ons whose code is running', () => {
    expect(printerLinkSpecs().map((spec) => spec.kind)).toEqual(['folder', 'prusalink', 'octoprint', 'moonraker']);
    expect(printerLinkSpec('acme')).toBeUndefined();
    setAddonLinks(addonLinks(state(true)));
    expect(printerLinkSpecs().map((spec) => spec.kind)).toEqual(['folder', 'prusalink', 'octoprint', 'moonraker', 'acme']);
    expect(printerLinkSpec('acme')).toMatchObject({ label: 'Acme (LAN)', reach: 'host' });
    // An add-on that is installed and could not be loaded brings nothing.
    setAddonLinks(addonLinks(state(false)));
    expect(printerLinkSpec('acme')).toBeUndefined();
    // Nothing put in effect can stand in for a link of the app.
    setAddonLinks([{ ...BUILTIN_LINKS[0], label: 'Not a folder' }]);
    expect(printerLinkSpec('folder')?.label).toBe('A folder');
    expect(offerOfLink(state(true), 'other')?.id).toBe('other.printers');
    expect(offerOfLink(state(true), 'acme')).toBeUndefined();
  });

  it('hold a link to the fields its kind names, on the local network only', () => {
    setAddonLinks(addonLinks(state(true)));
    expect(normalizePrinterLink({ kind: 'acme', address: 'http://192.168.1.70:8080/x', fields: { serial: 'AB1234', trays: ['PLA', ' ', 'PETG', ''] } })).toEqual({ kind: 'acme', address: '192.168.1.70', fields: { serial: 'AB1234', trays: ['PLA', '', 'PETG'] } });
    expect(normalizePrinterLink({ kind: 'acme', address: 'acme.local', fields: { serial: '', trays: [] } })).toEqual({ kind: 'acme', address: 'acme.local' });
    expect(() => normalizePrinterLink({ kind: 'acme', address: '192.168.1.70', fields: { serial: 'ab' } })).toThrow(/link\.fields\.serial is not a serial number/);
    expect(() => normalizePrinterLink({ kind: 'acme', address: '192.168.1.70', fields: { trays: ['a', 'b', 'c', 'd', 'e'] } })).toThrow(/a list of at most 4/);
    expect(() => normalizePrinterLink({ kind: 'acme', address: '192.168.1.70', fields: { colour: 'red' } })).toThrow(/link\.fields\.colour is not something a Acme \(LAN\) link holds: it holds serial, trays/);
    expect(() => normalizePrinterLink({ kind: 'acme', address: '8.8.8.8' })).toThrow(/not an address of the local network/);
    // The app's own kinds hold nothing beside their address.
    expect(() => normalizePrinterLink({ kind: 'prusalink', address: '192.168.1.50', fields: { serial: 'X' } })).toThrow(/not something a PrusaLink link holds/);
  });

  it('keep a stored link whose add-on is not added here, and refuse to set one', () => {
    const stored = { kind: 'acme', address: '192.168.1.70', fields: { serial: 'AB1234', trays: ['PLA'] } };
    // Set anew, a kind nothing brings is refused with where such kinds come from.
    expect(() => normalizePrinterLink(stored)).toThrow(/link\.kind is one of folder, prusalink, octoprint, moonraker\. A printer that is reached its maker's own way gets its link from an add-on/);
    // Read from the workshop's own file it is kept as it is — still on the local network only.
    expect(normalizePrinterLink(stored, true)).toEqual(stored);
    expect(() => normalizePrinterLink({ ...stored, address: 'printer.example.com' }, true)).toThrow(/not an address of the local network/);
    const workshop = normalizeWorkshop({ machines: [{ name: 'Acme One', kind: 'printer', size: [200, 200, 200], link: stored }] });
    expect(workshop.machines[0].link).toEqual(stored);
    // A change of the machine that does not touch its link carries it over; a new link of that kind is refused.
    expect(normalizeMachine({ id: 'acme-one', name: 'The Acme' }, workshop.machines[0]).link).toEqual(stored);
    expect(() => normalizeMachine({ id: 'acme-one', link: { kind: 'acme', address: '192.168.1.71' } }, workshop.machines[0])).toThrow(/gets its link from an add-on/);
    expect(normalizeMachine({ id: 'acme-one', link: null }, workshop.machines[0]).link).toBeUndefined();
  });
});
