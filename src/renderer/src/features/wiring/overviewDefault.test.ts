import { expect, it } from 'vitest';
import { emptyBoardLayout } from '@core/boards';
import { createProject } from '@core/project';
import type { ModuleDef, PartInstance } from '@core/types';
import { buildSystemBundles } from './schematicBundles';
import { overviewBounds, overviewGeometry, overviewRoutes, OVERVIEW_ZONE_BOUNDS } from './overviewLayout';
import { overviewViewNodes } from './overviewView';
import type { ElectricalSystemLink, ElectricalSystemNode } from './schematicSystem';

/** Exact titles, inventory counts and shared-net projection of the approved H1 UI fixture. */
function h1Projection() {
  const project = createProject('Hexapod H1');
  project.boards = [{ id: 'PCB1', name: 'Controller carrier', sheets: ['Control & vision', 'Servo interfaces', 'Power input'].map((name, i) => ({ id: `SCH${i + 1}`, name })) }, { id: 'PCB2', name: 'Sensor interface', sheets: ['Main', 'Sensors'].map((name, i) => ({ id: `SCH${i + 1}`, name })), pcb: emptyBoardLayout() }];
  const inventory = (node: string, count: number): PartInstance[] => Array.from({ length: count }, (_, i) => ({ id: `${node}_${i}`, moduleId: 'layout-fixture', name: node, position: [0, 0, 0], rotation: [0, 0, 0] }));
  const nodes: ElectricalSystemNode[] = [
    { id: 'board:PCB1', boardId: 'PCB1', kind: 'board', name: 'Controller carrier', parts: inventory('control', 6), external: 0 },
    { id: 'board:PCB2', boardId: 'PCB2', kind: 'board', name: 'Sensor interface', parts: inventory('sensor', 1), external: 0 },
    { id: 'actuators', kind: 'actuators', name: 'Actuators', parts: inventory('actuator', 18), external: 18 },
    { id: 'batteries', kind: 'batteries', name: 'Batteries', parts: inventory('battery', 1), external: 1 },
    { id: 'modules', kind: 'modules', name: 'Modules', parts: inventory('module', 8), external: 2 },
  ];
  project.parts = nodes.flatMap((node) => node.parts);
  const links: ElectricalSystemLink[] = [];
  const add = (name: string, pin: string, ids: string[]) => {
    const endpoints = ids.map((nodeId) => ({ nodeId, pins: [{ partId: nodes.find((node) => node.id === nodeId)!.parts[0].id, pinId: pin }] }));
    const net = { id: name, name, nodes: endpoints.flatMap((endpoint) => endpoint.pins) };
    links.push({ net, endpoints }); project.nets.push(net);
  };
  add('GND', 'G', ['actuators', 'batteries', 'board:PCB1', 'modules']);
  add('+6V_LEFT', 'PL', ['actuators', 'board:PCB1', 'modules']); add('+6V_RIGHT', 'PR', ['actuators', 'board:PCB1', 'modules']);
  add('VBAT', 'VBAT', ['batteries', 'board:PCB1', 'modules']);
  for (let i = 0; i < 18; i++) add(`SERVO_${i}`, `S${i}`, ['actuators', 'board:PCB1']);
  const def: ModuleDef = { id: 'layout-fixture', name: 'Layout test terminals', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] }, pins: ['G', 'PL', 'PR', 'VBAT', ...Array.from({ length: 18 }, (_, i) => `S${i}`)].map((id) => ({ id, name: id, kind: id === 'G' ? 'ground' : id.startsWith('S') ? 'io' : 'power_out' })) };
  return { project, system: { nodes, links, loose: [] }, lookup: () => def };
}

it('routes all four actual H1 bundles using the exact UI detail-first helper, without remote header labels', () => {
  const { project, system, lookup } = h1Projection(), before = JSON.stringify(project);
  const nodes = overviewViewNodes(project, system, null), bundles = buildSystemBundles(project, lookup, system.links);
  expect(nodes.find((node) => node.id === 'modules')?.detail).toBe('2 external · 6 mounted on boards');
  expect(nodes.find((node) => node.id === 'board:PCB2')?.detail).toBe('2 sheets · 1 component');
  const routes = overviewRoutes(bundles, nodes);
  expect(routes).toHaveLength(4);
  for (const { bundle, route } of routes) {
    expect(route.status, `${bundle.kind}: ${JSON.stringify(route)}`).toBe('routed');
    expect(route.ports).toHaveLength(bundle.nodeIds.length);
    expect(route.labelBox.y0).toBeGreaterThanOrEqual(80);
    expect(route.labelBox.x0).toBeGreaterThanOrEqual(0);
    expect(route.labelBox.x1).toBeLessThanOrEqual(1000);
    expect(route.labelBox.y1).toBeLessThanOrEqual(650);
  }
  const bounds = overviewBounds(nodes, routes.map(({ route }) => route));
  expect(bounds.y0).toBeGreaterThanOrEqual(0);
  expect(bounds.y1 - bounds.y0).toBeLessThan(650);
  for (const zone of OVERVIEW_ZONE_BOUNDS) { expect(bounds.y0).toBeLessThanOrEqual(zone.y0); expect(bounds.x0).toBeLessThanOrEqual(zone.x0); expect(bounds.x1).toBeGreaterThanOrEqual(zone.x1); }
  for (const node of nodes) for (const other of nodes) if (node !== other) {
    const avatar = overviewGeometry(other).avatar;
    for (const caption of overviewGeometry(node).captions) expect(caption.x0 < avatar.x1 && caption.x1 > avatar.x0 && caption.y0 < avatar.y1 && caption.y1 > avatar.y0).toBe(false);
  }
  expect(JSON.stringify(project)).toBe(before);
});

it('keeps modest, non-overlapping H1 drag previews connected through the exact UI helper', () => {
  const { project, system, lookup } = h1Projection(), nodes = overviewViewNodes(project, system, null), bundles = buildSystemBundles(project, lookup, system.links);
  for (let i = 0; i < 20; i++) {
    const target = nodes[i % nodes.length];
    const preview = overviewViewNodes(project, system, { key: target.id, point: { x: target.x + Math.sin(i / 3) * 30, y: target.y + Math.cos(i / 4) * 20 } });
    for (const node of preview) for (const other of preview) if (node !== other) {
      const avatar = overviewGeometry(other).avatar;
      for (const caption of overviewGeometry(node).captions) expect(caption.x0 < avatar.x1 && caption.x1 > avatar.x0 && caption.y0 < avatar.y1 && caption.y1 > avatar.y0).toBe(false);
    }
    for (const { bundle, route } of overviewRoutes(bundles, preview)) expect(route.status, `preview ${i}, ${target.id}, ${bundle.kind}: ${route.reason}`).toBe('routed');
  }
});
