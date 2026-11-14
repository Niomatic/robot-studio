import { describe, expect, it } from 'vitest';
import { overviewGeometry, overviewLayout, overviewRoutes, overviewBoxesOverlap, overviewBounds, OVERVIEW_ZONE_BOUNDS, type OverviewNode, type OverviewPoint } from './overviewLayout';
import type { SystemBundle } from './schematicBundles';

const source = ['board', 'batteries', 'actuators', 'modules'].map((kind) => ({ id: kind, kind: kind as OverviewNode['kind'], name: kind, parts: [], external: 0 }));
const bundle = (kind: SystemBundle['kind'], nodeIds = source.map((node) => node.id)): SystemBundle => ({ id: kind, kind, nodeIds, links: [] });

function sample(path: string): OverviewPoint[] {
  let current = { x: 0, y: 0 }; const points: OverviewPoint[] = [];
  for (const command of path.match(/[MLQ][^MLQ]*/g) ?? []) {
    const values = command.slice(1).trim().split(/[ ,]+/).map(Number);
    if (command[0] === 'M') { current = { x: values[0], y: values[1] }; points.push(current); continue; }
    const from = current;
    for (let i = 1; i <= 40; i++) {
      const t = i / 40, u = 1 - t;
      current = command[0] === 'Q' ? { x: u * u * from.x + 2 * u * t * values[0] + t * t * values[2], y: u * u * from.y + 2 * u * t * values[1] + t * t * values[3] } : { x: from.x + (values[0] - from.x) * t, y: from.y + (values[1] - from.y) * t };
      points.push(current);
    }
  }
  return points;
}

