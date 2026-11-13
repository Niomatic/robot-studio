import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { handleTravel } from '@/features/robot/handleTravel';

const Z = new Vector3(0, 0, 1);

describe('joint handle', () => {
  // A hexapod knee: the joint axis points along −Y.
  const axis = new Vector3(0, -1, 0);
  const anchor = new Vector3(120, -22.5, 125);
  const rest = new Quaternion().setFromUnitVectors(Z, axis);
  const turned = (degrees: number) => ({ quaternion: rest.clone().multiply(new Quaternion().setFromAxisAngle(Z, (degrees * Math.PI) / 180)), position: anchor.clone() });

  it('reads a turn of the ring as degrees about the joint axis', () => {
    for (const angle of [0, 30, -45, 90, 170, -170]) expect(handleTravel('revolute', rest, turned(angle), anchor, axis)).toBeCloseTo(angle, 6);
  });

  it('turns the same way the joint does: right-handed about the axis', () => {
    // Turning the ring by +θ about its own Z is turning by +θ about the joint axis in the world.
    const world = new Quaternion().setFromAxisAngle(axis, Math.PI / 6).multiply(rest);
    expect(handleTravel('revolute', rest, { quaternion: world, position: anchor }, anchor, axis)).toBeCloseTo(30, 6);
  });

  it('reads a slide as mm along the axis, ignoring any drift across it', () => {
    const at = anchor.clone().addScaledVector(axis, 12).add(new Vector3(3, 0, 0));
    expect(handleTravel('prismatic', rest, { quaternion: rest, position: at }, anchor, axis)).toBeCloseTo(12, 6);
  });
});
