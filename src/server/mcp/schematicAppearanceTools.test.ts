import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { resolvedSchematicAppearance } from '@core/schematicAppearance';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerSchematicAppearanceTools } from './schematicAppearanceTools';

it('sets an avatar through MCP with shared undo/redo and no changes to its module pinout', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-avatar-tools-')));
  const partId = String(store.dispatch({ type: 'part.add', moduleId: 'motor.servo.ds3218' }, 'test').id);
  const moduleBefore = structuredClone(store.lookup(store.project.parts[0].moduleId));
  const handlers = new Map<string, (args: any) => any>();
  const tool: ToolRegistrar = (name, options, handler) => {
    expect(options.write === true).toBe(name === 'set_schematic_appearance');
    handlers.set(name, handler);
  };
  registerSchematicAppearanceTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'mcp'));
  try {
    const target = { kind: 'part' as const, id: partId };
    expect(handlers.get('set_schematic_appearance')!({ target, appearance: { icon: 'dc-motor', color: '#2A6F91' } })).toMatchObject({ target, customized: true, icon: 'dc-motor', color: '#2a6f91', hasImage: false });
    expect(resolvedSchematicAppearance(store.project, store.lookup, target)).toEqual({ icon: 'dc-motor', color: '#2a6f91' });
    store.undo('test');
    expect(resolvedSchematicAppearance(store.project, store.lookup, target)).toEqual({ icon: 'servo' });
    store.redo('test');
    expect(resolvedSchematicAppearance(store.project, store.lookup, target).icon).toBe('dc-motor');
    expect(store.lookup(store.project.parts[0].moduleId)).toEqual(moduleBefore);
    handlers.get('set_schematic_appearance')!({ target, appearance: null });
    expect(resolvedSchematicAppearance(store.project, store.lookup, target)).toEqual({ icon: 'servo' });
  } finally { store.flush(); }
});

it('reads effective inheritance compactly and returns embedded image data only on explicit request', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-avatar-read-')));
  const partId = String(store.dispatch({ type: 'part.add', moduleId: 'motor.servo.ds3218' }, 'test').id);
  const handlers = new Map<string, (args: any) => any>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler); };
  registerSchematicAppearanceTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'mcp'));
  try {
    const imageDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
    const target = { kind: 'part', id: partId };
    handlers.get('set_schematic_appearance')!({ target: { kind: 'group', id: 'actuators' }, appearance: { imageDataUrl, color: '#123456' } });
    const changed = handlers.get('set_schematic_appearance')!({ target, appearance: { icon: 'servo' } });
    expect(JSON.stringify(changed)).not.toContain('data:image');
    const before = structuredClone(store.project);
    const read = handlers.get('get_schematic_appearance')!({ target });
    expect(read).toEqual({ target, groupId: 'actuators', override: { icon: 'servo', hasImage: false }, inheritedGroup: { color: '#123456', hasImage: true }, resolved: { icon: 'servo', color: '#123456', hasImage: true } });
    expect(JSON.stringify(read)).not.toContain('data:image');
    expect(handlers.get('get_schematic_appearance')!({ target, includeImageData: true }).resolved.imageDataUrl).toBe(imageDataUrl);
    expect(handlers.get('get_schematic_appearance')!({ target: { kind: 'group', id: 'actuators' } })).toMatchObject({ inheritedGroup: null, override: { hasImage: true } });
    expect(() => handlers.get('get_schematic_appearance')!({ target: { kind: 'board', id: 'missing' } })).toThrow();
    expect(store.project).toEqual(before);
    handlers.get('set_schematic_appearance')!({ target, appearance: { icon: 'servo', imageDataUrl: null } });
    const suppressed = handlers.get('get_schematic_appearance')!({ target });
    expect(suppressed.override).toEqual({ icon: 'servo', hasImage: false, imageDataUrl: null });
    expect(suppressed.resolved).toEqual({ icon: 'servo', color: '#123456', hasImage: false, imageDataUrl: null });
    expect(suppressed.inheritedGroup).toEqual({ color: '#123456', hasImage: true });
    expect(JSON.stringify(suppressed)).not.toContain('data:image');
  } finally { store.flush(); }
});

it('reads a picture an agent has as a file, and only a real image of the allowed size', () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-avatar-file-'));
  const store = new ProjectStore(dir);
  const partId = String(store.dispatch({ type: 'part.add', moduleId: 'motor.servo.ds3218' }, 'test').id);
  const handlers = new Map<string, (args: any) => any>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler); };
  registerSchematicAppearanceTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'mcp'));
  const set = (appearance: Record<string, unknown>) => handlers.get('set_schematic_appearance')!({ target: { kind: 'part', id: partId }, appearance });
  try {
    const png = join(dir, 'servo.png'), text = join(dir, 'notes.png');
    writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=', 'base64'));
    writeFileSync(text, 'not a picture');
    expect(set({ imageFile: png })).toMatchObject({ hasImage: true });
    expect(store.project.parts[0].schematicAppearance?.imageDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(() => set({ imageFile: text })).toThrow(/PNG, JPEG or WebP/);
    expect(() => set({ imageFile: 'servo.png' })).toThrow(/absolute path/);
    expect(() => set({ imageFile: png, imageDataUrl: null })).toThrow(/not both/);
  } finally { store.flush(); }
});
