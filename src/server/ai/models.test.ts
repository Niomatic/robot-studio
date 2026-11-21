import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generatedSource } from '@core/codegen';
import { onnxFile, onnxValue, onnxWeight, policyOnnx } from '@core/testing/onnx';
import { Jobs } from '../jobs/Jobs';
import { unzip } from '../package/archive';
import { runRoot, writeSourceTree } from '../python/sourceTree';
import { ProjectStore } from '../store';
import { ModelHub } from './ModelHub';
import { ModelService } from './ModelService';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerAiTools } from '../mcp/aiTools';

/**
 * The files of the robot's AI models (brief 220): brought into the project's own ai/models/<id>/ folder, read,
 * recorded, taken along with the code of the computer they run on — and downloaded from a hub that is, here, a
 * stand-in on this computer answering as Hugging Face's API does.
 */

let dataDir: string;
let work: string;
let store: ProjectStore;
let models: ModelService;
let hubServer: Server;
let hub: ModelHub;
let asked: string[] = [];

const PI = 'controller.raspberry-pi-5-8gb';
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const policy = policyOnnx();
const REVISION = '0123456789abcdef0123456789abcdef01234567';

function safetensors(): Uint8Array {
  const header = new TextEncoder().encode(JSON.stringify({ 'backbone.weight': { dtype: 'F32', shape: [64, 3, 7, 7], data_offsets: [0, 37632] } }));
  const file = new Uint8Array(8 + header.length + 32);
  new DataView(file.buffer).setBigUint64(0, BigInt(header.length), true);
  file.set(header, 8);
  return file;
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-ai-'));
  work = join(dataDir, 'downloads');
  mkdirSync(join(work, 'detector'), { recursive: true });
  writeFileSync(join(work, 'policy.onnx'), policy);
  writeFileSync(join(work, 'policy.yaml'), 'joint_order: [hip, knee]\n');
  writeFileSync(join(work, 'detector', 'model.safetensors'), safetensors());
  writeFileSync(join(work, 'detector', 'config.json'), JSON.stringify({ architectures: ['DetrForObjectDetection'], model_type: 'detr' }));
  store = new ProjectStore(dataDir);
  store.newProject('Brain Bot', 'test');
  models = new ModelService(store);

  const files: Record<string, Uint8Array> = { 'policy.onnx': policy, 'config.json': new TextEncoder().encode('{"type": "mlp"}'), 'README.md': new TextEncoder().encode('# Walker') };
  const siblings = (damaged: boolean) => Object.entries(files).map(([rfilename, bytes]) => ({ rfilename, size: bytes.length, ...(rfilename.endsWith('.onnx') ? { lfs: { size: bytes.length, sha256: damaged ? 'f'.repeat(64) : sha(bytes) } } : {}) }));
  hubServer = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://hub');
    asked.push(url.pathname + url.search);
    const json = (body: unknown, status = 200) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (url.pathname === '/api/models') {
      const walker = { id: 'acme/walker', pipeline_tag: 'robotics', library_name: 'lerobot', tags: ['onnx', 'license:apache-2.0'], downloads: 1200, likes: 9, lastModified: '2026-10-01T00:00:00.000Z' };
      if (url.searchParams.get('search') === 'walker') return json([walker, { id: 'acme/secret', pipeline_tag: 'object-detection', gated: 'manual' }, { id: 'not a repo' }]);
      if (url.searchParams.get('pipeline_tag') === 'image-segmentation') return json([{ id: 'acme/segmenter', pipeline_tag: 'image-segmentation', downloads: 100 }]);
      if (!url.searchParams.has('search') && !url.searchParams.has('pipeline_tag')) return json([walker, { id: 'acme/segmenter', pipeline_tag: 'image-segmentation', downloads: 100 }]);
    }
    if (url.pathname === '/api/models/acme/walker') return json({ id: 'acme/walker', sha: REVISION, pipeline_tag: 'robotics', library_name: 'lerobot', cardData: { description: ' Returns joint targets\nfrom a robot state. ' }, tags: ['onnx', 'license:apache-2.0'], siblings: siblings(false) });
    if (url.pathname === '/api/models/acme/damaged') return json({ id: 'acme/damaged', sha: REVISION, pipeline_tag: 'robotics', tags: [], siblings: siblings(true) });
    if (url.pathname === '/api/models/acme/elsewhere') return json({ id: 'acme/elsewhere', sha: REVISION, tags: [], siblings: siblings(false) });
    if (url.pathname === '/api/models/acme/secret') return json({ error: 'gated' }, 401);
    // A file is answered with a redirect to where the hub keeps it, as Hugging Face does.
    const file = /^\/acme\/(walker|damaged|elsewhere)\/resolve\/([0-9a-f]+)\/(.+)$/.exec(url.pathname);
    if (file && file[2] === REVISION) return response.writeHead(302, { location: file[1] === 'elsewhere' ? `http://files.example.invalid/${file[3]}` : `/store/${file[3]}` }).end();
    const stored = /^\/store\/(.+)$/.exec(url.pathname);
    if (stored && files[stored[1]!]) return response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(Buffer.from(files[stored[1]!]!));
    json({ error: 'not found' }, 404);
  });
  await new Promise<void>((ready) => hubServer.listen(0, '127.0.0.1', ready));
  hub = new ModelHub(store, models, new Jobs(), { base: `http://127.0.0.1:${(hubServer.address() as AddressInfo).port}` });
});

