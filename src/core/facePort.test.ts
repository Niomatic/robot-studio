import { describe, expect, it } from 'vitest';
import { describeFace, portFromFace } from './facePort';
import type { FaceInfo } from './solid';

const top: FaceInfo = { kind: 'plane', center: [0, 0, 10], axis: [0, 0, 1], area_mm2: 2349.73 };
const hole: FaceInfo = { kind: 'cylinder', center: [10, 0, 5], axis: [0, 0, 1], area_mm2: 2 * Math.PI * 4 * 10, radius: 4, hole: true };
const shaft: FaceInfo = { kind: 'cylinder', center: [0, 0, 15], axis: [0, 0, 1], area_mm2: 2 * Math.PI * 6 * 30, radius: 6, hole: false };

describe('a face as a mounting point', () => {
  it('says what a face is in a line', () => {
    expect(describeFace(top)).toBe('Flat face · 2350 mm² · facing up (+Z)');
    expect(describeFace(hole)).toBe('Hole Ø8 · 10 mm deep');
    expect(describeFace(shaft)).toBe('Round surface Ø12 · 30 mm long');
    expect(describeFace({ ...top, axis: [0.707, 0.707, 0] })).toBe('Flat face · 2350 mm² · facing 0.707, 0.707, 0');
  });

  it('makes a flat face a face port in its middle, pointing out of the part', () => {
    expect(portFromFace(top, [])).toEqual({ id: 'face1', kind: 'face', position: [0, 0, 10], axis: [0, 0, 1] });
    expect(portFromFace(top, [{ id: 'face1' }, { id: 'face2' }])!.id).toBe('face3');
  });

  it('makes a hole a hole port at its mouth, with its diameter and depth', () => {
    expect(portFromFace(hole, [])).toEqual({ id: 'hole1', kind: 'hole', position: [10, 0, 10], axis: [0, 0, 1], diameter: 8, length: 10 });
  });

  it('makes a round surface a shaft port on its axis', () => {
    expect(portFromFace(shaft, [])).toEqual({ id: 'shaft1', kind: 'shaft', position: [0, 0, 15], axis: [0, 0, 1], diameter: 12, length: 30 });
  });

  it('offers nothing for a face that is neither flat nor round', () => {
    expect(portFromFace({ kind: 'other', center: [0, 0, 0], axis: [0, 0, 1], area_mm2: 10 }, [])).toBeNull();
  });
});
