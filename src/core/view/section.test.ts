import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { Bounds } from '../types';
import { defaultSectionPlane, sectionFrame, sectionRotation } from './section';

const bounds: Bounds = { min: [10, 20, 30], max: [30, 60, 90] };

describe('3D section plane', () => {
  it('starts on the scoped bounds center and reverses the retained side without moving the plane', () => {
    const plane = { ...defaultSectionPlane(), offset: 5 };
    const section = sectionFrame(plane, bounds, 'section');
    const reversed = sectionFrame({ ...plane, flipped: true }, bounds, 'section');
    expect(section.origin.toArray()).toEqual([25, 40, 60]);
    expect(reversed.origin.toArray()).toEqual(section.origin.toArray());
    expect(section.clipping.distanceToPoint(new Vector3(30, 40, 60))).toBeCloseTo(5);
    expect(reversed.clipping.distanceToPoint(new Vector3(30, 40, 60))).toBeCloseTo(-5);
  });

  it('translates a tilted plane along its own normal or the reference normal', () => {
    const plane = { ...defaultSectionPlane('z'), offset: 10, rotation: [0, 60, 0] as [number, number, number] };
    const local = sectionFrame(plane, bounds, 'section');
    const preset = sectionFrame(plane, bounds, 'preset');
    expect(local.origin.x).toBeCloseTo(20 + Math.sqrt(75));
    expect(local.origin.z).toBeCloseTo(65);
    expect(preset.origin.toArray()).toEqual([20, 40, 70]);
    expect(sectionRotation(plane, local.orientation)).toEqual(plane.rotation);
  });

  it('can start from a picked face away from the model center', () => {
    const plane = { ...defaultSectionPlane(), reference: { origin: [21, 25, 38], normal: [0, -3, 0] } } as const;
    const section = sectionFrame({ ...plane, reference: { origin: [...plane.reference.origin], normal: [...plane.reference.normal] } }, bounds, 'section');
    expect(section.origin.toArray()).toEqual([21, 25, 38]);
    expect(section.clipping.distanceToPoint(new Vector3(21, 20, 38))).toBeCloseTo(5);
    expect(section.offsetRange[0]).toBeLessThanOrEqual(0);
    expect(section.offsetRange[1]).toBeGreaterThanOrEqual(0);
  });
});
