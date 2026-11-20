import { describe, expect, it } from 'vitest';
import { normalizeAiModel } from '@core/ai/models';
import type { TrialSummary } from '@core/ai/trial';
import { createProject } from '@core/project';
import { modelStages } from './aiModel';

const SHA = 'a'.repeat(64);
const trial: TrialSummary = { at: '2026-11-20T12:00:00.000Z', runtime: 'ONNX Runtime 1.31.1 · CPU, 1 thread', machine: 'Test CPU', load_ms: 62, call_ms: 0.0138, memory_MB: 24, runs: 20, finite: true, sha256: SHA };
const model = (more: Record<string, unknown> = {}) =>
  normalizeAiModel({ id: 'walk', name: 'Walk', task: 'policy', origin: { kind: 'file' }, files: [{ path: 'walk.onnx', bytes: 3700, sha256: SHA }], main: 'walk.onnx', format: 'onnx', ...more });
const stages = (m: ReturnType<typeof model>, runnable: ('onnx' | 'safetensors')[] = ['onnx']) => modelStages(createProject('Bot'), () => undefined, m, [], runnable);

describe("a model's way into the robot", () => {
  it('has trying it here as its second step, when this computer can run its format', () => {
    expect(stages(model()).map((s) => s.id)).toEqual(['source', 'trial', 'computer', 'code']);
    expect(stages(model())[1]).toMatchObject({ label: 'Tried here', says: 'Run it once', state: 'todo' });
    // A format nothing here runs has no step it could never take.
    expect(stages(model({ files: [{ path: 'w.safetensors', bytes: 9 }], main: 'w.safetensors', format: 'safetensors' })).map((s) => s.id)).toEqual(['source', 'computer', 'code']);
    expect(stages(model(), []).map((s) => s.id)).toEqual(['source', 'computer', 'code']);
  });

  it('says what the trial found', () => {
    expect(stages(model({ trial }))[1]).toMatchObject({ says: '14 µs a call', state: 'done' });
    expect(stages(model({ trial: { ...trial, finite: false } }))[1]).toMatchObject({ says: 'It gave numbers that are not finite', state: 'wrong' });
    expect(stages(model({ trial: { ...trial, sha256: 'b'.repeat(64) } }))[1]).toMatchObject({ says: 'Its file changed since', state: 'todo' });
  });
});
