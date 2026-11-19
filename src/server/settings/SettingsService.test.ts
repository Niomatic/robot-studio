import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerSettingsTools } from '../mcp/settingsTools';
import { registerBoardTools } from '../mcp/boardTools';
import { ProjectStore } from '../store';
import { SettingsService } from './SettingsService';

const folder = () => mkdtempSync(join(tmpdir(), 'robot-settings-'));

describe("the person's settings", () => {
  it('are kept in settings.json of the data folder, and read back by the next start', () => {
    const dir = folder();
    const settings = new SettingsService(dir);
    expect(settings.values).toEqual({});
    let told = 0;
    settings.on('change', () => told++);
    settings.set({ 'robot.snapMove': 2, 'code.fontSize': 15 });
    expect(told).toBe(1);
    expect(JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'))).toEqual({ format: 1, values: { 'robot.snapMove': 2, 'code.fontSize': 15 } });
    expect(new SettingsService(dir).values).toEqual({ 'robot.snapMove': 2, 'code.fontSize': 15 });
    settings.set({ 'robot.snapMove': null });
    expect(new SettingsService(dir).values).toEqual({ 'code.fontSize': 15 });
    expect(settings.inEffect({ 'robot.snapMove': 5 })['robot.snapMove']).toBe(5);
    expect(existsSync(join(dir, 'settings.json.tmp'))).toBe(false);
  });

  it('refuse a wrong value whole, and a folder that is not there', () => {
    const dir = folder();
    const settings = new SettingsService(dir);
    expect(() => settings.set({ 'robot.snapMove': 2, 'pcb.units': 'cm' })).toThrow(/"mm", "mil", "in"/);
    expect(settings.values).toEqual({});
    expect(() => settings.set({ 'build.folder': join(dir, 'nowhere') })).toThrow(/not an existing folder/);
    settings.set({ 'build.folder': dir });
    expect(settings.values['build.folder']).toBe(dir);
  });

  it('start from their defaults when the file cannot be read', () => {
    const dir = folder();
    writeFileSync(join(dir, 'settings.json'), '{ not json');
    expect(new SettingsService(dir).values).toEqual({});
  });
});

describe('the settings over MCP', () => {
  it('reads every setting with where it comes from, sets the person\'s and the project\'s, and gives a new board its units', async () => {
    const dir = folder();
    const store = new ProjectStore(dir);
    const settings = new SettingsService(dir);
    const tools = new Map<string, (args: any) => unknown>();
    const tool: ToolRegistrar = (name, options, handler) => tools.set(name, (args) => handler(z.object(options.input ?? {}).strict().parse(args) as never));
    const ctx = { store, settings } as McpContext;
    const run = (command: Parameters<typeof store.dispatch>[0]) => store.dispatch(command, 'mcp');
    registerSettingsTools(tool, ctx, run);
    registerBoardTools(tool, ctx, run);
    try {
      type Row = { key: string; value: unknown; from: string; projectMaySet: boolean; person?: unknown; project?: unknown };
      const get = () => (tools.get('get_settings')!({}) as { settings: Row[] }).settings;
      const row = (key: string) => get().find((r) => r.key === key)!;
      expect(row('pcb.units')).toMatchObject({ value: 'mm', from: 'default', projectMaySet: true });

      tools.get('set_settings')!({ scope: 'person', values: { 'pcb.units': 'mil', 'code.fontSize': 16 } });
      expect(row('pcb.units')).toMatchObject({ value: 'mil', from: 'person' });
      expect(settings.values['code.fontSize']).toBe(16);

      tools.get('set_settings')!({ scope: 'project', values: { 'pcb.units': 'in' } });
      expect(row('pcb.units')).toMatchObject({ value: 'in', from: 'project', person: 'mil', project: 'in' });
      expect(store.project.preferences).toEqual({ 'pcb.units': 'in' });
      expect(() => tools.get('set_settings')!({ scope: 'project', values: { 'code.fontSize': 20 } })).toThrow(/person's own/);

      // A board an agent makes follows the settings in effect: the project's own here.
      const made = tools.get('create_board')!({ name: 'Remote' }) as { id: string };
      expect(store.project.boards!.find((b) => b.id === made.id)!.pcb!.units).toBe('in');

      store.undo('test');
      store.undo('test');
      expect(store.project.preferences).toBeUndefined();
      // A new project starts its board in the person's units.
      store.newProject('Fresh', 'test', settings.inEffect());
      expect(store.project.pcb.units).toBe('mil');
    } finally {
      store.flush();
    }
  });
});
