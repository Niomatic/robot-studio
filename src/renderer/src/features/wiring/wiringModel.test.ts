import { describe, expect, it } from 'vitest';
import { projectForBoard } from '@core/boards';
import { PASSIVES } from '@core/catalog/passives';
import { applyCommand, type Command } from '@core/commands';
import { createProject } from '@core/project';
import { arrangeSchematic, symbolLayout } from '@core/schematic';
import { currentConnectionEndpoint, endOf, netViews, sheetSymbols } from './wiringModel';

function circuit() {
  let project = createProject('Two board sheets');
  const lookup = (id: string) => PASSIVES.find((def) => def.id === id);
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  const second = String(run({ type: 'board.create', name: 'Sensor board' }).id);
  const a = String(run({ type: 'part.add', moduleId: PASSIVES[0].id, boardId: 'PCB1' }).id);
  const b = String(run({ type: 'part.add', moduleId: PASSIVES[3].id, boardId: second }).id);
  run({ type: 'part.update', id: a, patch: { schematic: { x: 100, y: 200 } } });
  run({ type: 'part.update', id: b, patch: { schematic: { x: 400, y: 200 } } });
  run({ type: 'net.connect', pins: [{ partId: a, pinId: '2' }, { partId: b, pinId: '1' }] });
  return { get project() { return project; }, lookup, run, second, a, b };
}

describe('shared schematic sheet contract', () => {
  it('keeps every standard terminal visible and aligned to the drawn lead, including polarity', () => {
    for (const def of PASSIVES) {
      const layout = symbolLayout(def, new Set(['2']));
      expect(layout.pins.map((p) => p.pin.id).sort()).toEqual(def.pins!.map((p) => p.id).sort());
      for (const pin of layout.pins) expect([pin.x % 20, pin.y % 20]).toEqual([0, 0]);
      if (def.schematicSymbol!.kind === 'capacitor-polarized') {
        expect(layout.byId['1'].pin.functions).toContain('POSITIVE_TERMINAL');
        expect(layout.byId['1']).toMatchObject({ x: 40, y: 0, side: 'top' });
        expect(layout.byId['2']).toMatchObject({ x: 40, y: 60, side: 'bottom' });
      }
    }
  });

  it('tidies passives near the controller and connectors beside the supply, rather than the motor bank', () => {
    const project = createProject('Compact electronics');
    const controller = { ...PASSIVES[0], id: 'test.controller', category: 'controller' as const, schematicSymbol: undefined };
    const modules = [controller, PASSIVES[0], PASSIVES.find((def) => def.category === 'connector')!];
    const lookup = (id: string) => modules.find((def) => def.id === id);
    const parts = modules.map((def, index) => ({ id: `X${index}`, moduleId: def.id, name: def.name, position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] }));
    const arranged = arrangeSchematic({ ...project, parts }, lookup);
    expect([arranged.X0.x, arranged.X1.x, arranged.X2.x]).toEqual([420, 800, 80]);
    expect(Math.abs(arranged.X1.x - arranged.X0.x)).toBeLessThan(500);
  });

  it('shows remote endpoints as off-sheet labels while retaining the exact global net identity', () => {
    const t = circuit();
    const before = JSON.stringify(t.project);
    const local = projectForBoard(t.project, 'PCB1');
    const symbols = sheetSymbols(local, t.lookup, false, null);
    const views = netViews(t.project, t.lookup, symbols);
    expect(symbols.map((sym) => sym.part.id)).toEqual([t.a]);
    expect(views).toHaveLength(1);
    expect(views[0].net).toBe(t.project.nets[0]);
    expect(views[0].ends).toEqual([{ x: 140, y: 260, side: 'bottom', ref: { partId: t.a, pinId: '2' } }]);
    expect(views[0].offSheet).toEqual([{ partId: t.b, pinId: '1' }]);
    expect(views[0].label(views[0].ends[0])).toBe(`${views[0].net.name} ↗`);
    expect(views[0].labelled).toBe(true);
    expect(views[0].paths).toEqual([]);
    expect(JSON.stringify(t.project)).toBe(before);
  });

  it('moving a component to this board reveals the same net as a local wire in one shared model', () => {
    const t = circuit();
    const original = t.project.nets[0];
    t.run({ type: 'board.assign', partIds: [t.b], boardId: 'PCB1' });
    const symbols = sheetSymbols(projectForBoard(t.project, 'PCB1'), t.lookup, false, null);
    const view = netViews(t.project, t.lookup, symbols)[0];
    expect(view.net).toEqual(original);
    expect(view.offSheet).toEqual([]);
    expect(view.ends).toHaveLength(2);
    expect(view.labelled).toBe(false);
    expect(view.paths.some((path) => path.includes('140,260'))).toBe(true);
    const moved = sheetSymbols(projectForBoard(t.project, 'PCB1'), t.lookup, false, { [t.a]: { x: 180, y: 300 } });
    expect(endOf(moved, { partId: t.a, pinId: '2' })).toEqual({ x: 220, y: 360, side: 'bottom', ref: { partId: t.a, pinId: '2' } });
    expect(t.project.parts.find((part) => part.id === t.a)!.schematic).toEqual({ x: 100, y: 200 });
    expect(netViews(t.project, t.lookup, [])).toEqual([]);
  });

  it('clears invalid connection choices after a live board removal, part move or pin change', () => {
    const t = circuit();
    const chosen = { board: t.second, part: t.b, pin: '1' };
    expect(currentConnectionEndpoint(t.project, t.lookup, chosen)).toEqual(chosen);
    t.run({ type: 'board.assign', partIds: [t.b], boardId: 'PCB1' });
    expect(currentConnectionEndpoint(t.project, t.lookup, chosen)).toEqual({ board: t.second, part: '', pin: '' });
    t.run({ type: 'board.remove', id: t.second });
    expect(currentConnectionEndpoint(t.project, t.lookup, chosen)).toEqual({ board: 'unassigned', part: '', pin: '' });
    expect(currentConnectionEndpoint(t.project, t.lookup, { board: 'PCB1', part: t.b, pin: 'deleted' })).toEqual({ board: 'PCB1', part: t.b, pin: '' });
  });
});
