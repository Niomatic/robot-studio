import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { comparable, interfaceCount, normalizeCompute, type ComputeProfile } from './compute';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeModule, normalizeProject } from './project';
import type { ModuleDef } from './types';

const profile: ComputeProfile = {
  kind: 'module',
  processor: { name: 'Arm Cortex-A78AE', cores: 8, clock_GHz: 2.2, source: 'data sheet, Table 1-1' },
  memory: { size_GB: 32, type: 'LPDDR5', bus_bits: 256, bandwidth_GBps: 204.8, source: 'data sheet' },
  accelerator: { name: 'GPU', shared: true, performance: [{ value: 200, unit: 'TOPS', basis: 'INT8', source: 'brief' }, { value: 54, unit: 'TFLOPS', basis: 'FP16, sparse' }] },
  power: { modes_W: [15, 30, 40], min_W: 15, max_W: 40, typical_W: 20, supply_V: { min: 7, max: 20 }, basis: 'power modes', source: 'data sheet' },
  os: { name: 'JetPack 7', source: 'page' },
  interfaces: [{ kind: 'csi', count: 6, lanes: 16, detail: 'CSI', source: 'data sheet' }, { kind: 'usb', count: 3, detail: 'USB 3.2' }, { kind: 'usb', count: 4, detail: 'USB 2.0' }, { kind: 'ethernet', count: 1, Gbps: 10 }],
  module: { connector: '699-pin', size_mm: [87, 100], source: 'data sheet' },
};

describe('a compute profile', () => {
  it('is kept whole when it is valid', () => {
    expect(normalizeCompute(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
  });

  it('refuses what is not a figure, and never makes one up', () => {
    expect(() => normalizeCompute({ ...profile, kind: 'robot' })).toThrow(/compute.kind/);
    expect(() => normalizeCompute({ ...profile, power: { max_W: -1 } })).toThrow(/max_W/);
    expect(() => normalizeCompute({ ...profile, power: { min_W: 50, max_W: 40 } })).toThrow(/more than max_W/);
    expect(() => normalizeCompute({ ...profile, power: { supply_V: { min: 20, max: 7 } } })).toThrow(/supply_V/);
    expect(() => normalizeCompute({ ...profile, accelerator: { name: 'GPU', performance: [{ value: 4 }] } })).toThrow(/unit/);
    expect(() => normalizeCompute({ ...profile, interfaces: [{ kind: 'serial', count: 1 }] })).toThrow(/interfaces\[0\]\.kind/);
    expect(() => normalizeCompute({ ...profile, interfaces: [{ kind: 'can', count: 1.5 }] })).toThrow(/whole number/);
    // A profile whose maker states no power is a profile: the budget then says it cannot judge.
    expect(normalizeCompute({ kind: 'accelerator', interfaces: [] })).toEqual({ kind: 'accelerator', interfaces: [] });
  });

  it('counts interfaces of a kind together', () => {
    expect(interfaceCount(profile, 'usb')).toEqual({ count: 7, stated: true });
    expect(interfaceCount(profile, 'csi')).toEqual({ count: 6, lanes: 16, stated: true });
    expect(interfaceCount(profile, 'can')).toEqual({ count: 0, stated: false });
  });

  it('compares a rate only with a figure of its own unit and basis', () => {
    const figures = profile.accelerator!.performance;
    expect(comparable(figures, { unit: 'tops' })).toEqual([figures[0]]);
    expect(comparable(figures, { unit: 'TOPS', basis: 'int8' })).toEqual([figures[0]]);
    expect(comparable(figures, { unit: 'TOPS', basis: 'INT4' })).toEqual([]);
    expect(comparable(figures, { unit: 'TFLOPS', basis: 'FP16 sparse' })).toEqual([figures[1]]);
  });

  it('goes through the module gate with its module', () => {
    const raw = { id: 'my.computer', name: 'My computer', category: 'controller', geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 2] } }] }, compute: profile };
    expect(normalizeModule(raw, 'project').compute).toEqual(profile);
    expect(() => normalizeModule({ ...raw, compute: { kind: 'module', power: 'lots' } }, 'project')).toThrow(/compute.power/);
  });
});

describe('a computer in the project package', () => {
  it('comes back with its whole profile: a catalogue computer as the library copy, a computer of the project\'s own', () => {
    const jetson = BUILTIN_CATALOG.find((m) => m.id === 'controller.nvidia.jetson-agx-orin-devkit')!;
    const own = normalizeModule({ id: 'my.computer', name: 'My computer', category: 'controller', geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 2] } }] }, compute: profile }, 'project');
    const project = createProject('Brains');
    project.customModules = [own];
    project.parts = [
      { id: 'U1', moduleId: jetson.id, name: 'Brain', position: [0, 0, 0], rotation: [0, 0, 0] },
      { id: 'U2', moduleId: own.id, name: 'Spare', position: [0, 0, 0], rotation: [0, 0, 0] },
    ];
    const pkg = packProject({ project, library: [jetson], generator: 'test' });
    const back = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]);
    const copy = normalizeModule((back.library as ModuleDef[])[0], 'library');
    expect(copy.compute).toEqual(jetson.compute);
    expect(normalizeProject(back.project).customModules[0].compute).toEqual(profile);
  });
});
