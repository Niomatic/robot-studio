import { describe, expect, it } from 'vitest';
import { runChecks } from '../checks';
import { generatedSource } from '../codegen';
import { scopeOfCommand } from '../history';
import { packProject, readManifest, toJson, unpackProject } from '../package';
import { makeLookup } from '../project';
import { buildArm } from '../testing/arm';
import { onnxFile, onnxValue, onnxWeight, policyOnnx } from '../testing/onnx';
import type { ModuleDef } from '../types';
import { architectureOf, bytesSource, inspectOnnx, inspectSafetensors, type ByteSource } from './inspect';
import { MAX_AI_BYTES, formatOfFile, mainFile, modelNeed, modelNeeds, modelsOn, normalizeAiModel } from './models';
import type { AiModel } from './types';

const onnx = onnxFile, value = onnxValue, weight = onnxWeight;
const policy = policyOnnx();

describe('what a model file says of itself (brief 220)', () => {
  it('reads an ONNX model: what it is fed, what it gives, its size, what wrote it', () => {
    expect(inspectOnnx(bytesSource(policy))).toEqual({
      inputs: [{ name: 'obs', dtype: 'float32', shape: ['batch', 48] }],
      // A size written as -1 is one that is not fixed.
      outputs: [{ name: 'actions', dtype: 'float32', shape: ['?', 18] }],
      parameters: 256 * 48 + 256,
      nodes: 2,
      precision: 'float32',
      producer: 'pytorch 2.5.1',
      opset: 17,
    });
  });

  it('does not take the weights an older ONNX file lists among its inputs for inputs', () => {
    const old = onnx({ inputs: [value('image', 2, [1, 3, 224, 224]), value('conv.weight', 1, [8, 3, 3, 3])], outputs: [value('boxes', 1, [1, 100, 4])], weights: [weight('conv.weight', [8, 3, 3, 3])] });
    expect(inspectOnnx(bytesSource(old)).inputs).toEqual([{ name: 'image', dtype: 'uint8', shape: [1, 3, 224, 224] }]);
  });

  it('names the files a model keeps its weights in beside itself', () => {
    const big = onnx({ inputs: [value('x', 1, [1])], outputs: [value('y', 1, [1])], weights: [weight('w', [1000, 1000], { external: 'model.onnx_data' }), weight('b', [1000], { external: 'model.onnx_data' })] });
    expect(inspectOnnx(bytesSource(big))).toMatchObject({ parameters: 1_001_000, external: ['model.onnx_data'] });
  });

  it('reads a large file through a window, not whole', () => {
    const file = onnx({ inputs: [value('x', 1, [1])], outputs: [value('y', 1, [1])], weights: [weight('w', [4, 1024, 1024], { raw: 4 * 1024 * 1024 }), weight('tail', [3])] });
    let read = 0;
    const counted: ByteSource = { size: file.length, read: (offset, length) => { read += length; return file.subarray(offset, offset + length); } };
    expect(inspectOnnx(counted).parameters).toBe(4 * 1024 * 1024 + 3);
    expect(file.length).toBeGreaterThan(4 * 1024 * 1024);
    expect(read).toBeLessThan(1024 * 1024);
  });

  it('says in words that a file is not ONNX', () => {
    expect(() => inspectOnnx(bytesSource(new TextEncoder().encode('{"not": "onnx"}')))).toThrow(/not an ONNX model/);
    expect(() => inspectOnnx(bytesSource(new Uint8Array(0)))).toThrow(/not an ONNX model/);
    expect(() => inspectOnnx(bytesSource(policy.subarray(0, policy.length - 30)))).toThrow(/not an ONNX model/);
  });

  it('reads a safetensors header: how many numbers, of which type', () => {
    const header = new TextEncoder().encode(JSON.stringify({ __metadata__: { format: 'pt' }, 'encoder.weight': { dtype: 'F16', shape: [1000, 768], data_offsets: [0, 1536000] }, 'encoder.bias': { dtype: 'F32', shape: [768], data_offsets: [1536000, 1539072] } }));
    const file = new Uint8Array(8 + header.length + 16);
    new DataView(file.buffer).setBigUint64(0, BigInt(header.length), true);
    file.set(header, 8);
    expect(inspectSafetensors(bytesSource(file))).toEqual({ parameters: 768_768, precision: 'float16', producer: 'pytorch' });
    expect(() => inspectSafetensors(bytesSource(policy))).toThrow(/not a safetensors file/);
  });

  it('takes the architecture from the configuration beside the weights', () => {
    expect(architectureOf({ architectures: ['ResNetForImageClassification'], model_type: 'resnet' })).toBe('ResNetForImageClassification');
    expect(architectureOf({ model_type: 'act' })).toBe('act');
    expect(architectureOf('nothing')).toBeUndefined();
  });

  it('tells which file is the model itself', () => {
    expect(formatOfFile('weights/model.safetensors')).toBe('safetensors');
    expect(formatOfFile('pytorch_model.bin')).toBe('pytorch');
    expect(formatOfFile('config.json')).toBeNull();
    expect(mainFile([{ path: 'config.json', bytes: 900 }, { path: 'model.safetensors', bytes: 5000 }, { path: 'onnx/model_quantized.onnx', bytes: 1200 }, { path: 'onnx/model.onnx', bytes: 4800 }])).toEqual({ path: 'onnx/model.onnx', format: 'onnx' });
    expect(mainFile([{ path: 'notes.txt', bytes: 5 }])).toEqual({ path: 'notes.txt', format: 'other' });
  });
});

