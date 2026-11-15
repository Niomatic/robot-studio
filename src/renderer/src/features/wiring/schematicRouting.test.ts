import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PASSIVES } from '@core/catalog/passives';
import { createProject } from '@core/project';
import type { ModuleDef, Project } from '@core/types';
import { NetLines } from './NetLines';
import { routeConnections, wireGeometry, type WireBox, type WireEnd, type WirePoint, type WireSegment } from '@core/schematicRouting';
import { netViews, sheetExtent, sheetSymbols } from './wiringModel';

const onSegment = ([a, b]: WireSegment, p: WirePoint) => p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
const crosses = ([a, b]: WireSegment, box: WireBox) => a.x === b.x
  ? a.x > box.x0 && a.x < box.x1 && Math.min(Math.max(a.y, b.y), box.y1) > Math.max(Math.min(a.y, b.y), box.y0)
  : a.y > box.y0 && a.y < box.y1 && Math.min(Math.max(a.x, b.x), box.x1) > Math.max(Math.min(a.x, b.x), box.x0);

describe('orthogonal schematic wiring', () => {
  it('routes around an intervening component instead of replacing a short connection with flags', () => {
    const ends: WireEnd[] = [{ x: 0, y: 0, side: 'right' }, { x: 100, y: 0, side: 'left' }];
    const body = { x0: 40, y0: -10, x1: 60, y1: 10 };
    const result = routeConnections(ends, [body], [], [])!;
    expect(result).not.toBeNull();
    expect(result.segments.some((segment) => crosses(segment, body))).toBe(false);
    for (const end of ends) expect(result.segments.some((segment) => onSegment(segment, end))).toBe(true);
    expect(result.junctions).toEqual([]);
  });

  it('connects four terminals and marks real shared branches', () => {
    const ends: WireEnd[] = [{ x: 0, y: 0, side: 'right' }, { x: 100, y: 0, side: 'left' }, { x: 50, y: 80, side: 'top' }, { x: 150, y: 80, side: 'left' }];
    const result = routeConnections(ends, [], [], [])!;
    expect(result.junctions.length).toBeGreaterThan(0);
    for (const end of ends) expect(result.segments.some((segment) => onSegment(segment, end))).toBe(true);
    for (const point of result.junctions) expect(result.segments.filter((segment) => onSegment(segment, point)).length).toBeGreaterThanOrEqual(2);
  });

  it('does not turn duplicate collinear strokes or another net crossing into junctions', () => {
    expect(wireGeometry([[{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 20, y: 0 }, { x: 80, y: 0 }]], [{ x: 0, y: 0, side: 'right' }, { x: 100, y: 0, side: 'left' }])).toEqual({ segments: [[{ x: 0, y: 0 }, { x: 100, y: 0 }]], junctions: [] });
    const crossing = routeConnections([{ x: 50, y: 0, side: 'bottom' }, { x: 50, y: 100, side: 'top' }], [], [], [[{ x: 0, y: 50 }, { x: 100, y: 50 }]])!;
    expect(crossing.junctions).toEqual([]);
  });

  it('avoids an unrelated terminal and falls back when an escape is blocked', () => {
    const ends: WireEnd[] = [{ x: 0, y: 0, side: 'right' }, { x: 100, y: 0, side: 'left' }];
    const pin = { x: 50, y: 0 };
    const route = routeConnections(ends, [], [pin], [])!;
    expect(route.segments.some((segment) => onSegment(segment, pin))).toBe(false);
    expect(routeConnections(ends, [{ x0: 4, y0: -100, x1: 20, y1: 100 }], [], [])).toBeNull();
  });

  it('routes successive module pins across earlier trunks without sharing them or inventing junctions', () => {
    const pairs: WireEnd[][] = [0, 20, 40].map((y, i) => [{ x: 0, y, side: 'right' }, { x: 100, y: 40 + i * 60, side: 'left' }]);
    const foreign: WireSegment[] = [];
    for (const ends of pairs) {
      const otherPins = pairs.flat().filter((point) => !ends.includes(point));
      const geometry = routeConnections(ends, [], otherPins, foreign);
      expect(geometry).not.toBeNull();
      expect(geometry!.junctions).toEqual([]);
      foreign.push(...geometry!.segments);
    }
  });

  it('starts and ends on the true top/bottom terminals of a vertical component', () => {
    const ends: WireEnd[] = [{ x: 40, y: 0, side: 'top' }, { x: 140, y: -120, side: 'bottom' }];
    const result = routeConnections(ends, [{ x0: 32, y0: 10, x1: 48, y1: 50 }], [], [])!;
    expect(result.segments.some((segment) => onSegment(segment, ends[0]))).toBe(true);
    expect(result.segments.some((segment) => onSegment(segment, ends[1]))).toBe(true);
    expect(result.segments.some(([a, b]) => a.x === 40 && b.x === 40 && Math.min(a.y, b.y) < 0)).toBe(true);
  });
});

