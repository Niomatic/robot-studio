import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerPcbTools } from './pcbTools';

it('retains project guards in MCP validation and rejects all stale basic PCB writes', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pcb-stale-write-')));
  const tools = new Map<string, { parse(value: unknown): unknown; call(args: any): unknown }>();
  const tool: ToolRegistrar = (name, options, handler) => tools.set(name, { parse: value => z.object(options.input ?? {}).parse(value), call: handler });
  registerPcbTools(tool, { store } as McpContext, command => store.dispatch(command, 'mcp'));
  try {
    const oldProject = store.project.id;
    store.newProject('Other project', 'test');
    const before = structuredClone(store.project);
    for (const [name, args] of [
      ['set_pcb_board', { width: 60 }], ['autoplace_pcb', {}],
      ['add_pcb_trace', { net: 'N1', points: [[10, 10], [20, 10]] }],
      ['add_pcb_via', { net: 'N1', at: [10, 10] }],
    ] as const) {
      const target = tools.get(name)!, parsed = target.parse({ ...args, boardId: 'PCB1', projectId: oldProject });
      expect(parsed).toHaveProperty('projectId', oldProject);
      expect(() => target.call(parsed)).toThrow(/project changed/i);
    }
    expect(store.project).toEqual(before);
  } finally { store.flush(); }
});
