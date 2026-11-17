import { describe, expect, it } from 'vitest';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { createProject } from '@core/project';
import { explicitPcbStackup } from '@core/pcbStack';
import { addLayerBelow, addLayerPair, editMask, removeLayer, scaleStack, setSingleSided, setTwoSided, stackRows } from './stackEdit';

const twoLayer = () => explicitPcbStackup(pcbConfiguration(createProject('Stack edit').pcb).stackup);

describe('editing the stack layer by layer (brief 156)', () => {
  it('adds inner layers in pairs and keeps the board as thick as it was', () => {
    const four = addLayerPair(twoLayer());
    expect(four.copperLayers).toBe(4);
    expect(four.dielectrics).toHaveLength(3);
    expect(four.thickness).toBeCloseTo(1.6, 3);
    const six = addLayerPair(four);
    expect(six.copperLayers).toBe(6);
    expect(six.thickness).toBeCloseTo(1.6, 3);
    expect(stackRows(six).map((row) => row.kind)).toEqual(['silk', 'mask', 'copper', 'dielectric', 'copper', 'dielectric', 'copper', 'dielectric', 'copper', 'dielectric', 'copper', 'dielectric', 'copper', 'mask', 'silk']);
  });

  it('takes an inner layer out, never the top or the bottom', () => {
    const four = addLayerPair(twoLayer()), three = removeLayer(four, 1);
    expect(three.copperLayers).toBe(3);
    expect(three.thickness).toBeCloseTo(1.6, 3);
    expect(removeLayer(three, 1).copperLayers).toBe(2);
    expect(() => removeLayer(four, 0)).toThrow(/top and the bottom/);
    expect(() => removeLayer(four, 3)).toThrow(/top and the bottom/);
    expect(addLayerBelow(four, 0).copperLayers).toBe(5);
    expect(() => addLayerBelow(four, 3)).toThrow();
  });

  it('makes a board single-sided on either side and two-sided again', () => {
    const bottom = setSingleSided(addLayerPair(twoLayer()), 'bottom');
    expect(bottom.copperLayers).toBe(1);
    expect(bottom.side).toBe('bottom');
    expect(bottom.masks.top).toBeNull();
    expect(bottom.masks.bottom).not.toBeNull();
    expect(bottom.silkscreen.bottom).toBeNull();
    expect(bottom.thickness).toBeCloseTo(1.6, 3);
    expect(stackRows(bottom).map((row) => row.kind)).toEqual(['silk', 'mask', 'dielectric', 'copper', 'mask', 'silk']);
    const two = setTwoSided(bottom);
    expect(two.copperLayers).toBe(2);
    expect(two.side).toBeUndefined();
    expect(two.masks.top).not.toBeNull();
    expect(two.thickness).toBeCloseTo(1.6, 3);
  });

  it('gives each side its own mask and scales the dielectrics to a new total', () => {
    const red = editMask(twoLayer(), 'bottom', { color: 'red' });
    expect([red.masks.top!.color, red.masks.bottom!.color]).toEqual(['green', 'red']);
    expect(red.solderMaskColor).toBe('green');
    const thin = scaleStack(addLayerPair(twoLayer()), 1);
    expect(thin.thickness).toBeCloseTo(1, 3);
    expect(thin.copper.every((layer) => layer.thickness === .035)).toBe(true);
  });
});
