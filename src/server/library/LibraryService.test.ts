import { existsSync, mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { bearingParts } from '@core/library/bearings';
import { setAddedLibraries } from '@core/library/packages';
import { ApprovalBroker } from '../Approvals';
import type { ToolRegistrar } from '../mcp';
import { registerLibraryTools } from '../mcp/libraryTools';
import { ProjectStore } from '../store';
import { LibraryService } from './LibraryService';

/** What the test source serves: path → JSON. A test changes it to publish something else. */
let served: Record<string, unknown> = {};
let server: Server;
let source = '';

const series = (rows: Record<string, number[]> = { T900: [9, 20, 6, 1000] }) => ({ id: 'zz-test', type: 'deep-groove', kind: 'ball', noun: 'ball bearing', subcategory: 'Test ball', summary: 'A bearing for the tests.', closures: ['open', 'ZZ'], source: { title: 'The tests' }, columns: ['d', 'D', 'B', 'C'], rows });
const info = (version = '1.2.0') => ({ id: 'test.extra', name: 'Extra bearings', version, kind: 'mechanical', description: 'For the tests.' });
const spacer = { id: 'test.spacer', name: 'Spacer', category: 'structure', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [5, 5, 5] }, position: [0, 0, 0], color: '#888888', material: 'metal' }] } };

function publish(version = '1.2.0', files: Record<string, unknown> = { 'more.json': { series: [series()] } }, holds: Record<string, string> = { 'more.json': 'bearings' }) {
  served = {
    '/libs/index.json': { format: 'robot-studio-library-index', formatVersion: 1, name: 'Test libraries', packages: [{ ...info(version), manifest: 'extra/library.json' }] },
    '/libs/extra/library.json': { format: 'robot-studio-library', formatVersion: 1, ...info(version), files: Object.keys(files).map((path) => ({ path, holds: holds[path] })) },
    ...Object.fromEntries(Object.entries(files).map(([path, content]) => [`/libs/extra/${path}`, content])),
  };
}

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-libraries-')));
  return { store, libraries: new LibraryService(store) };
}

