import { describe, expect, it } from 'vitest';
import { drcGroups, drcItemKind, drcItemLayer, drcMeasure, drcRule, drcSourceKey, type PcbDrcViolation } from './pcbDrc';
import { createProject, makeLookup } from './project';
import type { ModuleDef } from './types';

const violation = (id: string, rule: string, severity: PcbDrcViolation['severity']): PcbDrcViolation => ({ id, rule, severity, message: rule, excluded: false, nets: [], parts: [], items: [] });

describe('the rule check as people read it (brief 158)', () => {
  it('names KiCad\'s rules and items in words', () => {
    expect(drcRule('clearance').label).toBe('Clearance');
    expect(drcRule('shorting_items').label).toBe('Short circuit');
    expect(drcRule('some_new_rule').label).toBe('Some new rule');
    expect(drcItemKind('Track [GND] on F.Cu, length 3.2000 mm')).toBe('track');
    expect(drcItemKind('Via [VCC] on F.Cu - B.Cu')).toBe('via');
    expect(drcItemKind('Pad 2 [SDA] of U1 on F.Cu')).toBe('pad');
    expect(drcItemKind('Zone [GND] on B.Cu')).toBe('zone');
    expect(drcItemKind('Footprint U3')).toBe('footprint');
    expect(drcItemLayer('Track [GND] on In3.Cu, length 1 mm')).toBe('inner3');
    expect(drcItemLayer('Track [GND] on B.Cu')).toBe('bottom');
    expect(drcItemLayer('Footprint U3')).toBeUndefined();
    expect(drcMeasure('Clearance violation (netclass \'Default\' clearance 0.2000 mm; actual 0.1500 mm)')).toBe("netclass 'Default' clearance 0.2 mm; actual 0.15 mm");
    expect(drcMeasure('Items shorting two nets')).toBeUndefined();
  });

  it('groups violations by rule, errors first', () => {
    const groups = drcGroups([violation('1', 'silk_overlap', 'warning'), violation('2', 'clearance', 'error'), violation('3', 'clearance', 'error'), violation('4', 'shorting_items', 'error')]);
    expect(groups.map((group) => [group.rule, group.violations.length])).toEqual([['clearance', 2], ['shorting_items', 1], ['silk_overlap', 1]]);
  });

  it('tells a check of an unchanged board from one of a changed board', () => {
    const def: ModuleDef = { id: 'test.pad', name: 'Pad', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] };
    const project = createProject('DRC'), lookup = makeLookup(project, () => def);
    project.parts = [{ id: 'J1', moduleId: def.id, name: 'J1', position: [0, 0, 0], rotation: [0, 0, 0] }];
    project.pcb.placements = { J1: { x: 10, y: 10, rotation: 0, side: 'top' } };
    const key = drcSourceKey(project, lookup);
    expect(drcSourceKey(structuredClone(project), lookup)).toBe(key);
    project.pcb.placements.J1.x = 11;
    expect(drcSourceKey(project, lookup)).not.toBe(key);
    project.pcb.placements.J1.x = 10;
    project.pcb.graphics = [{ id: 'G1', layer: 'top-silk', kind: 'text', text: 'X', at: [5, 5], height: 1, rotation: 0, width: .15 }] as never;
    expect(drcSourceKey(project, lookup)).not.toBe(key);
  });
});
