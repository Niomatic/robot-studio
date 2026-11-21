import type { ResolvedDriveBase } from './drivebase';
import type { Mjcf } from './mjcf';

/** Check that model compilation retained every wheel, the steering joints, and the chassis they share. */
export function checkDriveBaseModel(base: ResolvedDriveBase, model: Mjcf): void {
  if (model.roots.length !== 1) throw new Error('The drive base needs a single chassis. Mate disconnected bodies to it before driving.');
  const byId = new Map(model.joints.map((joint) => [joint.id, joint]));
  for (const wheel of base.wheels) {
    if (!byId.get(wheel.joint)?.velocity) throw new Error(`Wheel joint ${wheel.joint} needs motor stall torque and no-load speed in its module specifications.`);
    if (wheel.steering && !byId.get(wheel.steering)?.stall_Nm) throw new Error(`Steering joint ${wheel.steering} needs a servo with a rated stall torque.`);
  }
}
