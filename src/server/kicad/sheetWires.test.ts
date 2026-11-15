import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { createProject } from '@core/project';
import type { WirePoint, WireSegment } from '@core/schematicRouting';
import type { ModuleDef, Project } from '@core/types';
import { pageWires } from './sheetWires';

/** A small module box: four pins on its left, four on its right. */
const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: ['A', 'B', 'C', 'D'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io' as const, side: 'left' as const }, { id: `R${name}`, name: `R${name}`, kind: 'io' as const, side: 'right' as const }]),
};
const lookup = (id: string) => (id === BOX.id ? BOX : undefined);
const pin = (text: string) => ({ partId: text.split('.')[0], pinId: text.split('.')[1] });

/** U1 left of U2, U3 below U2, all on the board's one page; more boxes off the board where asked. */
function sheet(offBoard: [number, number][] = []) {
  let project: Project = createProject('KiCad wires');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  for (const [x, y, boardId] of [[100, 100, 'PCB1'], [600, 100, 'PCB1'], [600, 500, 'PCB1'], ...offBoard.map(([x, y]) => [x, y, undefined] as const)] as const) {
    const id = String(run({ type: 'part.add', moduleId: BOX.id, ...(boardId ? { boardId } : {}) }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y } } });
  }
  return { get project() { return project; }, run };
}
const wires = (project: Project) => pageWires(project, lookup, (part) => part.schematic!, () => '');
const inside = (p: WirePoint, [a, b]: WireSegment) => (a.x === b.x ? p.x === a.x && p.y > Math.min(a.y, b.y) && p.y < Math.max(a.y, b.y) : p.y === a.y && p.x > Math.min(a.x, b.x) && p.x < Math.max(a.x, b.x));

describe('the wires a board page draws, for KiCad', () => {
  it('cuts them at every joint, dots the joints of three, and names the net with one label off every pin', () => {
    const t = sheet();
    const { netId } = t.run({ type: 'net.connect', name: 'TX', pins: [pin('U1.RA'), pin('U2.LA'), pin('U3.LA')] }) as { netId: string };
    const { nets, warnings } = wires(t.project);
    expect(warnings).toEqual([]);
    const tx = nets.get(netId)!;
    expect(tx.segments.length).toBeGreaterThan(2);
    // KiCad joins wires only end to end: no end lies part-way along another wire.
    for (const s of tx.segments) for (const t2 of tx.segments) for (const p of t2) expect(inside(p, s)).toBe(false);
    const ends = (p: WirePoint) => tx.segments.flat().filter((q) => q.x === p.x && q.y === p.y).length;
    expect(tx.junctions.length).toBeGreaterThan(0);
    for (const junction of tx.junctions) expect(ends(junction)).toBeGreaterThanOrEqual(2);
    expect(tx.labelled).toEqual([]);
    const name = tx.name!;
    expect(tx.segments.some(([a, b]) => (a.x === name.at.x && b.x === name.at.x) || (a.y === name.at.y && b.y === name.at.y))).toBe(true);
    expect([{ x: 280, y: 140 }, { x: 580, y: 140 }, { x: 580, y: 540 }]).not.toContainEqual(name.at);
  });

  it('leaves to labels a net that leaves the page, and one that would touch a pin KiCad has on that page', () => {
    // U4 is not on the board: the board's page does not draw it, but KiCad puts it on the same page here.
    const t = sheet([[400, 300], [380, 100]]);
    t.run({ type: 'net.connect', name: 'OFF', pins: [pin('U1.RB'), pin('U4.LA')] });
    const { netId } = t.run({ type: 'net.connect', name: 'TX', pins: [pin('U1.RA'), pin('U2.LA')] }) as { netId: string };
    // U5's left pin LA is at (360, 140), on TX's straight wire from (280, 140) to (580, 140).
    const { nets, warnings } = wires(t.project);
    expect(nets.size).toBe(0);
    expect(warnings).toEqual([expect.stringMatching(/^TX is drawn with wires on PCB1\/SCH1, but they would touch pin U5\.LA in KiCad/)]);
    // On a page of its own U5 is nothing to TX.
    const apart = pageWires(t.project, lookup, (part) => part.schematic!, (id) => (id === 'U5' ? 'devices' : ''));
    expect([...apart.nets.keys()]).toEqual([netId]);
  });

  it('keeps labels for a net whose wires were drawn onto another net\'s wire', () => {
    const t = sheet();
    const { netId: rx } = t.run({ type: 'net.connect', name: 'RX', pins: [pin('U1.RB'), pin('U2.LB')] }) as { netId: string };
    t.run({ type: 'net.connect', name: 'TX', pins: [pin('U1.RA'), pin('U2.LA')] });
    // RX runs straight along y = 160; TX is drawn down onto it and back.
    t.run({ type: 'schematic.wires.set', net: 'TX', wires: [{ from: pin('U1.RA'), to: pin('U2.LA'), via: [[400, 140], [400, 160], [450, 160], [450, 140]] }] });
    const { nets, warnings } = wires(t.project);
    expect([...nets.keys()]).toEqual([rx]);
    expect(warnings).toEqual([expect.stringMatching(/^TX .* would touch another net's wire/)]);
  });
});
