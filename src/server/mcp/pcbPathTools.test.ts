import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerPcbTools } from './pcbTools';

it('exposes the same bounded guarded path workflow to MCP as to the UI', async () => {
  const tools = new Map<string, { parse(value: unknown): unknown; call(args: any): unknown; write?: boolean }>();
  const checkPath = vi.fn(async (args) => ({ ok: true, problems: [], args }));
  const commitPath = vi.fn(async (args, origin) => ({ ok: true, problems: [], args, origin }));
  const tool: ToolRegistrar = (name, options, handler) => tools.set(name, { parse: value => z.object(options.input ?? {}).parse(value), call: handler, write: options.write });
  registerPcbTools(tool, { store: {}, board: { checkPath, commitPath } } as unknown as McpContext, () => { throw new Error('Guarded routing must use the checked service.'); });
  const args = { projectId: 'project-id', boardId: 'PCB2', net: 'SIGNAL', width: .25, stretches: [{ layer: 'inner2', points: [[1, 2], [3, 4]] }], expectedSource: 'captured source' };
  const check = tools.get('check_pcb_path')!, route = tools.get('route_pcb_path')!;
  expect(route.write).toBe(true); expect(check.write).not.toBe(true);
  await check.call(check.parse(args)); await route.call(route.parse(args));
  expect(checkPath).toHaveBeenCalledWith(args); expect(commitPath).toHaveBeenCalledWith(args, 'mcp');
  expect(() => route.parse({ ...args, stretches: [{ layer: 'inner2', points: [] }] })).toThrow();
});
