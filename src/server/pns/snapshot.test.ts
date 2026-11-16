import { describe, expect, it } from 'vitest';
import { emptyBoardLayout } from '@core/boards';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { pnsSnapshot } from './snapshot';
import { toNm } from './contract';

describe('the canonical board snapshot for native PNS', () => {
  it('keeps exact physical aliases, rotated bottom pads, module holes, net rules and segment lineage', () => {
    const project = electricalFixture(), def = project.customModules[0], [first, second] = project.parts;
    project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
    def.pins![0].kind = 'power_in';
    def.footprint = { width: 14, height: 12, pads: [
      { number: '1', pinId: 'SIG', at: [-3, 2], size: [2.4, 1.8], drill: 1, shape: 'rect' },
      { number: '2', pinId: 'SIG', at: [3, 2], size: [2.4, 1.8], drill: 1, shape: 'oval' },
      { number: '3', pinId: 'NC', at: [0, -2], size: [1.8, 1.8], drill: 1, shape: 'circle' },
    ], holes: [{ id: 'M1', at: [-4, -3], diameter: 2 }] };
    project.pcb.placements[first.id] = { x: 20, y: 20, side: 'bottom', rotation: 90 };
    project.nets.push({ id: 'SINGLE', name: 'SINGLE_PAD', nodes: [{ partId: first.id, pinId: 'NC' }] });
    project.pcb.holes = [{ id: 'H1', at: [60, 30], diameter: 2.2 }];
    project.pcb.traces[0].points = [[20, 20], [30, 20], [30, 20], [40, 20]];
    project.pcb.vias = [{ id: 'VI1', netId: project.nets[0].id, at: [30, 20], drill: .4, diameter: .8 }];
    const before = structuredClone(project), snapshot = pnsSnapshot(project, fixtureLookup(project));
    expect(snapshot.layers).toEqual(['top', 'inner1', 'inner2', 'bottom']);
    expect(snapshot.layerZNm).toEqual([0, 539167, 1060834, 1600001]);
    expect(snapshot.sizeNm).toEqual([100_000_000, 80_000_000]);
    expect(snapshot.nets).toEqual([{ id: project.nets[0].id, name: 'SIGNAL', minWidthNm: 600_000 }, { id: 'SINGLE', name: 'SINGLE_PAD', minWidthNm: 250_000 }]);
    expect(snapshot.pads.find((pad) => pad.key === `${first.id}.1`)).toEqual({ id: `pad:${first.id}.1`, key: `${first.id}.1`, netId: project.nets[0].id, atNm: [18_000_000, 17_000_000], sizeNm: [2_400_000, 1_800_000], drillNm: 1_000_000, shape: 'rect', rotation: 90 });
    expect(snapshot.pads.find((pad) => pad.key === `${first.id}.2`)).toMatchObject({ atNm: [18_000_000, 23_000_000], shape: 'oval', netId: project.nets[0].id });
    expect(snapshot.pads.find((pad) => pad.key === `${second.id}.3`)!.netId).toBeNull();
    expect(snapshot.holes).toContainEqual({ id: `part:${first.id}:M1`, atNm: [23_000_000, 16_000_000], diameterNm: 2_000_000 });
    expect(snapshot.holes).toContainEqual({ id: 'board:H1', atNm: [60_000_000, 30_000_000], diameterNm: 2_200_000 });
    expect(snapshot.traces.map((trace) => [trace.id, trace.sourceId, trace.widthNm])).toEqual([['TR1:0', 'TR1:0', 250_000], ['TR1:2', 'TR1:2', 250_000]]);
    expect(snapshot.vias).toEqual([{ id: 'VI1', sourceId: 'VI1', netId: project.nets[0].id, atNm: [30_000_000, 20_000_000], drillNm: 400_000, diameterNm: 800_000 }]);
    expect(snapshot.rules).toEqual({ clearanceNm: 200_000, edgeClearanceNm: 500_000, viaDrillNm: 400_000, viaDiameterNm: 800_000 });
    snapshot.traces[0].pointsNm[0][0]++;
    expect(project).toEqual(before);
  });

  it('scopes independent boards without discarding a net with only one placed member', () => {
    const project = electricalFixture();
    const secondary = emptyBoardLayout(70, 40);
    project.boards = [{ id: 'PCB1', name: 'Primary' }, { id: 'PCB2', name: 'Secondary', pcb: secondary }];
    project.parts.push({ id: 'Jsecondary', moduleId: project.customModules[0].id, name: 'Secondary header', boardId: 'PCB2', position: [0, 0, 0], rotation: [0, 0, 0] });
    secondary.placements.Jsecondary = { x: 20, y: 20, rotation: 0, side: 'top' };
    project.nets.push({ id: 'LOCAL', name: 'LOCAL_SINGLE_PAD', nodes: [{ partId: 'Jsecondary', pinId: 'SIG' }] });
    secondary.traces = [{ id: 'TR1', netId: 'LOCAL', layer: 'bottom', width: .25, points: [[20, 20], [30, 20]] }];
    const snapshot = pnsSnapshot(project, fixtureLookup(project), 'PCB2');
    expect(snapshot.sizeNm).toEqual([70_000_000, 40_000_000]);
    expect(snapshot.nets).toEqual([{ id: 'LOCAL', name: 'LOCAL_SINGLE_PAD', minWidthNm: 250_000 }]);
    expect(snapshot.pads.every((pad) => pad.key.startsWith('Jsecondary.'))).toBe(true);
    expect(snapshot.traces).toContainEqual(expect.objectContaining({ id: 'TR1:0', netId: 'LOCAL', layer: 'bottom' }));
    expect(snapshot.vias).toEqual([]);
  });

  it('rejects unknown copper nets and values that cannot be represented in integer nanometres', () => {
    const project = electricalFixture(); project.pcb.traces[0].netId = 'missing';
    expect(() => pnsSnapshot(project, fixtureLookup(project))).toThrow(/no net/);
    for (const value of [NaN, Infinity, Number.MAX_SAFE_INTEGER]) expect(() => toNm(value)).toThrow(/safe integer/);
    expect(toNm(.000001)).toBe(1);
  });

  it('rejects coordinates and pad sizes that overflow the native signed 32-bit geometry', () => {
    const project = electricalFixture(), lookup = fixtureLookup(project), first = project.parts[0].id;
    project.pcb.placements[first].x = 10_000;
    expect(() => pnsSnapshot(project, lookup)).toThrow(/signed 32-bit/);
    expect(() => toNm(3000)).toThrow(/signed 32-bit/);
    project.pcb.placements[first].x = -100;
    expect(pnsSnapshot(project, lookup).pads[0].atNm[0]).toBe(-100_000_000);
    project.customModules[0].footprint = { width: 3000, height: 2, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [3000, 1.2], drill: .6, shape: 'oval' }], offboardPins: ['NC'] };
    expect(() => pnsSnapshot(project, lookup)).toThrow(/pad width|signed 32-bit/);
    expect(toNm(-2147.483648)).toBe(-2_147_483_648);
    expect(toNm(2147.483647)).toBe(2_147_483_647);
    expect(() => toNm(2147.483648)).toThrow(/signed 32-bit/);
  });
});
