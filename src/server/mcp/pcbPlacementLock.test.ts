import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerPcbTools } from './pcbTools';

it('exposes guarded board-scoped lock/unlock and retains lock state in expected placement schemas', () => {
  const tools = new Map<string, { parse(value: unknown): unknown; call(args: any): unknown; write?: boolean }>();
  const tool: ToolRegistrar = (name, options, handler) => tools.set(name, { parse: (value) => z.object(options.input ?? {}).parse(value), call: handler, write: options.write });
  const run = vi.fn(() => ({}));
  registerPcbTools(tool, { store: {}, board: {} } as unknown as McpContext, run);
  const args = { projectId: 'P1', boardId: 'PCB2', partId: 'J1', locked: false, expected: { x: 12, y: 13, rotation: 90, side: 'bottom', locked: true } };
  const lock = tools.get('set_pcb_placement_lock')!;
  expect(lock.write).toBe(true);
  lock.call(lock.parse(args));
  expect(run).toHaveBeenCalledExactlyOnceWith({ type: 'pcb.placement.lock', ...args });
  expect(() => lock.parse({ ...args, locked: 'yes' })).toThrow();
  const place = tools.get('place_on_pcb')!;
  expect(place.parse({ ...args, x: 12, y: 13 })).toMatchObject({ expected: { locked: true } });
});

it('exposes atomic all-placement locking with a complete strict snapshot and explicit board/project scope', () => {
  const tools = new Map<string, { parse(value: unknown): unknown; call(args: any): unknown; write?: boolean }>();
  const tool: ToolRegistrar = (name, options, handler) => tools.set(name, { parse: (value) => z.object(options.input ?? {}).parse(value), call: handler, write: options.write });
  const run = vi.fn(() => ({}));
  registerPcbTools(tool, { store: {}, board: {} } as unknown as McpContext, run);
  const lock = tools.get('set_pcb_placements_locked')!, placement = { x: 12, y: 13, rotation: 90, side: 'bottom', locked: true };
  const args = { projectId: 'P1', boardId: 'PCB2', locked: false, expected: { J1: placement, J2: { ...placement, x: 20 } } };
  expect(lock.write).toBe(true); lock.call(lock.parse(args)); expect(run).toHaveBeenCalledExactlyOnceWith({ type: 'pcb.placements.lock', ...args });
  for (const expected of [null, [], { J1: null }, { J1: { ...placement, locked: 'yes' } }, { J1: { ...placement, extra: true } }, { J1: { x: 1, y: 2, side: 'top' } }]) expect(() => lock.parse({ ...args, expected })).toThrow();
  expect(() => lock.parse({ ...args, locked: 'yes' })).toThrow();
});
