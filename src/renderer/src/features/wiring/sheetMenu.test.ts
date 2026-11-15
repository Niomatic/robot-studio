import { describe, expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { Project } from '@core/types';
import type { MenuItem } from '@/ui/ContextMenu';
import { sheetMenu, type SheetActions } from './sheetMenu';

/** What was right-clicked: an element inside a unit, a net, or neither. */
const on = (attrs: Record<string, string>) => ({ closest: (selector: string) => {
  const name = /\[(.+)\]/.exec(selector)![1];
  return name in attrs ? { getAttribute: () => attrs[name] } : null;
} }) as unknown as Element;

function setup(editable = true) {
  const project: Project = { ...createProject('Menu'), parts: [{ id: 'U1', moduleId: 'm', name: 'Gait controller', position: [0, 0, 0], rotation: [0, 0, 0], schematicAppearance: { title: 'ESP32 controller' } }], nets: [{ id: 'N1', name: 'TX', nodes: [] }] };
  const act: SheetActions = { editable, allPins: false, details: vi.fn(), customize: vi.fn(), manage: vi.fn(), showIn3D: vi.fn(), openCode: vi.fn(), programmable: (id: string) => id === 'U1', turn: vi.fn(), turnable: () => false, selectNet: vi.fn(), routeAutomatically: vi.fn(), add: vi.fn(), tidy: vi.fn(), fit: vi.fn(), actualSize: vi.fn(), togglePins: vi.fn() };
  return { project, act };
}
const labels = (items: MenuItem[]) => items.map((item) => item === 'separator' ? '—' : item.label);
const pick = (items: MenuItem[], label: string) => (items.find((item) => item !== 'separator' && item.label === label) as Exclude<MenuItem, 'separator'>);

describe('the right-click menu of a schematic sheet (briefs 123, 129)', () => {
  it('offers a unit its details, its code when it is programmed, its picture and title, managing it, and the 3D view', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), act);
    expect(menu.title).toBe('U1 · ESP32 controller');
    expect(labels(menu.items)).toEqual(['Details', 'Wiring', '—', 'Open its code', '—', 'Picture and title…', 'Manage…', '—', 'Show in 3D']);
    pick(menu.items, 'Details').run();
    expect(act.details).toHaveBeenCalledWith({ part: 'U1' }, 'overview');
    pick(menu.items, 'Wiring').run();
    expect(act.details).toHaveBeenCalledWith({ part: 'U1' }, 'wiring');
    pick(menu.items, 'Open its code').run();
    expect(act.openCode).toHaveBeenCalledWith('U1');
    pick(menu.items, 'Picture and title…').run();
    expect(act.customize).toHaveBeenCalledWith({ kind: 'part', id: 'U1' });
    pick(menu.items, 'Show in 3D').run();
    expect(act.showIn3D).toHaveBeenCalledWith('U1');
    // A device view is read-only: nothing to manage there.
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), setup(false).act).items)).not.toContain('Manage…');
  });

  it('offers a net its details and its wires, and automatic routing only when it was drawn by hand', () => {
    const { project, act } = setup();
    pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items, 'Details').run();
    expect(act.details).toHaveBeenCalledWith({ net: 'N1' });
    expect(pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items, 'Route automatically').disabled).toBe(true);
    const drawn = { ...project, schematicWires: { N1: [{ from: { partId: 'U1', pinId: 'A' }, to: { partId: 'U1', pinId: 'B' }, via: [] }] } };
    const menu = sheetMenu(drawn, on({ 'data-net-id': 'N1' }), act);
    expect(menu.title).toBe('TX');
    pick(menu.items, 'Route automatically').run();
    expect(act.routeAutomatically).toHaveBeenCalledWith('N1');
  });

  it('offers the sheet what need not be in the dock', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({}), act).items)).toEqual(['Add a component…', '—', 'Fit view', 'Actual size', 'Show all pins', '—', 'Tidy sheet']);
    expect(labels(sheetMenu(project, on({}), setup(false).act).items)).toEqual(['Fit view', 'Actual size', 'Show all pins']);
  });
  it('offers to turn a symbol that can be turned, on a sheet that can be edited (brief 138)', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), act).items)).not.toContain('Turn a quarter');
    const turnable = { ...act, turnable: () => true };
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), turnable);
    expect(labels(menu.items)).toContain('Turn a quarter');
    pick(menu.items, 'Turn a quarter').run();
    expect(act.turn).toHaveBeenCalledWith('U1');
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...turnable, editable: false }).items)).not.toContain('Turn a quarter');
  });
});
