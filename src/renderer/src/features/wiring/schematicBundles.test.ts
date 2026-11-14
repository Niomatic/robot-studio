import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef, ModuleLookup, Net, PartInstance, PinRef } from '@core/types';
import { buildSystemBundles } from './schematicBundles';
import type { ElectricalSystemLink } from './schematicSystem';

const def = (id: string, kinds: NonNullable<ModuleDef['pins']>[number]['kind'][]): ModuleDef => ({ id, name: id, domain: 'electronic', category: 'controller', geometry: { primitives: [] }, specs: {}, pins: kinds.map((kind, i) => ({ id: String(i), name: String(i), kind })) });
const definitions = [def('control', ['io', 'power_out', 'ground']), def('device', ['input', 'power_in', 'ground'])];
const lookup: ModuleLookup = (id) => definitions.find((def) => def.id === id);
const part = (id: string, moduleId: string): PartInstance => ({ id, moduleId, name: id, position: [0, 0, 0], rotation: [0, 0, 0] });
const project = { ...createProject('System bundles'), parts: [part('U1', 'control'), part('M1', 'device'), part('M2', 'device')] };
const ref = (partId: string, pinId = '0'): PinRef => ({ partId, pinId });
const link = (id: string, endpoints: { nodeId: string; pins: PinRef[] }[], name = id): ElectricalSystemLink => ({ net: { id, name, nodes: endpoints.flatMap((endpoint) => endpoint.pins) }, endpoints });
const pair = (id: string, pin = '0', name?: string) => link(id, [{ nodeId: 'board:PCB1', pins: [ref('U1', pin)] }, { nodeId: 'actuators', pins: [ref('M1', pin)] }], name);

describe('system overview visual bundles', () => {
  it('groups identical complete endpoint sets independently of endpoint order, retaining every original net and pin', () => {
    const first = pair('PWM_1'), second = pair('PWM_2');
    second.endpoints.reverse();
    const before = JSON.stringify([project, first, second]);
    const bundles = buildSystemBundles(project, lookup, [first, second]);
    expect(bundles).toHaveLength(1);
    expect(bundles[0]).toMatchObject({ kind: 'signal', nodeIds: ['actuators', 'board:PCB1'], links: [first, second] });
    expect(bundles[0].links[0]).toBe(first);
    expect(bundles[0].links[1].net).toBe(second.net);
    expect(bundles[0].links[1].endpoints).toBe(second.endpoints);
    expect(JSON.stringify([project, first, second])).toBe(before);
  });

  it('keeps multi-node nets separate from a pair even when they share the same first two endpoints', () => {
    const two = pair('TWO'), three = link('THREE', [...two.endpoints, { nodeId: 'modules', pins: [ref('M2')] }]);
    const bundles = buildSystemBundles(project, lookup, [two, three]);
    expect(bundles).toHaveLength(2);
    expect(bundles.map((bundle) => bundle.nodeIds.length).sort()).toEqual([2, 3]);
    expect(bundles.flatMap((bundle) => bundle.links)).toEqual(expect.arrayContaining([two, three]));
  });

  it('uses actual pin kinds with ground taking priority, without merging distinct rail identities or inferring from names', () => {
    const ground = pair('N1', '2', 'DATA'), left = pair('N2', '1', '+6V_LEFT'), right = pair('N3', '1', '+6V_RIGHT'), signal = pair('N4', '0', 'GND');
    const mixed = link('N5', [{ nodeId: 'board:PCB1', pins: [ref('U1', '1')] }, { nodeId: 'actuators', pins: [ref('M1', '2')] }]);
    const bundles = buildSystemBundles(project, lookup, [signal, right, mixed, left, ground]);
    expect(bundles.map((bundle) => bundle.kind)).toEqual(['ground', 'power', 'signal']);
    expect(bundles.find((bundle) => bundle.kind === 'power')!.links.map((link) => link.net.name)).toEqual(['+6V_RIGHT', '+6V_LEFT']);
    expect(bundles.find((bundle) => bundle.kind === 'ground')!.links).toEqual([mixed, ground]);
    expect(bundles.find((bundle) => bundle.kind === 'signal')!.links[0].net).toBe(signal.net);
  });

  it('uses the whole global net for semantic type, preserves unknown endpoints and has collision-safe stable bundle IDs', () => {
    const normal = pair('N1');
    normal.net.nodes.push(ref('U1', '2'));
    expect(buildSystemBundles(project, lookup, [normal])[0].kind).toBe('ground');
    const make = (ids: string[]) => link('UNKNOWN', ids.map((nodeId) => ({ nodeId, pins: [ref('missing', 'GND')] })));
    const ambiguous = [make(['a|b', 'c']), make(['a', 'b|c'])];
    const bundles = buildSystemBundles(project, lookup, ambiguous);
    expect(new Set(bundles.map((bundle) => bundle.id)).size).toBe(2);
    expect(bundles.every((bundle) => bundle.kind === 'signal')).toBe(true);
    expect(buildSystemBundles(project, lookup, [...ambiguous].reverse()).map((bundle) => bundle.id)).toEqual(bundles.map((bundle) => bundle.id));
    expect(buildSystemBundles(project, lookup, [])).toEqual([]);
  });
});
