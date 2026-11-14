import { describe, expect, it } from 'vitest';
import { overviewLayout, overviewRoute, overviewRoutes } from './overviewLayout';
import type { ElectricalSystemNode } from './schematicSystem';
import type { SystemBundle } from './schematicBundles';

const node = (id: string, kind: ElectricalSystemNode['kind']): ElectricalSystemNode => ({ id, kind, name: id, parts: [], external: 0 });
const source = [node('board:one', 'board'), node('actuators', 'actuators'), node('batteries', 'batteries'), node('modules', 'modules')];

describe('system overview layout', () => {
  it('retains independent boards and expands the drawing without mutating source data', () => {
    const nodes = [...source, node('board:two', 'board'), node('board:three', 'board')];
    const before = JSON.stringify(nodes), result = overviewLayout(nodes);
    expect(new Set(result.nodes.filter((node) => node.kind === 'board').map((node) => `${node.x}:${node.y}`)).size).toBe(3);
    expect(result.nodes.every((node) => node.y + 130 < result.height)).toBe(true);
    expect(JSON.stringify(nodes)).toBe(before);
  });
  it('keeps two-board layouts compact without moving the shared device groups down another rail', () => {
    const one = overviewLayout(source), two = overviewLayout([...source, node('board:two', 'board')]);
    expect(two.height).toBeLessThanOrEqual(700);
    expect(two.nodes.find((node) => node.id === 'modules')?.y).toBe(one.nodes.find((node) => node.id === 'modules')?.y);
    expect(two.nodes.find((node) => node.id === 'board:two')).toMatchObject({ compact: true, x: 125 });
    expect(two.nodes.find((node) => node.id === 'board:two')!.y).toBeGreaterThanOrEqual(455);
    const route = overviewRoute({ id: 'real', kind: 'signal', nodeIds: ['board:one', 'actuators'], links: [] }, two.nodes);
    expect(route.ports).toHaveLength(2);
    expect(route.ports.every((port) => port.y < 250)).toBe(true);
  });
  it('routes every member of a shared hyperedge, with ports on the visible figures and finite curves', () => {
    const { nodes } = overviewLayout(source);
    for (const kind of ['ground', 'power', 'signal'] as const) {
      const bundle: SystemBundle = { id: kind, kind, nodeIds: nodes.map((node) => node.id), links: [] };
      const route = overviewRoute(bundle, nodes);
      expect(route.status).toBe('routed');
      expect(route.paths.length).toBeGreaterThan(0);
      expect(route.ports).toHaveLength(4);
      expect(route.junction).toBeDefined();
      expect(route.paths.some((path) => path.includes('Q'))).toBe(true);
      expect(route.paths.every((path) => !/NaN|undefined/.test(path))).toBe(true);
    }
  });
  it('separates parallel signal and power paths and tolerates a concurrently removed endpoint', () => {
    const { nodes } = overviewLayout(source);
    const base = { id: 'pair', nodeIds: ['board:one', 'actuators'], links: [] };
    const parallel = overviewRoutes([{ ...base, id: 'power', kind: 'power' }, { ...base, id: 'signal', kind: 'signal' }], nodes);
    expect(parallel[0].route.paths).not.toEqual(parallel[1].route.paths);
    expect(overviewRoute({ ...base, nodeIds: ['gone', 'actuators'], kind: 'signal' }, nodes).paths).toEqual([]);
  });
});