beforeAll(async () => {
  server = createServer((req, res) => {
    const body = served[req.url ?? ''];
    if (body === undefined) return void res.writeHead(404).end('no');
    res.writeHead(200, { 'content-type': 'application/json' }).end(typeof body === 'string' ? body : JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  source = `http://127.0.0.1:${(server.address() as AddressInfo).port}/libs/index.json`;
});
afterAll(() => server.close());
afterEach(() => setAddedLibraries([]));

describe('library packages from a source (brief 148)', () => {
  it('reads a source, adds a package with one call, and has it again after a restart', async () => {
    publish();
    const { store, libraries } = fixture();
    expect(libraries.state.installed.map((item) => [item.id, item.builtin])).toEqual([['robotstudio.passives', true], ['robotstudio.bearings', true], ['robotstudio.fasteners', true]]);
    expect(libraries.state.installed.map((item) => item.holds)).toEqual(['61 packages of board components', '2,460 bearings', '1,607 fasteners']);
    expect(libraries.state.installed[1].holds).toMatch(/^[\d,]+ bearings$/);
    const count = bearingParts().length;

    // A person types the folder; the index is found in it.
    const added = await libraries.addSource(source.replace('index.json', ''));
    expect(added).toEqual({ url: source, name: 'Test libraries', offers: [{ ...info(), state: 'new' }] });
    expect(store.lookup('bearing.ball.t900zz')).toBeUndefined();

    let changes = 0;
    libraries.on('change', () => changes++);
    const installed = await libraries.install(source, 'test.extra');
    expect(installed).toMatchObject({ id: 'test.extra', version: '1.2.0', builtin: false, source, holds: '2 bearings' });
    expect(changes).toBeGreaterThan(0);
    expect(bearingParts().length).toBe(count + 2);
    expect(store.lookup('bearing.ball.t900zz')?.name).toBe('T900ZZ ball bearing 9×20×6');
    expect(libraries.state.sources[0].offers).toEqual([{ ...info(), state: 'installed' }]);
    expect(libraries.data.map((pkg) => pkg.id)).toEqual(['test.extra']);
    expect(existsSync(join(store.libraryDir, 'packages', 'test.extra.json'))).toBe(true);

    // The app is started again on the same data folder: the package and the source are there, nothing is fetched.
    setAddedLibraries([]);
    served = {};
    const again = new LibraryService(new ProjectStore(store.dataDir));
    expect(again.state.installed.map((item) => item.id)).toEqual(['robotstudio.passives', 'robotstudio.bearings', 'robotstudio.fasteners', 'test.extra']);
    expect(again.state.sources).toEqual([{ url: source }]);
    expect(again.state.problems).toEqual([]);
    expect(bearingParts().length).toBe(count + 2);
  });

  it('offers a newer version, takes it, and takes a package out again — the open project keeps the parts it uses', async () => {
    publish();
    const { store, libraries } = fixture();
    await libraries.addSource(source);
    await libraries.install(source, 'test.extra');
    store.dispatch({ type: 'part.add', moduleId: 'bearing.ball.t900zz' }, 'test');

    publish('1.3.0', { 'more.json': { series: [series({ T900: [9, 20, 6, 1000], T901: [12, 24, 6, 1200] })] } });
    expect((await libraries.refresh(source)).offers).toEqual([{ ...info('1.3.0'), state: 'update' }]);
    expect((await libraries.install(source, 'test.extra')).version).toBe('1.3.0');
    expect(store.lookup('bearing.ball.t901')).toBeDefined();
    expect(libraries.state.installed.filter((item) => item.id === 'test.extra')).toHaveLength(1);

    libraries.remove('test.extra');
    expect(libraries.state.installed.map((item) => item.id)).toEqual(['robotstudio.passives', 'robotstudio.bearings', 'robotstudio.fasteners']);
    expect(libraries.state.sources[0].offers?.[0].state).toBe('new');
    expect(store.lookup('bearing.ball.t901')).toBeUndefined();
    // The bearing the project has is the project's own now, as in its package.
    expect(store.lookup('bearing.ball.t900zz')?.name).toBe('T900ZZ ball bearing 9×20×6');
    expect(store.carried.map((def) => def.id)).toEqual(['bearing.ball.t900zz']);
    expect(() => libraries.remove('robotstudio.bearings')).toThrow('ships with Robot Studio');
    expect(() => libraries.remove('test.extra')).toThrow('no added library');

    libraries.removeSource(source);
    expect(libraries.state.sources).toEqual([]);
  });

  it('puts parts a package lists one by one into the catalogue', async () => {
    publish('1.0.0', { 'parts.json': { modules: [spacer] } }, { 'parts.json': 'modules' });
    const { store, libraries } = fixture();
    await libraries.addSource(source);
    expect((await libraries.install(source, 'test.extra')).holds).toBe('1 part');
    expect(store.catalog.find((def) => def.id === 'test.spacer')).toMatchObject({ name: 'Spacer', source: 'library' });
    libraries.remove('test.extra');
    expect(store.catalog.find((def) => def.id === 'test.spacer')).toBeUndefined();
  });

  it('refuses what is not a sound library, and leaves everything as it was', async () => {
    const { store, libraries } = fixture();
    const count = bearingParts().length;
    await expect(libraries.addSource('http://example.org/index.json')).rejects.toThrow('https');
    served = { '/libs/index.json': 'this is not json' };
    await expect(libraries.addSource(source)).rejects.toThrow('is not JSON');
    served = {};
    await expect(libraries.addSource(source)).rejects.toThrow('answered 404');
    served = { '/libs/index.json': { format: 'robot-studio-library-index', formatVersion: 1, name: 'x', packages: [{ ...info(), manifest: '../outside/library.json' }] } };
    await expect(libraries.addSource(source)).rejects.toThrow('not a path inside');
    expect(libraries.state.sources).toEqual([]);

    // Only a package of a source the person added is ever fetched.
    publish();
    await expect(libraries.install(source, 'test.extra')).rejects.toThrow('not one of the library sources');
    await libraries.addSource(source);
    await expect(libraries.install(source, 'something.else')).rejects.toThrow('offers no library');

    // A file with a path of its own, a series that is not one, a part that is not sound: nothing is kept.
    publish('1.2.0', { 'more.json': { series: [series({ T900: [20, 9, 6, 1000] })] } });
    await expect(libraries.install(source, 'test.extra')).rejects.toThrow('larger than the bore');
    publish('1.2.0', { 'parts.json': { modules: [{ ...spacer, geometry: { primitives: [] } }] } }, { 'parts.json': 'modules' });
    await expect(libraries.install(source, 'test.extra')).rejects.toThrow('not a part this Robot Studio can use');
    publish('1.2.0', { 'parts.json': { modules: [{ ...spacer, id: 'bearing.mounted.kp08' }] } }, { 'parts.json': 'modules' });
    await expect(libraries.install(source, 'test.extra')).rejects.toThrow("Robot Studio's own catalogue");
    served['/libs/extra/library.json'] = { ...(served['/libs/extra/library.json'] as object), id: 'robotstudio.bearings' };
    await expect(libraries.install(source, 'test.extra')).rejects.toThrow('its manifest says');
    expect(libraries.state.installed.map((item) => item.id)).toEqual(['robotstudio.passives', 'robotstudio.bearings', 'robotstudio.fasteners']);
    expect(bearingParts().length).toBe(count);
    expect(existsSync(join(store.libraryDir, 'packages', 'test.extra.json'))).toBe(false);
  });

  it('lets an agent ask for a package of a source — and waits for the person', async () => {
    publish();
    const { store, libraries } = fixture();
    const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
    const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
    const approvals = new ApprovalBroker(() => true);
    registerLibraryTools(tool, libraries, approvals);
    const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Promise<Record<string, any>>;

    expect((await call('list_libraries')).note).toContain('No library source has been added');
    // An agent cannot name an address of its own.
    await expect(call('install_library', { source, id: 'test.extra' })).rejects.toThrow('A person adds a source');
    await libraries.addSource(source);
    expect((await call('list_libraries', { refresh: true })).sources[0].offers[0]).toMatchObject({ id: 'test.extra', state: 'new' });

    const denied = call('install_library', { source, id: 'test.extra' });
    await expect.poll(() => approvals.requests.length).toBe(1);
    expect(approvals.requests[0]).toMatchObject({ kind: 'library', title: 'Add the library Extra bearings' });
    approvals.answer(approvals.requests[0].id, false);
    await expect(denied).rejects.toThrow('did not approve');
    expect(store.lookup('bearing.ball.t900zz')).toBeUndefined();

    const allowed = call('install_library', { source, id: 'test.extra' });
    await expect.poll(() => approvals.requests.length).toBe(1);
    approvals.answer(approvals.requests[0].id, true);
    expect(await allowed).toMatchObject({ id: 'test.extra', holds: '2 bearings' });
    expect(store.lookup('bearing.ball.t900zz')).toBeDefined();
  });
});
