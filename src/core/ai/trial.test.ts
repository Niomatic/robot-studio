import { describe, expect, it } from 'vitest';
import { LINEAR_POLICY, linearPolicyOnnx } from '../testing/onnx';
import { bytesSource, inspectModel } from './inspect';
import { normalizeAiModel } from './models';
import { durationText, memoryText, normalizeTrialSpec, normalizeTrialSummary, openSizes, rateText, trialCurrent, trialLine, trialSummary, trialWords, type TrialResult } from './trial';
import type { AiModel } from './types';

const SHA = 'a'.repeat(64);
const result: TrialResult = {
  at: '2026-11-20T12:00:00.000Z',
  runtime: { id: 'onnxruntime', name: 'ONNX Runtime', version: '1.31.1', provider: 'cpu', threads: 1 },
  machine: { cpu: 'Test CPU', cores: 8, platform: 'win32', arch: 'x64' },
  load_ms: 62.4,
  first_ms: 0.36,
  runs: 20,
  median_ms: 0.0138,
  min_ms: 0.012,
  max_ms: 0.56,
  memory: { baseline_MB: 58.9, peak_MB: 82.7, model_MB: 23.8 },
  inputs: [{ name: 'obs', dtype: 'float32', shape: [1, 48], fill: 'random' }],
  outputs: [{ name: 'actions', dtype: 'float32', shape: [1, 18], count: 18, min: -1, max: 1, mean: 0, nonFinite: 0, preview: [0.5] }],
  sha256: SHA,
};
const model = (more: Record<string, unknown> = {}): AiModel =>
  normalizeAiModel({ id: 'walk', name: 'Walk', task: 'policy', origin: { kind: 'file' }, files: [{ path: 'walk.onnx', bytes: 3700, sha256: SHA }], main: 'walk.onnx', format: 'onnx', ...more });

describe('how a model is called when it is tried', () => {
  it('takes what is given and nothing that is not a way to call a model', () => {
    expect(normalizeTrialSpec(undefined)).toEqual({});
    expect(normalizeTrialSpec({ fill: 'ones', runs: 50, threads: 2, seed: 7, sizes: { batch: 4 }, values: { obs: [1, 2] } })).toEqual({ fill: 'ones', runs: 50, threads: 2, seed: 7, sizes: { batch: 4 }, values: { obs: [1, 2] } });
    expect(() => normalizeTrialSpec({ fill: 'noise' })).toThrow(/fill is one of random, zeros, ones/);
    expect(() => normalizeTrialSpec({ runs: 0 })).toThrow(/runs is a whole number from 1 to 1000/);
    expect(() => normalizeTrialSpec({ threads: 1.5 })).toThrow(/threads is a whole number/);
    expect(() => normalizeTrialSpec({ sizes: { batch: 0 } })).toThrow(/The size of "batch" is a whole number from 1/);
    expect(() => normalizeTrialSpec({ sizes: [1] })).toThrow(/by its name/);
    expect(() => normalizeTrialSpec({ values: { obs: [1, NaN] } })).toThrow(/The values of "obs" are a list/);
    expect(() => normalizeTrialSpec({ values: { obs: 'ones' } })).toThrow(/The values of "obs"/);
  });

  it('names the sizes a model leaves open, as its file says them', () => {
    const read = inspectModel('onnx', bytesSource(linearPolicyOnnx()))!;
    expect(read.inputs).toEqual([{ name: 'obs', dtype: 'float32', shape: ['batch', LINEAR_POLICY.inputs] }]);
    expect(read.parameters).toBe(LINEAR_POLICY.inputs * LINEAR_POLICY.outputs + LINEAR_POLICY.outputs);
    expect(openSizes(model({ inputs: read.inputs }))).toEqual(['batch']);
    expect(openSizes(model({ inputs: [{ name: 'image', dtype: 'uint8', shape: ['?', 3, 'height', 'width'] }, { name: 'mask', dtype: 'bool', shape: ['?', 'height', 'width'] }] }))).toEqual(['?', 'height', 'width']);
    expect(openSizes(model())).toEqual([]);
  });
});

describe('what is kept of a trial', () => {
  it('is the measurement in a line, with what it was measured on', () => {
    const summary = trialSummary(result);
    expect(summary).toEqual({ at: result.at, runtime: 'ONNX Runtime 1.31.1 · CPU, 1 thread', machine: 'Test CPU', load_ms: 62.4, call_ms: 0.0138, memory_MB: 23.8, runs: 20, finite: true, sha256: SHA });
    expect(trialLine(summary)).toBe('14 µs a call · loads in 62.4 ms · 24 MB');
    expect(trialSummary({ ...result, outputs: [{ ...result.outputs[0]!, nonFinite: 2 }] }).finite).toBe(false);
    expect(trialWords(result).call).toBe('14 µs (the median of 20 calls, 12 µs to 560 µs): 72 thousand a second');
    expect(trialWords(result).memory).toMatch(/^24 MB gained by the runtime's process .* \(83 MB at its highest\)$/);
  });

  it('stays with the model while its file is the one that was run', () => {
    const tried = model({ trial: trialSummary(result) });
    expect(tried.trial?.call_ms).toBe(0.0138);
    expect(trialCurrent(tried)).toBe(true);
    expect(trialCurrent(model({ trial: trialSummary(result), files: [{ path: 'walk.onnx', bytes: 3700, sha256: 'b'.repeat(64) }] }))).toBe(false);
    expect(trialCurrent(model())).toBe(false);
  });

  it('is dropped, never the model, when it cannot be read', () => {
    expect(normalizeTrialSummary({ at: 'now' })).toBeUndefined();
    expect(normalizeTrialSummary({ ...trialSummary(result), call_ms: -1 })).toBeUndefined();
    expect(model({ trial: { at: 5 } })).toMatchObject({ id: 'walk' });
    expect(model({ trial: { at: 5 } }).trial).toBeUndefined();
  });
});

describe('figures as a person reads them', () => {
  it('writes a duration in the unit that fits it', () => {
    expect(durationText(0.0042)).toBe('4.2 µs');
    expect(durationText(0.0138)).toBe('14 µs');
    expect(durationText(2.345)).toBe('2.35 ms');
    expect(durationText(42.31)).toBe('42.3 ms');
    expect(durationText(480)).toBe('480 ms');
    expect(durationText(1234)).toBe('1.23 s');
  });

  it('writes a rate and a memory size', () => {
    expect(rateText(0.0005)).toBe('2.0 million a second');
    expect(rateText(20)).toBe('50 a second');
    expect(rateText(400)).toBe('2.5 a second');
    expect(memoryText(3.2)).toBe('3.2 MB');
    expect(memoryText(412.6)).toBe('413 MB');
    expect(memoryText(2048)).toBe('2.00 GB');
  });
});
