import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { annularRing, boxOf, fitBox, netCopper, pcbTabShown, stackLayers, trackLength, widthScale } from './boardDetailsModel';

describe('the PCB Details panel model (brief 153)', () => {
  it('keeps the tab asked for where the thing has it, else opens on its first', () => {
    expect(pcbTabShown('track', 'size')).toBe('size');
    expect(pcbTabShown('via', 'size')).toBe('size');
    expect(pcbTabShown('component', 'size')).toBe('overview');
    expect(pcbTabShown('board', null)).toBe('overview');
  });

  it('measures a net’s copper on the board', () => {
    const project = createProject('net');
    project.pcb.traces = [{ id: 'TR1', netId: 'N1', layer: 'top', width: .25, points: [[0, 0], [3, 4], [3, 10]] }, { id: 'TR2', netId: 'N1', layer: 'bottom', width: .25, points: [[3, 10], [8, 10]] }, { id: 'TR3', netId: 'N2', layer: 'top', width: .25, points: [[0, 1], [1, 1]] }];
    project.pcb.vias = [{ id: 'VI1', netId: 'N1', at: [3, 10], drill: .4, diameter: .8 }];
    expect(trackLength(project.pcb.traces[0])).toBe(11);
    const pads = [{ key: 'U1.1', netId: 'N1' }, { key: 'U2.1', netId: 'N1' }, { key: 'U3.1', netId: 'N2' }] as never[];
    const rats = [{ netId: 'N1' }, { netId: 'N2' }] as never[];
    expect(netCopper(project, pads, rats, 'N1')).toMatchObject({ traces: 2, length: 16, vias: 1, layers: ['top', 'bottom'], open: 1 });
    expect(netCopper(project, pads, rats, 'N1').pads).toHaveLength(2);
    expect(annularRing(project.pcb.vias[0])).toBeCloseTo(.2);
  });

  it('frames board millimetres in a picture and places a width among its limits', () => {
    const fit = fitBox(boxOf([[10, 10], [30, 20]]), 220, 120, 10);
    expect(fit.s).toBe(10); expect(10 * fit.s + fit.tx).toBe(10); expect(10 * fit.s + fit.ty).toBe(10);
    const scale = widthScale(.3, { classId: 'C', minWidth: .2, trackWidth: .25, maxWidth: .5 });
    expect(scale.top).toBeCloseTo(.575); expect(scale.within).toBe(true);
    expect(scale.min).toBeCloseTo(.2 / .575); expect(scale.max).toBeCloseTo(.5 / .575); expect(scale.value).toBeCloseTo(.3 / .575);
    expect(widthScale(.1, { minWidth: .25, trackWidth: .25, maxWidth: 10 })).toMatchObject({ max: 1, within: false });
  });

  it('places the copper layers of the stack at their depth', () => {
    const project = createProject('stack');
    expect(stackLayers(project).map((item) => item.layer)).toEqual(['top', 'bottom']);
    expect(stackLayers(project)[1].z).toBeCloseTo(1.565);
  });
});
