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
  const act: SheetActions = {
    editable, allPins: false, selected: 1, details: vi.fn(), customize: vi.fn(), manage: vi.fn(), showIn3D: vi.fn(), showOnPcb: vi.fn(), onBoard: () => false, openCode: vi.fn(), programmable: (id: string) => id === 'U1',
    turn: vi.fn(), turnable: () => false, mirror: vi.fn(), mirrorable: () => false, copy: vi.fn(), duplicate: vi.fn(), selectAll: vi.fn(), connectFrom: vi.fn(), noConnect: vi.fn(), flagged: () => false, wiredPin: () => false,
    labels: vi.fn(), selectNet: vi.fn(), routeAutomatically: vi.fn(), add: vi.fn(), fit: vi.fn(), actualSize: vi.fn(), togglePins: vi.fn(),
  };
  return { project, act };
}
const labels = (items: MenuItem[]) => items.map((item) => item === 'separator' ? '—' : item.label);
const pick = (items: MenuItem[], label: string) => (items.find((item) => item !== 'separator' && item.label === label) as Exclude<MenuItem, 'separator'>);

describe('the right-click menu of a schematic sheet (briefs 123, 129)', () => {
  it('offers a unit its details, its code when it is programmed, its picture and title, managing it, and the 3D view', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), act);
    expect(menu.title).toBe('U1 · ESP32 controller');
    expect(labels(menu.items)).toEqual(['Details', 'Wiring', '—', 'Open its code', '—', 'Copy', 'Duplicate', '—', 'Picture and title…', 'Manage…', '—', 'Show in 3D']);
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
    expect(labels(sheetMenu(project, on({}), act).items)).toEqual(['Add a component…', '—', 'Select all', 'Fit view', 'Actual size', 'Show all pins']);
    expect(labels(sheetMenu(project, on({}), { ...act, paste: vi.fn() }).items)).toEqual(['Add a component…', 'Paste here', '—', 'Select all', 'Fit view', 'Actual size', 'Show all pins']);
    expect(labels(sheetMenu(project, on({}), setup(false).act).items)).toEqual(['Select all', 'Fit view', 'Actual size', 'Show all pins']);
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

  it('offers a pin to start a connection and to be flagged not connected, unless it is wired', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), act);
    expect(menu.title).toBe('U1.IO4');
    expect(labels(menu.items).slice(0, 3)).toEqual(['Connect from U1.IO4', 'Mark as not connected', '—']);
    pick(menu.items, 'Mark as not connected').run();
    expect(act.noConnect).toHaveBeenCalledWith({ partId: 'U1', pinId: 'IO4' }, true);
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), { ...act, flagged: () => true }).items)).toContain('Remove the no-connect flag');
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), { ...act, wiredPin: () => true }).items).slice(0, 2)).toEqual(['Connect from U1.IO4', '—']);
  });

  it('mirrors, copies and cross-probes a unit, and names how many symbols an action takes', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...act, mirrorable: () => true, onBoard: () => true, selected: 3 });
    expect(labels(menu.items)).toEqual(expect.arrayContaining(['Mirror 3 symbols', 'Copy 3 symbols', 'Duplicate 3 symbols', 'Show on the PCB']));
    pick(menu.items, 'Mirror 3 symbols').run();
    expect(act.mirror).toHaveBeenCalledWith('U1');
    pick(menu.items, 'Show on the PCB').run();
    expect(act.showOnPcb).toHaveBeenCalledWith('U1');
  });

  it('draws a net with labels, or as wires again', () => {
    const { project, act } = setup();
    pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items, 'Draw as labels').run();
    expect(act.labels).toHaveBeenCalledWith('N1', true);
    pick(sheetMenu({ ...project, schematicLabels: ['N1'] }, on({ 'data-net-id': 'N1' }), act).items, 'Draw as wires').run();
    expect(act.labels).toHaveBeenCalledWith('N1', false);
  });
});
