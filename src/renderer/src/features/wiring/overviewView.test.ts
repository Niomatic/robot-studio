import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { overviewViewNodes, frameOverview } from './overviewView';
import { electricalSystem } from './schematicSystem';
import { overviewBoxesOverlap, overviewGeometry } from './overviewLayout';
import type { ModuleDef } from '@core/types';

describe('overview shared positions and camera', () => {
  it('applies a preview to only its target and leaves saved data, default peers and source nets intact', () => {
    const project = createProject('Arrange');
    project.schematicOverview = { positions: { actuators: { x: -500, y: 600 }, modules: { x: 700, y: 300 } } };
    const system = electricalSystem(project, () => undefined), before = JSON.stringify(project);
    const nodes = overviewViewNodes(project, system, { key: 'actuators', point: { x: -420, y: 640 } });
    expect(nodes.find((node) => node.id === 'actuators')).toMatchObject({ x: -420, y: 640 });
    expect(nodes.find((node) => node.id === 'modules')).toMatchObject({ x: 700, y: 300 });
    expect(nodes.find((node) => node.kind === 'board')?.detail).toContain('1 sheet');
    expect(JSON.stringify(project)).toBe(before);
  });
  it('lays out defaults using the actual detail captions before placing lower hardware', () => {
    const project = createProject('Detailed default layout');
    project.boards = [{ id: 'PCB1', name: 'Control and machine vision carrier for the complete robot' }, { id: 'PCB2', name: 'Sensor interface' }];
    const controller: ModuleDef = { id: 'controller', name: 'Controller', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] }, pins: [{ id: 'VCC', name: 'VCC', kind: 'power_in' }] };
    project.parts = [{ id: 'U1', moduleId: controller.id, name: 'Controller', boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }];
    const system = electricalSystem(project, () => controller);
    const before = JSON.stringify(project);
    const nodes = overviewViewNodes(project, system, null);
    const upper = nodes.filter((node) => node.kind !== 'modules' && !node.compact);
    const lower = nodes.filter((node) => node.kind === 'modules' || node.compact);
    for (const top of upper) for (const bottom of lower) {
      expect(overviewBoxesOverlap(overviewGeometry(top).bounds, overviewGeometry(bottom).bounds), `${top.id} overlaps ${bottom.id}`).toBe(false);
    }
    const carrier = nodes.find((node) => node.id === 'board:PCB1')!, modules = nodes.find((node) => node.kind === 'modules')!;
    // Actual captions must retain the routing corridor used to place the lower row.
    expect(overviewGeometry(modules).bounds.y0 - overviewGeometry(carrier).bounds.y1).toBeGreaterThanOrEqual(48);
    expect(nodes.every((node) => !!node.detail)).toBe(true);
    expect(JSON.stringify(project)).toBe(before);
  });
  it('frames negative and far-away saved positions from real extents instead of a fixed canvas', () => {
    const box = { x0: -12000, y0: -8000, x1: -10000, y1: -7000 }, viewport = { width: 1280, height: 578 };
    const fit = frameOverview(box, viewport);
    expect(box.x0 * fit.k + fit.x).toBeGreaterThanOrEqual(259);
    expect(box.x1 * fit.k + fit.x).toBeLessThanOrEqual(1256);
    expect(box.y0 * fit.k + fit.y).toBeGreaterThanOrEqual(103);
    expect(box.y1 * fit.k + fit.y).toBeLessThanOrEqual(viewport.height - 77);
    expect(fit.k).toBeLessThan(0.85);
    const tall = { x0: -200, y0: -100, x1: 1000, y1: 1400 }, framed = frameOverview(tall, viewport);
    expect(tall.y0 * framed.k + framed.y).toBeGreaterThanOrEqual(103);
    expect(tall.y1 * framed.k + framed.y).toBeLessThanOrEqual(viewport.height - 77);
  });
});