afterAll(async () => {
  await new Promise((closed) => hubServer.close(closed));
  rmSync(dataDir, { recursive: true, force: true });
});

const model = (id: string) => store.project.aiModels?.find((m) => m.id === id);

describe('a model brought in from this computer', () => {
  it('is copied into the project, read, and recorded with what it reads and gives', async () => {
    const result = await models.add({ name: 'Walking policy', task: 'policy', files: [{ from: join(work, 'policy.onnx') }, { from: join(work, 'policy.yaml') }] }, 'test');
    expect(result).toMatchObject({ id: 'walking-policy', file: 'policy.onnx', format: 'onnx', added: ['policy.onnx', 'policy.yaml'] });
    const dir = models.dir('walking-policy');
    expect(dir).toBe(join(store.folderPath, 'ai', 'models', 'walking-policy'));
    expect(readFileSync(join(dir, 'policy.onnx')).equals(Buffer.from(policy))).toBe(true);
    expect(model('walking-policy')).toMatchObject({
      name: 'Walking policy',
      task: 'policy',
      // Where it came from on this computer is not kept: only what the file was called.
      origin: { kind: 'file', name: 'policy.onnx' },
      main: 'policy.onnx',
      inputs: [{ name: 'obs', dtype: 'float32', shape: ['batch', 48] }],
      outputs: [{ name: 'actions', dtype: 'float32', shape: ['?', 18] }],
      parameters: 256 * 48 + 256,
      opset: 17,
      producer: 'pytorch 2.5.1',
    });
    expect(model('walking-policy')!.files).toEqual([{ path: 'policy.onnx', bytes: policy.length, sha256: sha(policy) }, { path: 'policy.yaml', bytes: statSync(join(work, 'policy.yaml')).size, sha256: sha(readFileSync(join(work, 'policy.yaml'))) }]);
    expect(JSON.stringify(store.project.aiModels)).not.toContain('downloads');
    expect(models.state().missing).toEqual({});
    expect(models.list()[0]).toMatchObject({ id: 'walking-policy', inputs: ['obs · float32 [batch, 48]'], parameters: '13 thousand', runsOn: null });
  });

  it('takes a folder whole, and the architecture from the configuration beside the weights', async () => {
    const result = await models.add({ folder: join(work, 'detector'), task: 'vision' }, 'test');
    expect(result).toMatchObject({ id: 'model', name: 'Model', format: 'safetensors' });
    expect(model('model')).toMatchObject({ architecture: 'DetrForObjectDetection', parameters: 64 * 3 * 7 * 7, precision: 'float32', main: 'model.safetensors' });
    expect(model('model')!.inputs).toBeUndefined();
  });

  it('says which file an ONNX model keeps its weights in, until that file is added to it', async () => {
    const split = onnxFile({ inputs: [onnxValue('image', 2, [1, 3, 224, 224])], outputs: [onnxValue('depth', 1, [1, 224, 224])], weights: [onnxWeight('w', [1000, 1000], { external: 'depth.onnx_data' })] });
    writeFileSync(join(work, 'depth.onnx'), split);
    writeFileSync(join(work, 'depth.onnx_data'), new Uint8Array(4096));
    await models.add({ id: 'depth', name: 'Depth', task: 'vision', files: [{ from: join(work, 'depth.onnx') }] }, 'test');
    expect(model('depth')).toMatchObject({ missing: ['depth.onnx_data'], parameters: 1_000_000 });
    const more = await models.add({ id: 'depth', files: [{ from: join(work, 'depth.onnx_data') }] }, 'test');
    expect(more).toMatchObject({ id: 'depth', name: 'Depth', added: ['depth.onnx_data'] });
    expect(model('depth')!.missing).toBeUndefined();
    expect(model('depth')!.files.map((f) => f.path)).toEqual(['depth.onnx', 'depth.onnx_data']);
    expect(model('depth')).toMatchObject({ task: 'vision', origin: { kind: 'file', name: 'depth.onnx' } });
  });

  it('refuses what is not there, and writes nothing when the project would not take it', async () => {
    await expect(models.add({ files: [{ from: 'policy.onnx' }] }, 'test')).rejects.toThrow(/absolute path/);
    await expect(models.add({ files: [{ from: join(work, 'gone.onnx') }] }, 'test')).rejects.toThrow(/not found/);
    await expect(models.add({ name: 'x' }, 'test')).rejects.toThrow(/Give the model its files/);
    writeFileSync(join(work, 'broken.onnx'), 'this is not protobuf');
    await expect(models.add({ id: 'broken', files: [{ from: join(work, 'broken.onnx') }] }, 'test')).rejects.toThrow(/not an ONNX model/);
    await expect(models.add({ id: 'elsewhere', files: [{ from: join(work, 'policy.onnx') }], runsOn: 'no such part' }, 'test')).rejects.toThrow(/does not exist/);
    expect(existsSync(models.dir('broken'))).toBe(false);
    expect(existsSync(models.dir('elsewhere'))).toBe(false);
  });

  it('goes with the code of the computer it runs on, and leaves the run folder when it is taken off', () => {
    const pi = store.dispatch({ type: 'part.add', moduleId: PI }, 'test').id as string;
    store.dispatch({ type: 'ai.model.set', id: 'walking-policy', runsOn: pi }, 'test');
    expect(generatedSource(store.project, store.lookup, pi, 'robot_ai.py')).toContain('"file": "models/walking-policy/policy.onnx",');
    const tree = () => writeSourceTree(runRoot(dataDir), store.project, store.lookup, pi, models.deployFiles(pi));
    const first = tree();
    expect(first.files).toEqual(expect.arrayContaining(['robot_ai.py', 'models/walking-policy/policy.onnx', 'models/walking-policy/policy.yaml']));
    const copy = join(first.dir, 'models', 'walking-policy', 'policy.onnx');
    expect(readFileSync(copy).equals(Buffer.from(policy))).toBe(true);
    // A program that writes into its run folder does not reach the project's own file: it is a copy, left alone while it is the same.
    writeFileSync(join(first.dir, 'main.py.bak'), 'left over');
    const before = statSync(copy);
    tree();
    expect(statSync(copy).ino).toBe(before.ino);
    expect(existsSync(join(first.dir, 'main.py.bak'))).toBe(false);
    store.dispatch({ type: 'ai.model.set', id: 'walking-policy', runsOn: null }, 'test');
    expect(tree().files.some((f) => f.startsWith('models/'))).toBe(false);
    expect(existsSync(join(first.dir, 'models', 'walking-policy'))).toBe(false);
    store.dispatch({ type: 'ai.model.set', id: 'walking-policy', runsOn: pi }, 'test');
  });

  it('is read again after its file was replaced on disk', () => {
    writeFileSync(join(models.dir('walking-policy'), 'policy.onnx'), onnxFile({ inputs: [onnxValue('obs', 1, [1, 60])], outputs: [onnxValue('actions', 1, [1, 12])] }));
    models.reread('walking-policy', 'test');
    expect(model('walking-policy')).toMatchObject({ inputs: [{ name: 'obs', dtype: 'float32', shape: [1, 60] }], parameters: 0 });
    // Its checksum is of the file it was brought in as: a file replaced by hand has none until it is known again.
    expect(model('walking-policy')!.files[0]).toEqual({ path: 'policy.onnx', bytes: statSync(join(models.dir('walking-policy'), 'policy.onnx')).size, sha256: sha(policy) });
  });

  it('travels in the exported project, and stays on disk when it is taken out — until its files are deleted too', () => {
    const archive = join(dataDir, 'brain.robotstudio');
    expect(store.exportArchive(archive).missing).toEqual([]);
    expect(Object.keys(unzip(readFileSync(archive))).filter((path) => path.startsWith('ai/')).sort()).toEqual(['ai/models.json', 'ai/models/depth/depth.onnx', 'ai/models/depth/depth.onnx_data', 'ai/models/model/config.json', 'ai/models/model/model.safetensors', 'ai/models/walking-policy/policy.onnx', 'ai/models/walking-policy/policy.yaml']);
    expect(models.remove('Depth', false, 'test')).toMatchObject({ removed: 'depth' });
    expect(existsSync(join(models.dir('depth'), 'depth.onnx'))).toBe(true);
    store.undo('test');
    expect(model('depth')).toBeDefined();
    models.remove('depth', true, 'test');
    expect(existsSync(models.dir('depth'))).toBe(false);
  });
});

