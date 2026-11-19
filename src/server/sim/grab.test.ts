import { describe, expect, it } from 'vitest';
import type { Mjcf } from '@core/mjcf';
import { openDrive } from './SimEngine';

/** A 1 kg block, 100 × 100 × 40 mm, standing on the ground on a free joint; its geom is the part P1. */
const block: Mjcf = {
  xml: `<mujoco model="block">
  <compiler angle="degree" autolimits="true"/>
  <option timestep="0.002" integrator="implicitfast"/>
  <default><geom contype="0" conaffinity="1" friction="0.9 0.005 0.0001"/></default>
  <worldbody>
    <geom name="ground" type="plane" size="5 5 0.1" contype="1" conaffinity="1"/>
    <body name="body0_block" pos="0 0 0">
      <freejoint name="body0_block_free"/>
      <geom name="P1" type="box" size="0.05 0.05 0.02" pos="0 0 0.02" mass="1"/>
    </body>
  </worldbody>
</mujoco>`,
  roots: ['body0_block'],
  joints: [],
  mass_kg: 1,
  notes: [],
};

/** Steps the drive for `seconds` with the band (or none), as the server does: 20 ms at a time. */
const run = (drive: Awaited<ReturnType<typeof openDrive>>, seconds: number, grab: Parameters<typeof drive.advance>[2]) => {
  let frame = drive.advance(0, {}, grab);
  for (let t = 0; t < seconds; t += 0.02) frame = drive.advance(0.02, {}, grab);
  return frame;
};

describe('the robot held by an elastic band (brief 198)', () => {
  it('lifts the robot by the point it is held at, hangs it from there, and lets it fall when let go', async () => {
    const drive = await openDrive(block);
    try {
      // Held at the middle of its top face, pulled to 300 mm above the ground.
      const grab = { part: 'P1', point: [0, 0, 40] as [number, number, number], target: [0, 0, 300] as [number, number, number] };
      const up = run(drive, 3, grab);
      // The band holds its weight about 80 mm stretched: the top face hangs some 80 mm under the hand.
      expect(up.grab!.at[2]).toBeGreaterThan(190);
      expect(up.grab!.at[2]).toBeLessThan(260);
      expect(up.grab!.force).toBeGreaterThan(9.81 * 0.8);
      expect(up.grab!.force).toBeLessThan(9.81 * 1.2);
      expect(up.grab!.weight).toBeCloseTo(9.81, 1);
      expect(up.position[2]).toBeGreaterThan(150);
      expect(up.fell).toBe(false);
      // Let go: it falls back onto the ground, and the frame says nothing of a band.
      const down = run(drive, 2, null);
      expect(down.position[2]).toBeLessThan(5);
      expect(down.grab).toBeUndefined();
    } finally {
      drive.close();
    }
  });

  it('turns a robot held off its middle so that it hangs under the hand, and comes to rest', async () => {
    const drive = await openDrive(block);
    try {
      const grab = { part: 'P1', point: [50, 0, 40] as [number, number, number], target: [50, 0, 400] as [number, number, number] };
      const hung = run(drive, 6, grab);
      // Held at an edge, it tips until its middle hangs under the held point.
      expect(hung.tilt).toBeGreaterThan(30);
      // Held, it is not called fallen however it tips.
      expect(hung.fell).toBe(false);
      // The drag while held lets the swing die out.
      const later = run(drive, 1, grab);
      expect(Math.abs(later.position[0] - hung.position[0])).toBeLessThan(10);
    } finally {
      drive.close();
    }
  });

  it('refuses a part the model does not have', async () => {
    const drive = await openDrive(block);
    try {
      expect(() => drive.advance(0.02, {}, { part: 'W9', point: [0, 0, 0], target: [0, 0, 100] })).toThrow(/not in the physics model/);
    } finally {
      drive.close();
    }
  });
});