function electricalView(kind: 'ground' | 'power_out' | 'passive', name: string, dense = false) {
  const module: ModuleDef = { ...PASSIVES[0], id: 'test.semantic', pins: PASSIVES[0].pins!.map((pin) => ({ ...pin, kind: pin.id === '1' ? kind : 'passive' })) };
  const project: Project = { ...createProject('Semantics'), parts: [100, dense ? 110 : 400].map((x, i) => ({ id: `R${i + 1}`, moduleId: module.id, name: 'Resistor', position: [0, 0, 0], rotation: [0, 0, 0], schematic: { x, y: 200 } })), nets: [{ id: 'N1', name, nodes: [{ partId: 'R1', pinId: '1' }, { partId: 'R2', pinId: '1' }] }] };
  const lookup = (id: string) => id === module.id ? module : undefined;
  const symbols = sheetSymbols(project, lookup, false, null);
  return { project, lookup, symbols, view: netViews(project, lookup, symbols)[0] };
}

describe('schematic net annotation semantics', () => {
  it('derives power/ground from actual pins and keeps exact names, without guessing from a net label', () => {
    expect(electricalView('passive', 'GND').view).toMatchObject({ powerKind: null, color: 'var(--sch-wire)' });
    const ground = electricalView('ground', 'RETURN_0V').view;
    expect(ground).toMatchObject({ powerKind: 'ground', color: 'var(--sch-power)', labelled: true });
    expect(ground.label(ground.ends[0])).toBe('RETURN_0V');
    expect(electricalView('power_out', 'AUX').view.powerKind).toBe('rail');
  });

  it('uses a remote ground pin to classify the visible passive endpoint without changing the global net', () => {
    const t = electricalView('ground', 'RETURN_0V');
    const local = PASSIVES[0];
    t.project.parts[0].moduleId = local.id;
    const lookup = (id: string) => id === local.id ? local : t.lookup(id);
    const symbols = sheetSymbols({ ...t.project, parts: t.project.parts.slice(0, 1) }, lookup, false, null);
    const view = netViews(t.project, lookup, symbols)[0];
    expect(view.net).toBe(t.project.nets[0]);
    expect(view.powerKind).toBe('ground');
    expect(view.offSheet).toEqual([{ partId: 'R2', pinId: '1' }]);
    expect(view.label(view.ends[0])).toBe('RETURN_0V ↗');
  });

  it('prints a named local signal above its wire without a flag box', () => {
    const { view } = electricalView('passive', 'SERIAL_TX');
    expect(view.labelled).toBe(false);
    expect(view.nameAt).toBeDefined();
    const svg = renderToStaticMarkup(createElement(NetLines, { view, strong: false, faded: false, onPick() {}, onHover() {} }));
    expect(svg).toContain('class="net-name"');
    expect(svg).toContain('SERIAL_TX');
    expect(svg).not.toContain('<rect');
  });

  it('uses compact triangle signal-ground glyphs and plain text instead of pills or protective-earth bars', () => {
    const { view } = electricalView('ground', 'RETURN_0V');
    const svg = renderToStaticMarkup(createElement(NetLines, { view, strong: false, faded: false, onPick() {}, onHover() {} }));
    expect(svg).toContain('Signal ground');
    expect(svg).toContain('M-7,0H7L0,9Z');
    expect(svg).toContain('RETURN_0V');
    // Plain labels retain an invisible click target, never a visible flag/pill.
    const targets = svg.match(/<rect\b[^>]*>/g) ?? [];
    expect(targets).toHaveLength(view.ends.length);
    for (const target of targets) {
      expect(target).toContain('fill="transparent"');
      expect(target).toContain('stroke="none"');
    }
    expect(svg).toContain('aria-label="Select net RETURN_0V at R1.1"');
    expect(svg).not.toContain('net-flag');
    expect(svg).not.toContain('M0,0V-8M-6,-8H6');
  });

  it('falls back to plain power names where saved terminals are too tightly clustered', () => {
    const { view } = electricalView('ground', 'RETURN_0V', true);
    expect(view.powerGlyphs).toEqual([]);
    const svg = renderToStaticMarkup(createElement(NetLines, { view, strong: false, faded: false, onPick() {}, onHover() {} }));
    expect(svg).not.toContain('Signal ground');
    expect(svg).toContain('RETURN_0V');
  });

  it('includes reserved module annotation bounds when framing a sheet', () => {
    const { symbols } = electricalView('passive', 'SIGNAL');
    const extent = sheetExtent(symbols)!;
    for (const symbol of symbols) {
      expect(extent.x1).toBeGreaterThanOrEqual(symbol.x + symbol.layout.bounds.x1);
      expect(extent.y1).toBeGreaterThanOrEqual(symbol.y + symbol.layout.bounds.y1);
    }
  });

  it('keeps signal wires out of the reference and multiline module captions', () => {
    const t = electricalView('passive', 'SERIAL_TX');
    const module = { ...PASSIVES[0], schematicSymbol: undefined };
    const lookup = () => module;
    const symbols = sheetSymbols(t.project, lookup, true, null);
    const view = netViews(t.project, lookup, symbols)[0];
    expect(view.labelled).toBe(false);
    const segments = view.paths.map((path): WireSegment => {
      const values = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      return [{ x: values[0], y: values[1] }, { x: values[2], y: values[3] }];
    });
    for (const symbol of symbols) {
      const caption = { x0: symbol.x, y0: symbol.y + symbol.layout.height + 5, x1: symbol.x + symbol.layout.bounds.x1, y1: symbol.y + symbol.layout.bounds.y1 };
      expect(segments.some((segment) => crosses(segment, caption))).toBe(false);
    }
  });

  it('separates nearby routed net names instead of stacking text on adjacent trunks', () => {
    const t = electricalView('passive', 'UART_TX');
    const base = PASSIVES[0].pins!;
    const module: ModuleDef = { ...PASSIVES[0], schematicSymbol: undefined, pins: [base[0], base[1], { ...base[0], id: '3' }, { ...base[1], id: '4' }] };
    t.project.nets = [
      { id: 'N1', name: 'UART_TX', nodes: [{ partId: 'R1', pinId: '2' }, { partId: 'R2', pinId: '1' }] },
      { id: 'N2', name: 'UART_RX', nodes: [{ partId: 'R1', pinId: '4' }, { partId: 'R2', pinId: '3' }] },
    ];
    const lookup = () => module;
    const views = netViews(t.project, lookup, sheetSymbols(t.project, lookup, true, null));
    expect(views.every((view) => !view.labelled)).toBe(true);
    const boxes = views.filter((view) => view.nameAt).map((view) => {
      const at = view.nameAt!;
      const width = view.net.name.length * 8;
      const x = at.anchor === 'middle' ? at.x - width / 2 : at.anchor === 'end' ? at.x - width : at.x;
      return { x0: x - 3, y0: at.y - 12, x1: x + width + 3, y1: at.y + 3 };
    });
    expect(boxes).toHaveLength(2);
    expect(boxes[0].x1 <= boxes[1].x0 || boxes[1].x1 <= boxes[0].x0 || boxes[0].y1 <= boxes[1].y0 || boxes[1].y1 <= boxes[0].y0).toBe(true);
  });

  it('removes an earlier wire name when a later fallback/power label needs that text area', () => {
    const t = electricalView('passive', 'I2C_SCL');
    expect(t.view.nameAt).toBeDefined();
    const ground: ModuleDef = { ...PASSIVES[0], id: 'test.ground', pins: PASSIVES[0].pins!.map((pin) => ({ ...pin, kind: pin.id === '1' ? 'ground' : 'passive' })) };
    t.project.parts.push({ ...t.project.parts[0], id: 'G1', moduleId: ground.id, schematic: { x: 80, y: 184 } });
    t.project.nets.push({ id: 'N2', name: 'LONG_RETURN_GROUND_REFERENCE', nodes: [{ partId: 'G1', pinId: '1' }, { partId: 'G1', pinId: '2' }] });
    const lookup = (id: string) => id === ground.id ? ground : t.lookup(id);
    const views = netViews(t.project, lookup, sheetSymbols(t.project, lookup, false, null));
    expect(views[0].labelled).toBe(false);
    expect(views[1].labelled).toBe(true);
    expect(views[0].nameAt).toBeUndefined();
  });
});