describe('a model taken from a hub', () => {
  it('is searched for, and says what a hit is for', async () => {
    expect(await hub.search('walker')).toEqual([
      { repo: 'acme/walker', pipeline: 'robotics', task: 'policy', library: 'lerobot', tags: ['onnx', 'license:apache-2.0'], downloads: 1200, likes: 9, updated: '2026-10-01T00:00:00.000Z', gated: false },
      { repo: 'acme/secret', pipeline: 'object-detection', task: 'vision', gated: true },
    ]);
    await expect(hub.search('')).rejects.toThrow(/Say what to look for/);
  });

  it('browses popular models in one bounded request, with or without a pipeline', async () => {
    asked = [];
    expect((await hub.search(undefined, undefined, 1)).map((hit) => hit.repo)).toEqual(['acme/walker']);
    expect(asked).toHaveLength(1);
    const popular = new URL(asked[0]!, 'http://hub');
    expect(popular.pathname).toBe('/api/models');
    expect(Object.fromEntries(popular.searchParams)).toMatchObject({ sort: 'downloads', direction: '-1', limit: '1' });
    expect(popular.searchParams.has('search')).toBe(false);
    expect(popular.searchParams.getAll('expand')).toEqual(expect.arrayContaining(['downloads', 'library_name', 'pipeline_tag', 'tags']));
    expect((await hub.search('', 'image-segmentation', 100)).map((hit) => hit.repo)).toEqual(['acme/segmenter']);
    const filtered = new URL(asked[1]!, 'http://hub');
    expect(Object.fromEntries(filtered.searchParams)).toMatchObject({ limit: '50', pipeline_tag: 'image-segmentation' });
    expect(filtered.searchParams.has('search')).toBe(false);
  });

  it('lists a model\'s files at an exact revision, and the ones a model is usually used with', async () => {
    const info = await hub.repo('https://huggingface.co/acme/walker');
    expect(info).toMatchObject({ repo: 'acme/walker', revision: REVISION, license: 'apache-2.0', task: 'policy', library: 'lerobot', description: 'Returns joint targets from a robot state.', suggested: ['policy.onnx', 'config.json'] });
    expect(info.files.map((f) => f.path)).toEqual(['policy.onnx', 'config.json', 'README.md']);
    await expect(hub.repo('acme/secret')).rejects.toThrow(/private or gated/);
    await expect(hub.repo('acme/nothing')).rejects.toThrow(/not found/);
    await expect(hub.repo('../etc')).rejects.toThrow(/not a model of Hugging Face/);
  });

  it('is downloaded into the project, checked against the hub\'s checksum, read and recorded with where it came from', async () => {
    asked = [];
    const result = await hub.download({ repo: 'acme/walker' }, 'test');
    expect(result).toMatchObject({ id: 'walker', format: 'onnx', added: ['policy.onnx', 'config.json'] });
    expect(asked).toContain(`/acme/walker/resolve/${REVISION}/policy.onnx`);
    expect(model('walker')).toMatchObject({ name: 'walker', task: 'policy', license: 'apache-2.0', origin: { kind: 'hub', hub: 'huggingface', repo: 'acme/walker', revision: REVISION }, architecture: 'mlp', inputs: [{ name: 'obs', dtype: 'float32', shape: ['batch', 48] }] });
    expect(model('walker')!.files[0]).toEqual({ path: 'policy.onnx', bytes: policy.length, sha256: sha(policy) });
    expect(readFileSync(join(models.dir('walker'), 'policy.onnx')).equals(Buffer.from(policy))).toBe(true);
    expect(existsSync(join(models.dir('walker'), 'policy.onnx.part'))).toBe(false);
    // The same model again is the same model; another repository under its id is refused.
    await hub.download({ repo: 'acme/walker', files: ['policy.onnx'] }, 'test');
    expect(store.project.aiModels!.filter((m) => m.id === 'walker')).toHaveLength(1);
    await expect(hub.download({ repo: 'acme/damaged', id: 'walker' }, 'test')).rejects.toThrow(/already has a model "walker"/);
  });

  it('records nothing and leaves nothing behind when a file is not what the hub states, or would come from elsewhere', async () => {
    await expect(hub.download({ repo: 'acme/damaged' }, 'test')).rejects.toThrow(/does not have the checksum/);
    expect(model('damaged')).toBeUndefined();
    expect(existsSync(join(models.dir('damaged'), 'policy.onnx'))).toBe(false);
    expect(existsSync(join(models.dir('damaged'), 'policy.onnx.part'))).toBe(false);
    await expect(hub.download({ repo: 'acme/elsewhere' }, 'test')).rejects.toThrow(/not one of its own hosts/);
    await expect(hub.download({ repo: 'acme/walker', files: ['weights.bin'], id: 'other' }, 'test')).rejects.toThrow(/has no file "weights.bin"/);
    expect(model('elsewhere')).toBeUndefined();
  });
});

