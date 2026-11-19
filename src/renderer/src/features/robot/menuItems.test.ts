import { describe, expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef, Project } from '@core/types';
import type { MenuItem } from '@/ui/ContextMenu';
import { robotMenu, type RobotMenuActions, type RobotMenuState } from './menuItems';

const module = (id: string, extra: Partial<ModuleDef> = {}): ModuleDef => ({ id, name: id, domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [] }, ...extra }) as ModuleDef;
const MODULES: Record<string, ModuleDef> = {
  cover: module('cover', { manufacturing: { process: '3d-print', material: 'PETG' } }),
  servo: module('servo', { category: 'motor', pins: [{ id: 'SIG', name: 'SIG', kind: 'input' }] as unknown as ModuleDef['pins'] }),
  wire: module('wire', { category: 'wire' }),
  board: module('board', { board: { id: 'PCB1', source: 's' }, manufacturing: { process: 'pcb', material: 'FR-4' } }),
};
const part = (id: string, moduleId: string, extra = {}) => ({ id, moduleId, name: `${moduleId} ${id}`, position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], ...extra });

function setup(state: Partial<RobotMenuState> = {}) {
  const project: Project = {
    ...createProject('Menu'),
    assemblies: [{ id: 'A1', name: 'Body' }, { id: 'A2', name: 'Spare' }],
    parts: [part('P1', 'cover', { assemblyId: 'A1' }), part('M1', 'servo'), part('W1', 'wire', { route: [{ partId: 'M1' }, { partId: 'P1' }] }), part('P2', 'cover', { visible: false }), part('B1', 'board', { assemblyId: 'A1' })],
  };
  const act: RobotMenuActions = { details: vi.fn(), openAssembly: vi.fn(), setVisible: vi.fn(), duplicatePart: vi.fn(), removeParts: vi.fn(), duplicateAssembly: vi.fn(), removeAssembly: vi.fn(), edit: vi.fn(), editPcb: vi.fn(), openSchematic: vi.fn(), setHardware: vi.fn(), showRobot: vi.fn(), add: vi.fn(), fit: vi.fn(), pickFaces: vi.fn(), orient: vi.fn(), orientMenu: vi.fn(), selector: vi.fn(), keys: vi.fn() };
  const menu = (target: Parameters<typeof robotMenu>[2], more: Partial<RobotMenuState> = {}) => robotMenu(project, (id) => MODULES[id], target, { selection: [], focus: null, pickMode: false, canAdd: true, ...state, ...more }, act)!;
  return { act, menu };
}
type Item = Exclude<MenuItem, 'separator'>;
/** The rows of the hierarchy a thing sits in: the first rows of its menu, set in level by level. */
const tree = (items: MenuItem[]) => items.filter((item): item is Item => item !== 'separator' && item.indent !== undefined);
/** What the menu holds after those rows (and the line under them). */
const labels = (items: MenuItem[]) => {
  const rest = items.slice(tree(items).length);
  return (tree(items).length && rest[0] === 'separator' ? rest.slice(1) : rest).map((item) => (item === 'separator' ? '—' : item.label));
};
const pick = (items: MenuItem[], label: string) => items.find((item) => item !== 'separator' && item.label === label) as Exclude<MenuItem, 'separator'>;