describe('overview obstacle routing', () => {
  it('routes every default group without passing through full images or captions', () => {
    const { nodes } = overviewLayout(source);
    for (const kind of ['power', 'signal', 'ground'] as const) {
      const [{ route }] = overviewRoutes([bundle(kind)], nodes);
      expect(route.status, JSON.stringify({ kind, route })).toBe('routed');
      expect(route.ports.map((port) => port.nodeId).sort()).toEqual(source.map((node) => node.id).sort());
      expect(route.paths.some((path) => path.includes('Q'))).toBe(true);
      const boxes = nodes.flatMap((node) => { const g = overviewGeometry(node); return [g.avatar, ...g.captions]; });
      for (const point of route.paths.flatMap(sample)) expect(boxes.some((box) => point.x > box.x0 && point.x < box.x1 && point.y > box.y0 && point.y < box.y1)).toBe(false);
    }
  });

  it('keeps all batch labels clear of each other and every node annotation', () => {
    const { nodes } = overviewLayout(source);
    const routes = overviewRoutes([bundle('power'), bundle('signal'), bundle('ground')], nodes);
    for (const { route } of routes) {
      expect(route.status, JSON.stringify(route)).toBe('routed');
      for (const other of routes) if (other.route !== route) expect(overviewBoxesOverlap(route.labelBox, other.route.labelBox)).toBe(false);
      for (const node of nodes) {
        const geometry = overviewGeometry(node);
        for (const box of [geometry.avatar, ...geometry.captions]) expect(overviewBoxesOverlap(route.labelBox, box)).toBe(false);
      }
      for (const point of route.paths.flatMap(sample)) for (const other of routes) {
        const box = other.route.labelBox;
        expect(point.x > box.x0 && point.x < box.x1 && point.y > box.y0 && point.y < box.y1).toBe(false);
      }
      for (const heading of OVERVIEW_ZONE_BOUNDS) {
        expect(overviewBoxesOverlap(route.labelBox, heading)).toBe(false);
        for (const point of route.paths.flatMap(sample)) expect(point.x > heading.x0 && point.x < heading.x1 && point.y > heading.y0 && point.y < heading.y1).toBe(false);
      }
    }
  });

  it('places every dock outside its complete square image and joins every label leader to the actual route graph', () => {
    const { nodes } = overviewLayout(source);
    const [{ route }] = overviewRoutes([bundle('power')], nodes);
    expect(route.status).toBe('routed');
    const ends = route.paths.map((path) => { const points = sample(path); return [points[0], points[points.length - 1]]; });
    const leader = sample(route.leaders[route.leaders.length - 1]);
    const labelHub = leader[leader.length - 1];
    const reached = new Set([`${labelHub.x}:${labelHub.y}`]);
    for (let round = 0; round < ends.length + 1; round++) for (const [a, b] of ends) {
      if (reached.has(`${a.x}:${a.y}`)) reached.add(`${b.x}:${b.y}`);
      if (reached.has(`${b.x}:${b.y}`)) reached.add(`${a.x}:${a.y}`);
    }
    for (const port of route.ports) {
      const g = overviewGeometry(nodes.find((node) => node.id === port.nodeId)!);
      expect(port.x < g.avatar.x0 || port.x > g.avatar.x1 || port.y < g.avatar.y0 || port.y > g.avatar.y1).toBe(true);
      expect(Math.hypot(port.x - port.anchor.x, port.y - port.anchor.y)).toBe(26);
      expect(reached.has(`${port.x}:${port.y}`), `${port.nodeId} connects through the label hub`).toBe(true);
    }
    for (const leader of route.leaders) {
      const points = sample(leader), end = points[points.length - 1];
      expect(reached.has(`${end.x}:${end.y}`)).toBe(true);
    }
  });

  it('recomputes from arbitrary drag preview positions and keeps intervening unrelated hardware clear', () => {
    const a: OverviewNode = { ...source[0], x: -400, y: -100, detail: '2 sheets · 5 components' };
    const b: OverviewNode = { ...source[2], x: 400, y: -100 };
    const obstacle: OverviewNode = { ...source[3], x: 0, y: -100, detail: '4 external · 2 mounted on boards' };
    const actual = bundle('signal', [a.id, b.id]);
    const before = JSON.stringify([actual, a, b, obstacle]);
    const first = overviewRoutes([actual], [a, b, obstacle])[0].route;
    const moved = overviewRoutes([actual], [a, { ...b, x: 300, y: 300 }, obstacle])[0].route;
    for (const [route, layout] of [[first, [a, b, obstacle]], [moved, [a, { ...b, x: 300, y: 300 }, obstacle]]] as const) {
      expect(route.status, JSON.stringify(route)).toBe('routed');
      for (const point of route.paths.flatMap(sample)) for (const node of layout) {
        const g = overviewGeometry(node);
        for (const box of [g.avatar, ...g.captions]) expect(point.x > box.x0 && point.x < box.x1 && point.y > box.y0 && point.y < box.y1).toBe(false);
      }
    }
    expect(first.paths).not.toEqual(moved.paths);
    const extent = overviewBounds([a, { ...b, x: 300, y: 300 }, obstacle], [moved]);
    for (const point of [...moved.paths, ...moved.leaders].flatMap(sample)) {
      expect(point.x).toBeGreaterThanOrEqual(extent.x0); expect(point.x).toBeLessThanOrEqual(extent.x1);
      expect(point.y).toBeGreaterThanOrEqual(extent.y0); expect(point.y).toBeLessThanOrEqual(extent.y1);
    }
    expect(JSON.stringify([actual, a, b, obstacle])).toBe(before);
    expect(overviewRoutes([actual], [a, b, obstacle])[0].bundle).toBe(actual);
  });

  it('returns an honest fallback for overlapping hardware or a concurrently removed endpoint', () => {
    const [a, b] = overviewLayout(source).nodes;
    const actual = bundle('signal', [a.id, b.id]);
    const blocked = overviewRoutes([actual], [a, { ...b, x: a.x, y: a.y }])[0];
    expect(blocked.bundle).toBe(actual);
    expect(blocked.route).toMatchObject({ status: 'blocked', paths: [], leaders: [], ports: [] });
    expect(blocked.route.reason).toMatch(/space/);
    expect(overviewRoutes([actual], [a])[0].route).toMatchObject({ status: 'incomplete', paths: [] });
  });

  it('keeps full-square photos, long caption lines and lower rows separate in the default two-board view', () => {
    const { nodes } = overviewLayout([{ ...source[0], name: 'X'.repeat(120) }, ...source.slice(1), { ...source[0], id: 'second-board', name: 'Y'.repeat(120) }]);
    for (const node of nodes) {
      const g = overviewGeometry(node);
      expect(g.avatar.y1 - g.avatar.y0).toBeGreaterThanOrEqual(g.size);
      expect(g.nameY - 19).toBeGreaterThan(g.size / 2);
      expect(g.nameLines.every((line) => line.length <= (node.compact ? 24 : 30))).toBe(true);
      for (const caption of g.captions) expect(overviewBoxesOverlap(g.avatar, caption)).toBe(false);
    }
    const primary = overviewGeometry(nodes.find((node) => node.id === 'board')!);
    const modules = overviewGeometry(nodes.find((node) => node.id === 'modules')!);
    for (const caption of primary.captions) expect(overviewBoxesOverlap(caption, modules.avatar)).toBe(false);
    for (const node of nodes) for (const other of nodes) if (node !== other) {
      const avatar = overviewGeometry(other).avatar;
      for (const caption of overviewGeometry(node).captions) expect(overviewBoxesOverlap(caption, avatar), `${node.id} caption vs ${other.id} photo`).toBe(false);
    }
  });
});