// ── the model in a project ──
const pin = (id: string, kind: string) => ({ id, name: id, kind });
const box = { primitives: [{ shape: { type: 'box', size: [10, 10, 4] }, position: [0, 0, 2] }] };
const COMPUTER = { id: 'test.computer', name: 'Test computer', category: 'controller', geometry: box, specs: {}, programmable: { platform: 'linux', logicVoltage: 3.3 }, compute: { kind: 'board', memory: { size_GB: 4 }, interfaces: [] }, pins: [pin('5V', 'power_in'), pin('GND', 'ground')] };
const MCU = { id: 'test.mcu', name: 'Test MCU', category: 'controller', geometry: box, specs: {}, programmable: { platform: 'arduino-avr', fqbn: 'arduino:avr:nano', logicVoltage: 5 }, pins: [pin('D9', 'io')] };

function robot() {
  const t = buildArm();
  for (const module of [COMPUTER, MCU]) t.run({ type: 'module.define', module: module as unknown as ModuleDef });
  const computer = t.run({ type: 'part.add', moduleId: 'test.computer', position: [0, 200, 0] }).id as string;
  const mcu = t.run({ type: 'part.add', moduleId: 'test.mcu', position: [0, 240, 0] }).id as string;
  const base = t.project.parts[0]!.id;
  return { run: t.run, computer, mcu, base, get project() { return t.project; }, get lookup() { return makeLookup(t.project, () => undefined); } };
}

const WALK = {
  type: 'ai.model.set' as const,
  id: 'walk',
  name: 'Walking policy',
  task: 'policy' as const,
  origin: { kind: 'file' as const, name: 'policy.onnx' },
  files: [{ path: 'policy.onnx', bytes: 52_000 }, { path: 'policy.yaml', bytes: 800 }],
  main: 'policy.onnx',
  format: 'onnx' as const,
  reading: { inputs: [{ name: 'obs', dtype: 'float32', shape: [1, 48] }], outputs: [{ name: 'actions', dtype: 'float32', shape: ['batch', 18] }], parameters: 12544, opset: 17 },
};

