import { jointTravelPerRev } from '../transmission';
import type { ModuleLookup, Project } from '../types';
import { kinematicChain, type ChainJoint, type ChainLimb } from './chain';
import { controllerReach, type BusDevice, type Drive } from './drive';
import { uniqueIdents } from './emit';

/**
 * The robot as one controller's program needs it — what `robot_model.h` / `robot_model.py` say, as data:
 * every joint with its travel, its place in the kinematic tree and how this controller commands it, the
 * devices the controller reaches, the limbs, and the commands the controller is sent.
 */

export interface CodeJoint extends ChainJoint {
  index: number;
  /** Its name as an identifier: JOINT_<ident> in C, the key of JOINT in Python. */
  ident: string;
  drive: Drive;
  /** What the module of the part that drives it states: its full travel, its fastest speed, its stall torque. */
  travel_deg?: number;
  speed_dps?: number;
  stall_Nm?: number;
  /** A slide's travel per turn of its motor, mm, from its transmission (a belt pulley, a lead screw). */
  per_rev_mm?: number;
}

export interface CodeDevice extends BusDevice {
  index: number;
  ident: string;
}

export interface CodeLimb extends ChainLimb {
  index: number;
  ident: string;
}

/** A control this controller handles by itself: the words it is sent (ControlAction of kind "command"). */
export interface CodeCommand {
  ident: string;
  label: string;
  send: string;
}

export interface CodeModel {
  robot: string;
  controller: string;
  joints: CodeJoint[];
  devices: CodeDevice[];
  limbs: CodeLimb[];
  commands: CodeCommand[];
  /** How many joints this controller can command. */
  commanded: number;
  /** How many joints something drives at all. */
  driven: number;
  notes: string[];
}

const positive = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);

export function codeModel(project: Project, lookup: ModuleLookup, controllerId: string): CodeModel {
  const chain = kinematicChain(project, lookup);
  const reach = controllerReach(project, lookup, controllerId);
  const jointIdents = uniqueIdents(chain.joints.map((j) => j.name));
  const joints: CodeJoint[] = chain.joints.map((joint, index) => {
    const part = joint.actuator ? project.parts.find((p) => p.id === joint.actuator) : undefined;
    const specs = (part && lookup(part.moduleId)?.specs) ?? {};
    const [travel, speed, stall] = [positive(specs.travel_deg), positive(specs.speed_dps), positive(specs.stall_torque_Nm)];
    const mate = project.mates.find((m) => m.id === joint.id);
    const perRev = mate?.joint && jointTravelPerRev(project, lookup, mate.joint);
    return {
      ...joint,
      index,
      ident: jointIdents[index],
      drive: reach.driveOf(joint.actuator),
      ...(travel ? { travel_deg: travel } : {}),
      ...(speed ? { speed_dps: speed } : {}),
      ...(stall ? { stall_Nm: stall } : {}),
      ...(perRev ? { per_rev_mm: perRev } : {}),
    };
  });
  const deviceIdents = uniqueIdents(reach.devices.map((d) => d.part));
  const devices: CodeDevice[] = reach.devices.map((d, index) => ({ ...d, index, ident: deviceIdents[index] }));
  const limbIdents = uniqueIdents(chain.limbs.map((l) => l.name));
  const limbs: CodeLimb[] = chain.limbs.map((l, index) => ({ ...l, index, ident: limbIdents[index] }));
  const sent = project.controls.flatMap((c) => (c.action.kind === 'command' && c.action.controller === controllerId ? [{ label: c.label ?? c.id, send: c.action.send }] : []));
  const commandIdents = uniqueIdents(sent.map((c) => c.label));
  return {
    robot: project.name,
    controller: controllerId,
    joints,
    devices,
    limbs,
    commands: sent.map((c, i) => ({ ...c, ident: commandIdents[i] })),
    commanded: joints.filter((j) => j.drive.via !== 'none').length,
    driven: joints.filter((j) => j.actuator).length,
    notes: chain.notes,
  };
}
