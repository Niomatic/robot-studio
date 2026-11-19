import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '@/ui/ContextMenu';
import { boardMenu, type BoardMenuActions, type BoardMenuState } from './boardMenu';

const actions = (): BoardMenuActions => ({ properties: vi.fn(), focus: vi.fn(), rotate: vi.fn(), flip: vi.fn(), remove: vi.fn(), schematic: vi.fn(), robot: vi.fn(), fit: vi.fn(), setup: vi.fn() });
const state = (extra: Partial<BoardMenuState> = {}): BoardMenuState => ({ board: 'Controller carrier', part: null, copper: null, open: false, ...extra });
const labels = (items: MenuItem[]) => items.map((item) => (item === 'separator' ? '—' : item.label));
const pick = (items: MenuItem[], label: string) => items.find((item) => item !== 'separator' && item.label === label) as Exclude<MenuItem, 'separator'>;

describe('the right-click menu of the PCB canvas (briefs 123, 129)', () => {
  it('asks for a component\'s properties and holds what the canvas tools do for it', () => {
    const act = actions();
    const menu = boardMenu(state({ part: { id: 'U1', name: 'Gait controller', placed: true } }), act);
    expect(menu.title).toBe('U1 · Gait controller');
    expect(labels(menu.items)).toEqual(['Properties', 'Focus', 'Rotate 90°', 'Flip to the bottom side', '—', 'Show on the schematic', 'Show on the robot', '—', 'Take off the board']);
    pick(menu.items, 'Flip to the bottom side').run();
    expect(act.flip).toHaveBeenCalled();
    // A part on the bottom offers the way back (brief 168).
    expect(labels(boardMenu(state({ part: { id: 'U1', name: 'Gait controller', placed: true, side: 'bottom' } }), act).items)).toContain('Flip to the top side');
    pick(menu.items, 'Properties').run();
    expect(act.properties).toHaveBeenCalled();
    pick(menu.items, 'Show on the robot').run();
    expect(act.robot).toHaveBeenCalled();
  });

  it('selects what is similar to the track or component the menu is about', () => {
    const act = { ...actions(), selectSimilar: vi.fn() };
    const menu = boardMenu(state({ copper: 'T1', similar: [{ label: 'Tracks of GND', count: 12 }, { label: 'Tracks on Top copper', count: 0 }] }), act);
    const similar = pick(menu.items, 'Select similar');
    expect(similar.items!.map((item) => item !== 'separator' && [item.label, item.hint, !!item.disabled])).toEqual([['Tracks of GND', '12', false], ['Tracks on Top copper', '0', true]]);
    (similar.items![0] as { run(): void }).run();
    expect(act.selectSimilar).toHaveBeenCalledWith(0);
    // Without choices, or without the action, no submenu.
    expect(labels(boardMenu(state({ copper: 'T1' }), act).items)).not.toContain('Select similar');
  });

  it('deletes the tracks and vias a box selected, as one step (brief 187)', () => {
    const act = actions();
    const menu = boardMenu(state({ copperCount: 7 }), act);
    expect(menu.title).toBe('7 tracks and vias');
    pick(menu.items, 'Delete the 7 tracks and vias').run();
    expect(act.remove).toHaveBeenCalled();
  });

  it('switches a component\'s own position lock, a switch that says where it stands (brief 184)', () => {
    const act = { ...actions(), lockPart: vi.fn() };
    const free = pick(boardMenu(state({ part: { id: 'U1', name: 'Gait controller', placed: true } }), act).items, 'Lock position');
    expect(free).toMatchObject({ toggle: false, detail: 'It can be dragged, turned or taken off' });
    free.run();
    expect(act.lockPart).toHaveBeenCalled();
    expect(pick(boardMenu(state({ part: { id: 'U1', name: 'Gait controller', placed: true, locked: true } }), act).items, 'Position locked')).toMatchObject({ toggle: true });
    // Not placed, nothing to lock.
    expect(pick(boardMenu(state({ part: { id: 'U1', name: 'Gait controller', placed: false } }), act).items, 'Lock position').disabled).toBe(true);
  });

  it('cannot turn, frame or take off a component that is not on the board yet', () => {
    const menu = boardMenu(state({ part: { id: 'U2', name: 'Vision computer', placed: false } }), actions());
    expect(['Focus', 'Rotate 90°', 'Flip to the bottom side', 'Take off the board'].map((label) => pick(menu.items, label).disabled)).toEqual([true, true, true, true]);
    expect(pick(menu.items, 'Properties').disabled).toBeFalsy();
  });

  it('is about the selected copper when no component is, and about the board when nothing is', () => {
    const act = actions();
    expect(labels(boardMenu(state({ copper: 'T12' }), act).items)).toEqual(['Properties', 'Focus', '—', 'Remove']);
    const board = boardMenu(state(), act);
    expect(board.title).toBe('Controller carrier');
    expect(labels(board.items)).toEqual(['Properties', 'Board setup…', '—', 'Fit the board']);
    pick(board.items, 'Board setup…').run();
    expect(act.setup).toHaveBeenCalled();
  });

  it('says so when the same item would close the properties', () => {
    expect(labels(boardMenu(state({ open: true }), actions()).items)[0]).toBe('Hide properties');
  });
});
