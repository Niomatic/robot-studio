import { afterEach, describe, expect, it } from 'vitest';
import index from '../../../library/index.json';
import { assemblePackage, packageHolds } from './assemble';
import { bearingByDesignation, bearingParts } from './bearings';
import { BUILTIN_FILES, BUILTIN_MANIFESTS } from './builtin';
import { checkLibrary, sourceAddress } from './check';
import { FAMILIES, libraryFootprint } from './electrical';
import { libraryModule } from './index';
import { compareVersions, libraryIndex, libraryPackages, packageManifest, safePath, setAddedLibraries, type LibraryPackage } from './packages';
import { standardModule, standardPart } from './standard';

const manifest = (over: Record<string, unknown> = {}) => ({ format: 'robot-studio-library', formatVersion: 1, id: 'test.extra', name: 'Extra', version: '1.2.0', kind: 'mechanical', description: 'For the tests.', files: [{ path: 'more.json', holds: 'bearings' }], ...over });

const series = (over: Record<string, unknown> = {}) => ({
  id: 'zz-test',
  type: 'deep-groove',
  kind: 'ball',
  noun: 'ball bearing',
  subcategory: 'Test ball',
  summary: 'A bearing for the tests.',
  closures: ['open', 'ZZ'],
  source: { title: 'The tests' },
  columns: ['d', 'D', 'B', 'C'],
  rows: { T900: [9, 20, 6, 1000] },
  ...over,
});

const extra = (files: Record<string, unknown> = { 'more.json': { series: [series()] } }, over: Record<string, unknown> = {}): LibraryPackage => assemblePackage(packageManifest(manifest(over)), (path) => files[path]);

afterEach(() => setAddedLibraries([]));

