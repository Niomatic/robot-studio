import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerComputeTools } from './computeTools';
import { moduleSchema } from './schemas';

const own = {
  id: 'my.brain',
  name: 'My brain',
  category: 'controller',
  geometry: { primitives: [{ shape: { type: 'box', size: [50, 40, 10] } }] },
  pins: [{ id: 'VIN', kind: 'power_in', vmin: 5, vmax: 12 }],
  compute: {
    kind: 'board',
    memory: { size_GB: 16, source: 'its data sheet, p.2' },
    accelerator: { name: 'NPU', performance: [{ value: 50, unit: 'TOPS', basis: 'INT8', source: 'its data sheet, p.1' }] },
    power: { max_W: 15, supply_V: { min: 5, max: 12 } },
    interfaces: [{ kind: 'csi', count: 4 }],
  },
};

it('lets an agent define a computer of its own, and finds it among the others by what it carries (brief 217, L1)', () => {
  // define_module's schema keeps the profile whole, and refuses a field it does not know.
  expect(moduleSchema.parse(own).compute).toEqual(own.compute);
  expect(() => moduleSchema.parse({ ...own, compute: { ...own.compute, tops: 50 } })).toThrow();

  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-compute-tools-')));
  store.dispatch({ type: 'module.define', module: moduleSchema.parse(own) as never }, 'test');
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  registerComputeTools(tool, { store } as McpContext);
  const list = (args: Record<string, unknown>) => handlers.get('list_compute_boards')!(args) as { boards: { id: string }[] };

  expect(list({ min_memory_GB: 16, max_power_W: 20 }).boards.map((b) => b.id)).toEqual(['my.brain']);
  expect(list({ performance_unit: 'TOPS', performance_basis: 'INT8', min_performance: 40 }).boards.map((b) => b.id)).toContain('my.brain');
  // A rate is held to its own unit: TFLOPS finds the Thor modules, not a computer stating TOPS.
  const tflops = list({ performance_unit: 'TFLOPS', performance_basis: 'FP4, sparse', min_performance: 2000 }).boards.map((b) => b.id);
  expect(tflops).toEqual(['controller.nvidia.jetson-t5000', 'controller.nvidia.jetson-agx-thor-devkit']);
  expect(list({ min_cameras: 1, kind: 'accelerator' }).boards).toEqual([]);
  expect(list({ kind: 'accelerator' }).boards.map((b) => b.id)).toEqual(['controller.raspberry-pi.ai-hat-plus-26tops', 'controller.raspberry-pi.ai-hat-plus-13tops', 'controller.raspberry-pi.ai-hat-plus-2']);

  // The budget of a robot without one says so; a part that is no computer is refused by name.
  const budget = handlers.get('check_compute_budget')!;
  expect(budget({})).toMatchObject({ computers: [], note: expect.stringMatching(/no computer/) });
  store.dispatch({ type: 'part.add', moduleId: 'sensor.camera.rpi-camera-3' }, 'test');
  expect(() => budget({ partId: 'S1' })).toThrow(/no compute profile/);
});
