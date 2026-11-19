import { describe, expect, it } from 'vitest';
import type { ShopMachine } from '@core/build';
import type { Machine } from '@core/workshop';
import { makeProgress, nextCheck } from './makeProgress';

const printer = { id: 'm1', kind: 'printer', name: 'Prusa MK4', size: [250, 210, 220], materials: [], calibrations: [] } as unknown as Machine;
const shop = (machine?: Machine, fits: 'yes' | 'no' = 'yes'): ShopMachine => ({ shop: '3d-print', ...(machine ? { machine } : {}), choices: machine ? [machine] : [], parts: machine ? [{ moduleId: 'a', name: 'Top plate', fit: { fits, ...(fits === 'no' ? { text: 'too large' } : {}) } as never }] : [], unknownMaterials: [], calibrations: [], settings: [] });

describe('the path of the Make step', () => {
  it('asks first for what the parts leave unsaid', () => {
    const checks = makeProgress({ parts: 3, unsaid: 2, machines: [shop()], printing: { parts: 3, sliced: 0, slicer: 'PrusaSlicer', slicerReady: true } });
    expect(checks.map((c) => [c.id, c.state])).toEqual([['described', 'now'], ['machines', 'todo'], ['sliced', 'todo'], ['files', 'todo']]);
    expect(nextCheck(checks).action).toEqual({ kind: 'unsaid' });
  });

  it('then for the machine a shop has none of, by its kind', () => {
    const next = nextCheck(makeProgress({ parts: 3, unsaid: 0, machines: [shop()], printing: { parts: 3, sliced: 0, slicer: 'PrusaSlicer', slicerReady: true } }));
    expect(next.id).toBe('machines');
    expect(next.action).toEqual({ kind: 'workshop', adding: 'printer' });
    expect(next.button).toBe('Add a 3D printer');
  });

  it('says which parts do not fit', () => {
    const next = nextCheck(makeProgress({ parts: 1, unsaid: 0, machines: [shop(printer, 'no')] }));
    expect(next.title).toBe('1 part does not fit Prusa MK4');
    expect(next.action).toEqual({ kind: 'workshop', machine: 'm1' });
  });

  it('installs the slicer before it slices, then slices what is left', () => {
    const base = { parts: 4, unsaid: 0, machines: [shop(printer)] };
    expect(nextCheck(makeProgress({ ...base, printing: { parts: 4, sliced: 0, slicer: 'PrusaSlicer', slicerReady: false, printer } })).action).toEqual({ kind: 'workshop', machine: 'm1', tab: 'slicer' });
    const next = nextCheck(makeProgress({ ...base, printing: { parts: 4, sliced: 1, slicer: 'PrusaSlicer', slicerReady: true, printer } }));
    expect([next.title, next.action, next.button]).toEqual(['Slice the 3 printed parts left', { kind: 'slice' }, 'Slice the rest']);
  });

  it('opens a board that is not ready to order, before the printed parts are sliced (brief 214)', () => {
    const base = { parts: 2, unsaid: 0, machines: [shop(printer)], printing: { parts: 2, sliced: 0, slicer: 'PrusaSlicer', slicerReady: true, printer } };
    const waiting = makeProgress({ ...base, boards: { count: 1, waiting: { id: 'PCB1', name: 'Controller carrier', why: 'The board is not routed yet.' } } });
    expect(waiting.map((c) => c.id)).toEqual(['described', 'machines', 'boards', 'sliced', 'files']);
    expect(nextCheck(waiting)).toMatchObject({ id: 'boards', title: 'Controller carrier is not ready to order', action: { kind: 'board', board: 'PCB1' } });
    expect(nextCheck(makeProgress({ ...base, boards: { count: 2 } })).id).toBe('sliced');
    // A robot without a board has no such check.
    expect(makeProgress(base).some((c) => c.id === 'boards')).toBe(false);
  });

  it('leaves the files last, and leads to the folder once everything is done', () => {
    const checks = makeProgress({ parts: 2, unsaid: 0, machines: [shop(printer)], printing: { parts: 2, sliced: 2, slicer: 'PrusaSlicer', slicerReady: true, printer }, written: 'today' });
    expect(checks.every((c) => c.state === 'done')).toBe(true);
    expect(nextCheck(checks).action).toEqual({ kind: 'reveal' });
  });

  it('has no slicing step without printed parts', () => {
    expect(makeProgress({ parts: 1, unsaid: 0, machines: [] }).map((c) => c.id)).toEqual(['described', 'machines', 'files']);
  });
});