describe('an agent at the AI place (MCP)', () => {
  const asked: { kind: string; title: string; detail: string }[] = [];
  let allow = true;
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as any;

  beforeAll(() => {
    const approvals = { require: async (kind: string, title: string, detail: string) => { asked.push({ kind, title, detail }); if (!allow) throw new Error('The person at the window said no.'); } };
    const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
    registerAiTools(tool, { store, approvals } as unknown as McpContext, models, hub, (cmd: Command) => store.dispatch(cmd, 'mcp'));
  });

  it('is told the models, the rules, and where a model may run', () => {
    const { models: listed, rules } = call('list_ai_models');
    expect(listed.map((m: any) => m.id)).toEqual(expect.arrayContaining(['walking-policy', 'walker']));
    expect(rules.formats.onnx).toMatch(/read by Robot Studio/);
    expect(rules.formats.gguf).toMatch(/not read/);
    expect(rules.runsOn).toEqual([expect.objectContaining({ module: expect.stringContaining('Raspberry Pi 5') })]);
  });

  it('brings a model in only after the person\'s yes, and says what it would copy', async () => {
    allow = false;
    await expect(call('import_ai_model', { name: 'Grasp', task: 'policy', files: [{ from: join(work, 'policy.onnx') }] })).rejects.toThrow(/said no/);
    expect(model('grasp')).toBeUndefined();
    expect(asked.at(-1)).toMatchObject({ kind: 'files', title: 'Bring in the model Grasp' });
    expect(asked.at(-1)!.detail).toContain(join(work, 'policy.onnx'));
    allow = true;
    expect(await call('import_ai_model', { name: 'Grasp', task: 'policy', files: [{ from: join(work, 'policy.onnx') }] })).toMatchObject({ id: 'grasp', format: 'onnx' });
    await expect(call('import_ai_model', { name: 'Nothing' })).rejects.toThrow(/Give the model its files/);
  });

  it('says what a model is, puts it on a computer with what it needs, and takes it out', () => {
    const pi = store.project.parts.find((p) => p.moduleId === PI)!.id;
    expect(call('set_ai_model', { id: 'Grasp', runsOn: pi, needs: { memory_GB: 12 }, notes: 'Measured on the bench.' })).toMatchObject({ id: 'grasp', runsOn: pi });
    // The budget of the computer it runs on holds it to what it states: 12 GB on a board of 8.
    expect(call('list_ai_models').models.find((m: any) => m.id === 'grasp')).toMatchObject({ runsOn: pi, needs: { memory_GB: 12 } });
    expect(() => call('set_ai_model', { id: 'grasp', runsOn: 'nothing' })).toThrow(/does not exist/);
    expect(call('remove_ai_model', { id: 'grasp', deleteFiles: true })).toMatchObject({ removed: 'grasp', filesOnDisk: 'deleted' });
    expect(existsSync(models.dir('grasp'))).toBe(false);
  });

  it('searches the hub, reads a model of it, and downloads it only after the person\'s yes — told what, how large, under which licence', async () => {
    expect((await call('search_model_hub', { query: 'walker' })).models[0]).toMatchObject({ repo: 'acme/walker', task: 'policy' });
    expect((await call('search_model_hub', { limit: 1 })).models).toMatchObject([{ repo: 'acme/walker', library: 'lerobot' }]);
    expect((await call('get_hub_model', { repo: 'acme/walker' })).files[0]).toEqual({ path: 'policy.onnx', size: `${policy.length} B`, bytes: policy.length });
    allow = false;
    await expect(call('download_hub_model', { repo: 'acme/walker', id: 'walker-b' })).rejects.toThrow(/said no/);
    expect(asked.at(-1)).toMatchObject({ kind: 'model-download', title: 'Download the model acme/walker' });
    expect(asked.at(-1)!.detail).toMatch(/2 files \(.*\) of acme\/walker from huggingface\.co .* Its licence: apache-2\.0\./);
    expect(model('walker-b')).toBeUndefined();
    allow = true;
    await expect(call('download_hub_model', { repo: 'acme/walker', revision: 'stale', id: 'walker-b' })).rejects.toThrow(/changed on Hugging Face/);
    expect(model('walker-b')).toBeUndefined();
    expect(await call('download_hub_model', { repo: 'acme/walker', id: 'walker-b', name: 'Walker B' })).toMatchObject({ id: 'walker-b', name: 'Walker B' });
  });
});
