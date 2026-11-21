import { Vector3 } from 'three';
import type { ResolvedDriveBase } from '../drivebase';
import type { RobotBody } from './types';

type Wheel = ResolvedDriveBase['wheels'][number];
const MM = 0.001;

/** The cylindrical wheel proxy stays for assembly contact. These independently turning rollers touch the ground. */
export function mecanumRollers(wheel: Wheel, body: RobotBody, indent: string, vec: (v: readonly number[]) => string): string[] {
  const radius = wheel.radius_mm * MM;
  const width = wheel.width_mm! * MM;
  // shortcut: nominal barrel profiles based on the tyre envelope, use measured roller profiles and inertias when supplied.
  const thickness = Math.min(radius * 0.24, width * 0.26);
  const half = Math.max(thickness, width * 0.65);
  const count = Math.max(8, Math.min(20, Math.ceil(Math.PI * radius / (half * Math.SQRT1_2))));
  const axle = new Vector3(...wheel.axle).multiplyScalar(wheel.direction).normalize();
  const down = new Vector3(0, 0, -1).projectOnPlane(axle).normalize();
  const center = new Vector3(...wheel.offset).multiplyScalar(MM);
  const mass = body.inertial.mass * 0.01 / count;
  const spinInertia = 0.4 * mass * thickness ** 2;
  const acrossInertia = 0.2 * mass * (thickness ** 2 + half ** 2);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const radial = down.clone().applyAxisAngle(axle, i * 2 * Math.PI / count);
    const spin = radial.clone().cross(axle).addScaledVector(axle, wheel.roller!).normalize();
    const pos = center.clone().addScaledVector(radial, radius - thickness);
    const name = `${body.name}_roller${i}`;
    out.push(
      `${indent}<body name="${name}" pos="${vec(pos.toArray())}">`,
      `${indent}  <inertial pos="0 0 0" zaxis="${vec(spin.toArray())}" mass="${mass}" diaginertia="${vec([acrossInertia, acrossInertia, spinInertia])}"/>`,
      `${indent}  <joint name="${name}_spin" type="hinge" axis="${vec(spin.toArray())}" limited="false"/>`,
      `${indent}  <geom class="wheel_roller" type="ellipsoid" size="${vec([thickness, thickness, half])}" zaxis="${vec(spin.toArray())}"/>`,
      `${indent}</body>`,
    );
  }
  return out;
}
