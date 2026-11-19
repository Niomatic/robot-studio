import { describe, expect, it } from 'vitest';
import { applyChanges, changesBetween, HistoryConflict, isHistoryScope, placeScope, scopeName, scopeOfCommand } from './history';

const board = () => ({
  name: 'Robot',
  parts: [{ id: 'U1', name: 'ESP32', schematic: { x: 0, y: 0 } }, { id: 'R1', name: 'Pull-up', schematic: { x: 10, y: 0 } }],
  pcb: { width: 60, traces: [{ id: 'T1', layer: 'top', points: [[0, 0], [5, 0]] }], placements: { U1: { x: 1, y: 1 } } as Record<string, { x: number; y: number }> },
});

describe("each place's own history (brief 191)", () => {
  it('names the place a change belongs to', () => {
    expect(scopeOfCommand({ type: 'pcb.trace.remove' } as never)).toBe('pcb');
    expect(scopeOfCommand({ type: 'schematic.move' } as never)).toBe('schematic');
    expect(scopeOfCommand({ type: 'net.connect' } as never)).toBe('schematic');
    expect(scopeOfCommand({ type: 'firmware.write' } as never)).toBe('code');
    expect(scopeOfCommand({ type: 'part.add' } as never)).toBe('assembly');
    expect(placeScope('controls')).toBe('assembly');
    expect(isHistoryScope('pcb') && isHistoryScope('edit:part:custom.bracket') && !isHistoryScope('elsewhere') && !isHistoryScope(3)).toBe(true);
    expect(scopeName('mechanical')).toBe('Parts');
  });

  it('takes one change back on top of a later change of another place', () => {
    const start = board();
    // The schematic moves R1; then the PCB adds a track.
    const moved = structuredClone(start); moved.parts[1].schematic.x = 40;
    const routed = structuredClone(moved); routed.pcb.traces.push({ id: 'T2', layer: 'bottom', points: [[1, 1], [2, 2]] });
    const schematic = changesBetween(start, moved);
    expect(schematic).toEqual([{ kind: 'set', path: ['parts', { id: 'R1' }, 'schematic', 'x'], before: 10, after: 40 }]);
    // Undone in the schematic: R1 goes back, the PCB's new track stays.
    const undone = applyChanges(routed, schematic, true);
    expect(undone.parts[1].schematic.x).toBe(10);
    expect(undone.pcb.traces.map((trace) => trace.id)).toEqual(['T1', 'T2']);
    // Redone: R1 is moved again.
    expect(applyChanges(undone, schematic, false).parts[1].schematic.x).toBe(40);
    // The input is never changed.
    expect(routed.parts[1].schematic.x).toBe(40);
  });

  it('takes back what was added and removed in lists of things with ids, and their order', () => {
    const start = board();
    const after = structuredClone(start);
    after.pcb.traces = [{ id: 'T3', layer: 'top', points: [[9, 9], [8, 8]] }];
    after.parts.reverse();
    delete (after.pcb.placements as Record<string, unknown>).U1;
    const changes = changesBetween(start, after);
    expect(changes.map((change) => change.kind).sort()).toEqual(['delete', 'insert', 'order', 'set']);
    const back = applyChanges(after, changes, true);
    expect(back).toEqual(start);
    expect(applyChanges(back, changes, false)).toEqual(after);
  });

  it('refuses to take back a change whose things were changed again since', () => {
    const start = board();
    const added = structuredClone(start); added.parts.push({ id: 'C1', name: 'Capacitor', schematic: { x: 0, y: 20 } });
    const added2 = changesBetween(start, added);
    // Another place moved the new part: the add cannot be taken back alone.
    const movedAgain = structuredClone(added); movedAgain.parts[2].schematic.y = 30;
    expect(() => applyChanges(movedAgain, added2, true)).toThrow(HistoryConflict);
    // Nothing else changed: it goes back.
    expect(applyChanges(added, added2, true).parts.map((part) => part.id)).toEqual(['U1', 'R1']);
  });
});
