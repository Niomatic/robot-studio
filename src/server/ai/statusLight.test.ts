import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  isStatusLightExample, STATUS_LIGHT_FILE, STATUS_LIGHT_SAMPLES, STATUS_LIGHT_SHA256, STATUS_LIGHT_SIZE, statusLightImage, statusLightInput,
} from '@core/ai/statusLight';
import { Jobs } from '../jobs/Jobs';
import type { ToolRegistrar } from '../mcp';
import { registerAiExampleTools } from '../mcp/aiExampleTools';
import { unzip } from '../package/archive';
import { ProjectStore } from '../store';
import { ModelService } from './ModelService';
import { ModelTrials } from './runtime/ModelTrials';
import { OnnxRuntime } from './runtime/OnnxRuntime';
import { StatusLightExample } from './StatusLightExample';
import { statusLightOnnx } from './statusLightOnnx';

const runtime = new OnnxRuntime(join(process.cwd(), 'runtimes'));
let dataDir: string;
let store: ProjectStore;
let models: ModelService;
let example: StatusLightExample;

beforeAll(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-status-light-'));
  store = new ProjectStore(dataDir);
  store.newProject('Status light robot', 'test');
  models = new ModelService(store);
  example = new StatusLightExample(store, models, new ModelTrials(store, models, new Jobs(), [runtime]));
});

afterAll(() => {
  store.flush();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('the bundled Status light classifier', () => {
  it('uses the displayed bitmap as its normalized image input', () => {
    for (const sample of STATUS_LIGHT_SAMPLES) {
      const bmp = Buffer.from(statusLightImage(sample).split(',')[1]!, 'base64');
      expect(bmp.readInt32LE(18)).toBe(STATUS_LIGHT_SIZE);
      expect(bmp.readInt32LE(22)).toBe(-STATUS_LIGHT_SIZE);
      expect(bmp.length).toBe(54 + 3 * STATUS_LIGHT_SIZE ** 2);
      const expected: number[] = [];
      for (let offset = 2; offset >= 0; offset--) {
        for (let index = 54 + offset; index < bmp.length; index += 3) expected.push(bmp[index]! / 255);
      }
      expect(statusLightInput(sample)).toEqual(expected);
    }
  });

  it('copies a single project model, even on concurrent adds, and keeps its identity and graph in an archive', async () => {
    const [first, repeated] = await Promise.all([example.add('test', 'Lamp check'), example.add('test')]);
    expect(first).toMatchObject({ id: 'lamp-check', name: 'Lamp check', from: 'Robot Studio example', format: 'onnx' });
    expect(repeated.id).toBe(first.id);
    expect(store.project.aiModels).toHaveLength(1);
    const [model] = store.project.aiModels!;
    expect(isStatusLightExample(model!)).toBe(true);
    expect(model).toMatchObject({
      task: 'vision', producer: 'Robot Studio', origin: { kind: 'example', example: 'status-light' },
      inputs: [{ name: 'image', dtype: 'float32', shape: [1, 3, 32, 32] }],
      outputs: [{ name: 'scores', dtype: 'float32', shape: [1, 2] }],
    });
    const bundled = statusLightOnnx();
    expect(createHash('sha256').update(bundled).digest('hex')).toBe(STATUS_LIGHT_SHA256);
    const archive = join(dataDir, 'status-light.robotstudio');
    store.exportArchive(archive);
    const exported = unzip(readFileSync(archive));
    expect(exported[`ai/models/lamp-check/${STATUS_LIGHT_FILE}`]).toEqual(bundled);
    const reopened = new ProjectStore(dataDir);
    expect(isStatusLightExample(reopened.project.aiModels![0]!)).toBe(true);
    reopened.flush();
  });

  it.skipIf(!runtime.state().installed)('runs both sample bitmaps through the local ONNX CPU runtime, from the app and MCP entry points', async () => {
    const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
    const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
    registerAiExampleTools(tool, example);
    const model = await handlers.get('add_ai_example')!({}) as { id: string };
    const ui = await example.run(model.id, 'green', 'ui');
    const agent = await handlers.get('run_ai_example')!({ id: model.id, sample: 'amber' }) as typeof ui;
    expect(ui).toMatchObject({ sample: 'green', label: 'Green', trial: { runtime: { provider: 'cpu' }, inputs: [{ name: 'image', fill: 'given' }], sha256: STATUS_LIGHT_SHA256 } });
    expect(ui.scores.green).toBeGreaterThan(ui.scores.amber);
    expect(ui.scores.green + ui.scores.amber).toBeCloseTo(1);
    expect(agent).toMatchObject({ sample: 'amber', label: 'Amber', trial: { runtime: { provider: 'cpu' } } });
    expect(agent.scores.amber).toBeGreaterThan(agent.scores.green);
    expect(agent.trial.load_ms).toBeGreaterThan(0);
  });

  it('refuses a changed graph and adds a new copy without overwriting it', async () => {
    const imported = await example.add('test');
    const changed = join(models.dir(String(imported.id)), STATUS_LIGHT_FILE);
    writeFileSync(changed, 'old file');
    await expect(example.run(String(imported.id), 'green', 'ui')).rejects.toThrow(/missing or different/);
    await expect(example.run(String(imported.id), 'other sample', 'ui')).rejects.toThrow(/green or amber/);
    const readded = await example.add('test');
    expect(readded.id).not.toBe(imported.id);
    expect(readFileSync(changed, 'utf8')).toBe('old file');
  });
});
