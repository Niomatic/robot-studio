import { resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import { ApprovalBroker } from '../Approvals';
import type { McpContext, ToolRegistrar } from '../mcp';
import type { RunService } from '../python/RunService';
import { registerRunTools } from './runTools';

it('lets an agent select a system interpreter and waits before probing a custom executable', async () => {
  const detected = resolve('discovered-python', 'python.exe');
  const custom = resolve('custom-python', 'python.exe');
  const approvals = new ApprovalBroker(() => true);
  const choose = vi.fn(async (path: string) => path);
  const runs = {
    choose,
    systemInterpreters: async () => ({ list: [{ path: detected, source: 'PATH' }, { path: custom, source: 'added' }] }),
  } as unknown as RunService;
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  registerRunTools(tool, { approvals } as McpContext, runs, () => ({}));
  const select = handlers.get('choose_python_interpreter')!;

  await expect(select({ path: detected })).resolves.toBe(detected);
  await expect(select({ path: 'python.exe' })).rejects.toThrow(/full path/);
  const pending = select({ path: custom });
  await vi.waitFor(() => expect(approvals.requests).toHaveLength(1));
  expect(approvals.requests[0]).toMatchObject({ kind: 'run', detail: expect.stringContaining(custom) });
  expect(choose).toHaveBeenCalledTimes(1);
  approvals.answer(approvals.requests[0].id, true);
  await expect(pending).resolves.toBe(custom);
});