describe('the right-click menu of the Robot place (briefs 123, 129)', () => {
  it('asks for a made part\'s details and how it is made, and holds what need not be in the dock', () => {
    const { act, menu } = setup();
    const m = menu({ part: 'P1' });
    expect(m.title).toBe('cover P1 · P1');
    expect(labels(m.items)).toEqual(['Details', 'Material & making', '—', 'Open “Body”', 'Hide', 'Duplicate', '—', 'Delete']);
    pick(m.items, 'Details').run();
    expect(act.details).toHaveBeenCalledWith('overview');
    pick(m.items, 'Material & making').run();
    expect(act.details).toHaveBeenCalledWith('making');
    pick(m.items, 'Open “Body”').run();
    expect(act.openAssembly).toHaveBeenCalledWith('A1');
    pick(m.items, 'Hide').run();
    expect(act.setVisible).toHaveBeenCalledWith('P1', false);
    pick(m.items, 'Delete').run();
    expect(act.removeParts).toHaveBeenCalledWith(['P1']);
  });

  it('gives a bought part its data sheet, and its wiring when it has pins', () => {
    const { act, menu } = setup();
    const m = menu({ part: 'M1' });
    expect(labels(m.items)).toEqual(['Details', 'Specifications', 'Wiring', '—', 'Hide', 'Icon', 'Duplicate', '—', 'Delete']);
    pick(m.items, 'Wiring').run();
    expect(act.details).toHaveBeenCalledWith('wiring');
  });

  it('lets the kind of hardware an electrical part is be chosen, as its module says or another (brief 193)', () => {
    const { act, menu } = setup();
    const icon = pick(menu({ part: 'M1' }).items, 'Icon');
    // A motor whose module says nothing more is a motor; a plate has no kind.
    expect(icon.detail).toBe('Motor');
    const kinds = icon.items!.filter((item): item is Item => item !== 'separator');
    expect(kinds[0]).toMatchObject({ label: 'As its module says: Motor', on: true });
    expect(kinds.map((item) => item.label)).toContain('Camera');
    kinds.find((item) => item.label === 'Servo')!.run();
    kinds[0].run();
    expect(act.setHardware).toHaveBeenNthCalledWith(1, 'M1', 'servo');
    expect(act.setHardware).toHaveBeenNthCalledWith(2, 'M1', null);
    expect(menu({ part: 'P1' }).items.some((item) => item !== 'separator' && item.label === 'Icon')).toBe(false);
  });

  it('does not copy a wire, shows a hidden part again, and leads out of an opened sub-assembly', () => {
    const { menu } = setup();
    expect(labels(menu({ part: 'W1' }).items)).not.toContain('Duplicate');
    expect(labels(menu({ part: 'P2' }).items)).toContain('Show');
    const inside = labels(menu({ part: 'P1' }, { focus: 'A1' }).items);
    expect(inside).toContain('Back to the whole robot');
    expect(inside).not.toContain('Open “Body”');
  });

  it('is about all of them when one of several selected parts is right-clicked', () => {
    const { act, menu } = setup();
    const m = menu({ part: 'M1' }, { selection: ['P1', 'M1'] });
    expect(m.title).toBe('2 parts');
    expect(labels(m.items)).toEqual(['Details', '—', 'Delete 2 parts']);
    pick(m.items, 'Delete 2 parts').run();
    expect(act.removeParts).toHaveBeenCalledWith(['P1', 'M1']);
    // A part outside the selection is about itself.
    expect(menu({ part: 'W1' }, { selection: ['P1', 'M1'] }).title).toBe('wire W1 · W1');
  });

  it('opens, copies, dissolves and deletes a sub-assembly — and deletes nothing when it is empty', () => {
    const { act, menu } = setup();
    const m = menu({ assembly: 'A1' });
    expect(labels(m.items)).toEqual(['Details', 'Open', 'Duplicate with everything inside', '—', 'Dissolve', 'Delete with its parts']);
    pick(m.items, 'Dissolve').run();
    expect(act.removeAssembly).toHaveBeenCalledWith('A1', false);
    expect(pick(m.items, 'Delete with its parts').disabled).toBe(false);
    expect(pick(menu({ assembly: 'A2' }).items, 'Delete with its parts').disabled).toBe(true);
    expect(labels(menu({ assembly: 'A1' }, { focus: 'A1' }).items)).toContain('Back to the whole robot');
  });

  it('gives the view itself its own few actions; adding and picking faces only where the robot is built', () => {
    const { act, menu } = setup();
    const m = menu({ view: true });
    expect(labels(m.items)).toEqual(['Add…', '—', 'Fit the view', 'View orientation', 'Pick faces', '—', 'Keyboard shortcuts']);
    pick(m.items, 'Fit the view').run();
    expect(act.fit).toHaveBeenCalled();
    pick(m.items, 'View orientation').run();
    expect(act.orientMenu).toHaveBeenCalled();
    pick(m.items, 'Keyboard shortcuts').run();
    expect(act.keys).toHaveBeenCalled();
    expect(labels(menu({ view: true }, { canAdd: false }).items)).toEqual(['Fit the view', 'View orientation', '—', 'Keyboard shortcuts']);
    expect(labels(menu({ view: true }, { pickMode: true, focus: 'A1' }).items)).toEqual(['Add…', '—', 'Fit the view', 'View orientation', 'Stop picking faces', '—', 'Back to the whole robot', '—', 'Keyboard shortcuts']);
  });

  it('lists the standard views of SolidWorks with their keys under Space (brief 144)', () => {
    const { act, menu } = setup();
    const m = menu({ orient: true });
    expect(m.title).toBe('View orientation');
    expect(labels(m.items)).toEqual(['Front', 'Back', 'Left', 'Right', 'Top', 'Bottom', 'Isometric', 'Normal to', '—', 'View selector', 'Fit the view']);
    expect((m.items.filter((i) => i !== 'separator') as Exclude<MenuItem, 'separator'>[]).map((i) => i.hint)).toEqual(['Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6', 'Ctrl+7', 'Ctrl+8', 'Ctrl+Space', 'F']);
    pick(m.items, 'Top').run();
    expect(act.orient).toHaveBeenCalledWith('top');
    pick(m.items, 'Normal to').run();
    expect(act.orient).toHaveBeenCalledWith('normal');
    // The View Selector: the cube around the robot (brief 190).
    pick(m.items, 'View selector').run();
    expect(act.selector).toHaveBeenCalled();
    // Normal To says what it will look at.
    expect(pick(m.items, 'Normal to').detail).toMatch(/nearest/);
    expect(pick(menu({ orient: true }, { facePicked: true }).items, 'Normal to').detail).toMatch(/face that is picked/);
  });

  it('starts with the hierarchy the part sits in, and opens any level of it in a window of its own (brief 175)', () => {
    const { act, menu } = setup();
    const rows = tree(menu({ part: 'P1' }).items);
    expect(rows.map((row) => [row.indent, row.label, row.hint])).toEqual([[0, 'Menu', 'Whole robot'], [1, 'Body', 'Edit ↗'], [2, 'cover P1 · P1', 'Edit ↗']]);
    // The part itself is the last level, marked as where one is.
    expect(rows.map((row) => !!row.on)).toEqual([false, false, true]);
    rows[0].run();
    expect(act.showRobot).toHaveBeenCalled();
    rows[1].run();
    expect(act.edit).toHaveBeenLastCalledWith({ assembly: 'A1' });
    rows[2].run();
    expect(act.edit).toHaveBeenLastCalledWith({ part: 'P1' });
    // A part straight under the robot has two levels; a sub-assembly ends at itself.
    expect(tree(menu({ part: 'M1' }).items).map((row) => row.label)).toEqual(['Menu', 'servo M1 · M1']);
    expect(tree(menu({ assembly: 'A1' }).items).map((row) => [row.label, row.hint])).toEqual([['Menu', 'Whole robot'], ['Body', 'Edit ↗']]);
  });

  it('offers no window for a wire, nor for the level the window already edits, nor for several parts', () => {
    const { menu } = setup();
    const wire = tree(menu({ part: 'W1' }).items);
    expect(wire.map((row) => [row.label, row.hint, !!row.disabled])).toEqual([['Menu', 'Whole robot', false], ['wire W1 · W1', undefined, true]]);
    const inItsWindow = tree(menu({ part: 'P1' }, { editing: { assembly: 'A1' } }).items);
    expect(inItsWindow.map((row) => [row.hint, !!row.disabled])).toEqual([['Whole robot', false], ['Open here', true], ['Edit ↗', false]]);
    expect(tree(menu({ part: 'M1' }, { selection: ['P1', 'M1'] }).items)).toEqual([]);
  });

  it('has nothing to say about a part that is gone', () => {
    const { act } = setup();
    expect(robotMenu(createProject('Empty'), () => undefined, { part: 'X9' }, { selection: [], focus: null, pickMode: false, canAdd: true }, act)).toBeNull();
  });

  it('opens a circuit board where it is designed, never copies it, and takes it out of the robot whole (brief 189)', () => {
    const { act, menu } = setup();
    const m = menu({ part: 'B1' });
    expect(labels(m.items)).toEqual(['Open in PCB', 'Open its schematic', 'Details', '—', 'Open “Body”', 'Hide', '—', 'Take out of the robot']);
    pick(m.items, 'Open in PCB').run!();
    pick(m.items, 'Open its schematic').run!();
    pick(m.items, 'Take out of the robot').run!();
    expect(act.editPcb).toHaveBeenCalledWith('PCB1');
    expect(act.openSchematic).toHaveBeenCalledWith('PCB1');
    expect(act.removeParts).toHaveBeenCalledWith(['B1']);
  });
});
