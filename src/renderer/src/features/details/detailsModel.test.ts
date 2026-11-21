import { describe, expect, it } from 'vitest';
import type { ModuleDef } from '@core/types';
import { groupCounts, massText, netKind, partDesignTarget, partTabs, shareText, sizeOf, specParts, tabShown, travelShare } from './detailsModel';

const def = (extra: Partial<ModuleDef>): ModuleDef => ({ id: 'm', name: 'M', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [] }, ...extra }) as ModuleDef;

describe('what the Details panel shows of a thing (brief 129)', () => {
  it('opens the same design for repeated instances, even before a manufacturing process is set', () => {
    const module = def({ id: 'custom.mount' });
    const project = { customModules: [module] };
    for (const id of ['P1', 'P2']) {
      const part = { id, moduleId: module.id };
      expect(partDesignTarget(project, part)).toEqual({ design: module.id });
    }
    expect(partDesignTarget(project, { moduleId: 'bearing.ball.608zz' })).toBeNull();
    expect(partDesignTarget(project, { moduleId: module.id, route: [{ partId: 'P1' }, { partId: 'P2' }] })).toBeNull();
    const pcb = def({ id: 'pcb.module', board: { id: 'PCB1', source: 'test' } });
    expect(partDesignTarget({ customModules: [pcb] }, { moduleId: pcb.id })).toBeNull();
  });

  it('gives a made part how it is made, and a bought one its data sheet', () => {
    expect(partTabs({}, def({ manufacturing: { process: '3d-print' } }))).toEqual(['overview', 'making', 'placement']);
    expect(partTabs({}, def({}))).toEqual(['overview', 'specs', 'placement']);
  });

  it('adds wiring for a part with pins and the program for a board that is programmed', () => {
    const board = def({ pins: [{ id: 'D1', name: 'D1', kind: 'io' }] as unknown as ModuleDef['pins'], programmable: { platform: 'arduino' } as unknown as ModuleDef['programmable'] });
    expect(partTabs({}, board)).toEqual(['overview', 'specs', 'wiring', 'program', 'placement']);
  });

  it('gives a wire no placement: it runs where its route is tied', () => {
    expect(partTabs({ route: [{ partId: 'U1' }, { partId: 'M1' }] }, def({}))).toEqual(['overview', 'specs']);
  });

  it('keeps the tab looked at last where the next thing has it, else shows the first', () => {
    expect(tabShown(['overview', 'specs', 'placement'], 'placement')).toBe('placement');
    expect(tabShown(['overview', 'specs', 'placement'], 'making')).toBe('overview');
  });

  it('says masses and shares as a person reads them', () => {
    expect(massText(37.34)).toBe('37.3 g');
    expect(massText(2480)).toBe('2.48 kg');
    expect(shareText(37.3, 2480)).toBe('1.5 %');
    expect(shareText(620, 2480)).toBe('25 %');
    expect(shareText(0.4, 2480)).toBe('under 0.1 %');
    expect(shareText(5, 0)).toBe('');
  });

  it('takes the size the kernel measured when there is one', () => {
    const measured = def({ solid: { features: [], derived: { hash: 'h', bounds: { min: [0, -1, 0], max: [218.04, 131, 13.52] }, volume_mm3: 1, centerOfMass: [0, 0, 0], triangles: 1 } } });
    expect(sizeOf(measured)).toEqual([218, 132, 13.5]);
  });

  it('parts a specification into its name and its unit', () => {
    expect(specParts('stall torque (kg·cm)')).toEqual({ name: 'stall torque', unit: 'kg·cm' });
    expect(specParts('interface')).toEqual({ name: 'interface', unit: '' });
  });

  it('counts parts by standard group in the groups\' own order', () => {
    const parts = ['cover', 'structure', 'structure', 'motion'] as const;
    expect(groupCounts([...parts], (g) => g)).toEqual([{ group: 'structure', count: 2 }, { group: 'motion', count: 1 }, { group: 'cover', count: 1 }]);
  });

  it('tells what a connection carries by the pins on it', () => {
    expect(netKind(['power_out', 'ground', 'power_in'])).toBe('ground');
    expect(netKind(['power_out', 'power_in', 'io'])).toBe('power');
    expect(netKind(['io', 'input', undefined])).toBe('signal');
  });

  it('places a joint\'s value on its travel', () => {
    expect(travelShare(-60, 90, 0)).toBeCloseTo(0.4);
    expect(travelShare(-60, 90, 200)).toBe(1);
    expect(travelShare(5, 5, 5)).toBe(0);
  });
});