describe('library packages (brief 148)', () => {
  it('ships its own libraries as packages: the manifests name what is built in, and the index lists the manifests', () => {
    const listed = libraryIndex(index);
    expect(listed.packages.map((item) => item.manifest).sort()).toEqual(Object.keys(BUILTIN_MANIFESTS).sort());
    for (const item of listed.packages) {
      const own = packageManifest(BUILTIN_MANIFESTS[item.manifest]);
      // What the index says of a package is what its manifest says.
      expect({ id: item.id, name: item.name, version: item.version, kind: item.kind, description: item.description }).toEqual({ id: own.id, name: own.name, version: own.version, kind: own.kind, description: own.description });
      expect(own.files.map((file) => file.path).sort()).toEqual(Object.keys(BUILTIN_FILES[item.manifest]).sort());
    }
    expect(libraryPackages().map((pkg) => [pkg.id, pkg.builtin])).toEqual([['robotstudio.passives', true], ['robotstudio.bearings', true], ['robotstudio.fasteners', true]]);
    expect(FAMILIES.map((family) => family.family)).toEqual(['resistor', 'capacitor', 'inductor']);
  });

  it('reads a manifest and an index, and refuses what is not one', () => {
    expect(packageManifest(manifest())).toMatchObject({ id: 'test.extra', version: '1.2.0', files: [{ path: 'more.json', holds: 'bearings' }] });
    expect(() => packageManifest(manifest({ format: 'something' }))).toThrow('not a Robot Studio library');
    expect(() => packageManifest(manifest({ formatVersion: 2 }))).toThrow('format 2');
    expect(() => packageManifest(manifest({ id: 'Bad Id' }))).toThrow('invalid');
    expect(() => packageManifest(manifest({ version: '1.2' }))).toThrow('three numbers');
    expect(() => packageManifest(manifest({ kind: 'other' }))).toThrow('kind');
    expect(() => packageManifest(manifest({ files: [{ path: 'x.json', holds: 'programs' }] }))).toThrow('does not know');
    // A file is beside its manifest: no way out of the folder, no address of its own.
    for (const path of ['../x.json', '/etc/x.json', 'https://example.org/x.json', 'a/../../x.json', 'a\\b.json', '']) expect(() => safePath(path), path).toThrow('not a path inside');
    expect(safePath('mechanical/bearings/ball.json')).toBe('mechanical/bearings/ball.json');
    expect(() => libraryIndex({ format: 'robot-studio-library-index', formatVersion: 1, name: 'x', packages: [{ ...manifest(), manifest: '../library.json' }] })).toThrow('not a path inside');
    expect([compareVersions('1.2.0', '1.10.0'), compareVersions('2.0.0', '1.9.9'), compareVersions('1.0.0', '1.0.0')]).toEqual([-1, 1, 0]);
  });

  it('takes what a person pastes as the address of a source', () => {
    expect(sourceAddress(' https://example.org/libs/index.json ')).toBe('https://example.org/libs/index.json');
    expect(sourceAddress('https://example.org/libs/')).toBe('https://example.org/libs/index.json');
    expect(sourceAddress('https://github.com/someone/robot-parts')).toBe('https://raw.githubusercontent.com/someone/robot-parts/HEAD/index.json');
    expect(sourceAddress('https://github.com/someone/robot-parts/tree/main/library')).toBe('https://raw.githubusercontent.com/someone/robot-parts/main/library/index.json');
    expect(sourceAddress('http://localhost:8123/index.json')).toBe('http://localhost:8123/index.json');
    expect(() => sourceAddress('http://example.org/index.json')).toThrow('https');
    expect(() => sourceAddress('file:///C:/libs/index.json')).toThrow('https');
    expect(() => sourceAddress('https://user:secret@example.org/index.json')).toThrow('password');
    expect(() => sourceAddress('not an address')).toThrow('not an address');
  });

  it('makes the bearings of an added package like its own, and forgets them with it', () => {
    const count = bearingParts().length;
    const pkg = extra();
    setAddedLibraries([pkg]);
    expect(bearingParts().length).toBe(count + 2);
    expect(checkLibrary(pkg)).toMatchObject({ bearings: 2, packages: 0 });
    expect(libraryModule('bearing.ball.t900zz')).toMatchObject({ name: 'T900ZZ ball bearing 9×20×6', source: 'library', specs: { dynamic_load_N: 1000 } });
    expect(bearingByDesignation('T900-2Z')?.def.id).toBe('bearing.ball.t900zz');
    expect(packageHolds(pkg, 2)).toBe('2 bearings');
    expect(packageHolds(pkg, 2, 1614)).toBe('2 bearings · 1,614 fasteners');
    setAddedLibraries([]);
    expect(bearingParts().length).toBe(count);
    expect(libraryModule('bearing.ball.t900zz')).toBeUndefined();
  });

  it('refuses a package that is not sound, and one that brings nothing new', () => {
    expect(() => extra({ 'more.json': { series: [series({ type: 'magnetic' })] } })).toThrow('type "magnetic" is not known');
    expect(() => extra({ 'more.json': { series: [series({ columns: ['d', 'D'] })] } })).toThrow('exactly one of B, T, L');
    expect(() => extra({ 'more.json': { series: [series({ rows: { T900: [20, 9, 6, 1000] } })] } })).toThrow('larger than the bore');
    expect(() => extra({ 'more.json': { series: [series({ rows: { 't 900': [9, 20, 6, 1000] } })] } })).toThrow('designation');
    expect(() => extra({ 'more.json': { series: [series({ source: {} })] } })).toThrow('source.title');
    expect(() => extra({})).toThrow('Library test.extra, more.json');
    // Every bearing in it is already there: the app's own come first.
    const same = extra({ 'more.json': { series: [series({ rows: { '6204': [20, 47, 14, 1] } })] } });
    setAddedLibraries([same]);
    expect(bearingByDesignation('6204')!.def.source).toBe('builtin');
    expect(() => checkLibrary(same)).toThrow('already in the libraries');
    // A package cannot take the place of one of the app's own.
    setAddedLibraries([{ ...extra(), id: 'robotstudio.bearings' }]);
    expect(libraryPackages().filter((pkg) => pkg.id === 'robotstudio.bearings')).toHaveLength(1);
  });

  it('lets a package add a kind of board component to a family, with its land pattern', () => {
    const footprints = { library: 'Test_Lib', source: { url: 'https://example.org', author: 'Tests', license: 'CC0', licenseUrl: 'https://example.org/l', formatVersion: '1' }, footprints: { R_Test: libraryFootprint('Resistor_SMD:R_0603_1608Metric').footprint } };
    const chip = FAMILIES[0].technologies[0];
    const family = { ...FAMILIES[0], technologies: [{ ...chip, id: 'test-film', name: 'Test film resistor', packages: [{ ...chip.packages[0], id: 't0603', label: 'T0603', name: 'T0603 test', footprint: 'Test_Lib:R_Test' }, chip.packages[0]] }] };
    const pkg = extra({ 'r.json': JSON.parse(JSON.stringify(family)), 'f.json': JSON.parse(JSON.stringify(footprints)) }, { kind: 'electrical', files: [{ path: 'r.json', holds: 'electrical-family' }, { path: 'f.json', holds: 'footprints' }] });
    const before = FAMILIES[0].technologies.length;
    setAddedLibraries([pkg]);
    expect(FAMILIES[0].technologies.map((item) => item.id)).toContain('test-film');
    // Its new package is made; the one whose id the app already has stays the app's own.
    expect(checkLibrary(pkg)).toMatchObject({ bearings: 0, packages: 1 });
    expect(standardModule(standardPart({ family: 'resistor', package: 't0603', value: 10e3 }).id)).toMatchObject({ subcategory: chip.subcategory, footprint: { name: 'R_Test' } });
    expect(packageHolds(pkg, 0)).toBe('2 packages of board components');
    setAddedLibraries([]);
    expect(FAMILIES[0].technologies.length).toBe(before);
    expect(() => standardPart({ family: 'resistor', package: 't0603', value: 10e3 })).toThrow('no package');
    expect(() => extra({ 'r.json': { ...family, family: 'diode' } }, { files: [{ path: 'r.json', holds: 'electrical-family' }] })).toThrow('is not one this Robot Studio draws');
  });

  it('takes parts listed one by one through the gate every module goes through', () => {
    const part = { id: 'test.spacer', name: 'Spacer', category: 'structure', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [5, 5, 5] }, position: [0, 0, 0], color: '#888888', material: 'metal' }] } };
    const pkg = extra({ 'parts.json': { modules: [part] } }, { files: [{ path: 'parts.json', holds: 'modules' }] });
    setAddedLibraries([pkg]);
    expect(checkLibrary(pkg).modules).toMatchObject([{ id: 'test.spacer', source: 'library' }]);
    const bad = extra({ 'parts.json': { modules: [{ ...part, geometry: { primitives: [] } }] } }, { files: [{ path: 'parts.json', holds: 'modules' }] });
    setAddedLibraries([bad]);
    expect(() => checkLibrary(bad)).toThrow('part "test.spacer" is not a part this Robot Studio can use');
  });
});