describe('a model as project data (brief 220)', () => {
  it('is added, changed and removed by commands of the AI place', () => {
    const t = robot();
    expect(t.run(WALK)).toMatchObject({ id: 'walk', folder: 'ai/models/walk', file: 'policy.onnx', format: 'onnx', parameters: '13 thousand' });
    expect(scopeOfCommand(WALK)).toBe('ai');
    t.run({ type: 'ai.model.set', id: 'walk', description: 'Trained on flat ground', runsOn: 'Test computer', needs: { memory_GB: 0.5 } });
    const model = t.project.aiModels![0]!;
    expect(model).toMatchObject({ name: 'Walking policy', description: 'Trained on flat ground', runsOn: t.computer, needs: { memory_GB: 0.5 }, opset: 17 });
    expect(modelsOn(t.project, t.computer).map((m) => m.id)).toEqual(['walk']);
    // A new reading takes the place of the old one whole.
    t.run({ type: 'ai.model.set', id: 'walk', reading: { parameters: 99 } });
    expect(t.project.aiModels![0]).toMatchObject({ parameters: 99 });
    expect(t.project.aiModels![0]!.inputs).toBeUndefined();
    t.run({ type: 'ai.model.set', id: 'walk', runsOn: null, description: null });
    expect(t.project.aiModels![0]!.runsOn).toBeUndefined();
    expect(t.run({ type: 'ai.model.remove', id: 'Walking policy' })).toMatchObject({ removed: 'walk', files: 2 });
    expect(t.project.aiModels).toBeUndefined();
  });

  it('refuses what cannot be a model, a place it cannot run, and more than a project can carry', () => {
    const t = robot();
    expect(() => t.run({ ...WALK, id: 'Walk Policy' })).toThrow(/lowercase/);
    expect(() => t.run({ ...WALK, main: 'other.onnx' })).toThrow(/not one of its files/);
    expect(() => t.run({ ...WALK, files: [{ path: '../policy.onnx', bytes: 1 }] })).toThrow(/not a file name/);
    expect(() => t.run({ ...WALK, runsOn: t.base })).toThrow(/cannot run a model/);
    expect(() => t.run({ ...WALK, runsOn: 'nothing' })).toThrow(/does not exist/);
    expect(() => t.run({ ...WALK, files: [{ path: 'policy.onnx', bytes: MAX_AI_BYTES + 1 }] })).toThrow(/at most/);
    t.run(WALK);
    expect(() => t.run({ ...WALK, id: 'walk-2' })).toThrow(/already called/);
    expect(() => normalizeAiModel({ ...WALK, origin: { kind: 'hub', hub: 'huggingface', repo: 'not a repo' } })).toThrow(/not a repository/);
  });

  it('forgets the computer it ran on when that part goes, and stays', () => {
    const t = robot();
    t.run({ ...WALK, runsOn: t.computer });
    t.run({ type: 'part.remove', ids: [t.computer] });
    expect(t.project.aiModels).toHaveLength(1);
    expect(t.project.aiModels![0]!.runsOn).toBeUndefined();
  });

  it('asks its computer for what it states — or, unstated, for its weights alone — and the budget says when that is too much', () => {
    const t = robot();
    t.run({ ...WALK, runsOn: t.computer });
    expect(modelNeed(t.project.aiModels![0]!)).toEqual({ what: 'Walking policy (its weights alone)', memory_GB: 0.01 });
    expect(runChecks(t.project, t.lookup).filter((i) => i.code === 'compute.need')).toEqual([]);
    t.run({ type: 'ai.model.set', id: 'walk', needs: { memory_GB: 6 } });
    expect(modelNeeds(t.project)).toEqual({ [t.computer]: [{ what: 'Walking policy', memory_GB: 6 }] });
    const short = runChecks(t.project, t.lookup).filter((i) => i.code === 'compute.need');
    expect(short).toHaveLength(1);
    expect(short[0]).toMatchObject({ severity: 'error', parts: [t.computer] });
    expect(short[0]!.message).toMatch(/Walking policy: needs 6 GB of memory; .* has 4 GB/);
  });

  it('reports a model whose weights are in a file it does not have', () => {
    const t = robot();
    t.run({ ...WALK, reading: { ...WALK.reading, missing: ['policy.onnx_data'] } });
    expect(runChecks(t.project, t.lookup).find((i) => i.code === 'ai.missing_weights')?.message).toMatch(/policy\.onnx_data, which is not among its files/);
  });

  it('is kept in the package as ai/models.json, its files named and left on disk', () => {
    const t = robot();
    t.run({ ...WALK, runsOn: t.computer });
    const pkg = packProject({ project: t.project, library: [], generator: 'test' });
    const listed = pkg.manifest.files.filter((f) => f.path.startsWith('ai/'));
    expect(listed.map((f) => [f.path, f.holds, f.kind])).toEqual([['ai/models.json', 'project', 'ai'], ['ai/models/walk/policy.onnx', 'file', 'model-file'], ['ai/models/walk/policy.yaml', 'file', 'model-file']]);
    expect(pkg.texts['ai/models/walk/policy.onnx']).toBeUndefined();
    const back = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]!);
    expect(back.project.aiModels).toEqual(JSON.parse(JSON.stringify(t.project.aiModels)));
  });
});

describe('what code is given of the models (brief 220)', () => {
  it('names each model that runs on a Linux computer, its file beside the code, and its tensors', () => {
    const t = robot();
    t.run({ ...WALK, runsOn: t.computer });
    const py = generatedSource(t.project, t.lookup, t.computer, 'robot_ai.py')!;
    expect(py).toContain('"walk": {');
    expect(py).toContain('"file": "models/walk/policy.onnx",');
    expect(py).toContain('"inputs": (("obs", "float32", (1, 48)),),');
    expect(py).toContain('"outputs": (("actions", "float32", (None, 18)),),');
    // The other controller runs no model, and says so.
    expect(generatedSource(t.project, t.lookup, t.mcu, 'robot_ai.h')).toContain('#define ROBOT_AI_MODEL_COUNT 0');
  });

  it('gives a microcontroller the same as C, a size only where every dimension is fixed', () => {
    const t = robot();
    t.run({ ...WALK, runsOn: t.mcu });
    const h = generatedSource(t.project, t.lookup, t.mcu, 'robot_ai.h')!;
    expect(h).toContain('#define MODEL_WALK 0');
    expect(h).toContain('#define MODEL_WALK_FILE "models/walk/policy.onnx"');
    expect(h).toContain('#define MODEL_WALK_IN_OBS_SIZE 48');
    expect(h).toContain('static const int32_t MODEL_WALK_OUT_ACTIONS_SHAPE[2] = {-1, 18};');
    expect(h).not.toContain('MODEL_WALK_OUT_ACTIONS_SIZE');
    expect(h).toContain('{"walk", "Walking policy", "onnx", MODEL_WALK_FILE, 1, 1},');
    expect(() => t.run({ type: 'firmware.write', partId: t.mcu, path: 'robot_ai.h', content: '// mine' })).toThrow(/generated from the AI place/);
  });
});

export type { AiModel };
