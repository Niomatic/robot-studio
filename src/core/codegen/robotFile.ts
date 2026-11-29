import { banner, cFloat, cVec, plain, pyFloat, pyVec, quoted } from './emit';
import type { CodeJoint, CodeModel } from './model';
import type { CodeLanguage } from './names';

/**
 * The robot model as source: robot_model.h (valid as C99 and as C++, so an Arduino sketch and a C project both
 * take it) and robot_model.py. The tables are in the order of the robot's joints, which every controller and
 * robot_motions share.
 */

const HOW = [
  'Angles in degrees, lengths in mm. A joint\'s value is measured from the pose the robot was built in.',
  'Where a joint is:  T(joint) = T(parent) * move(origin) * turn(axis, value - rest),  all in the robot\'s frame at rest.',
];

const DRIVE_C = { none: 'ROBOT_DRIVE_NONE', pin: 'ROBOT_DRIVE_PIN', channel: 'ROBOT_DRIVE_CHANNEL' } as const;
const JOINT_C = { revolute: 'ROBOT_REVOLUTE', prismatic: 'ROBOT_PRISMATIC', continuous: 'ROBOT_CONTINUOUS' } as const;

/** What a joint's row says about how it is commanded: the device and the channel (or the controller's own pin). */
function driveC(model: CodeModel, joint: CodeJoint): { kind: string; device: string; channel: string; note: string } {
  const d = joint.drive;
  if (d.via === 'pin') return { kind: DRIVE_C.pin, device: '-1', channel: d.define, note: `pin ${d.pin}` };
  if (d.via === 'channel') {
    const device = model.devices.find((x) => x.part === d.device);
    return { kind: DRIVE_C.channel, device: device ? `DEVICE_${device.ident}` : '-1', channel: String(d.channel), note: `${d.device}.${d.pin}` };
  }
  return { kind: DRIVE_C.none, device: '-1', channel: '-1', note: d.why };
}

function cFile(model: CodeModel, controllerName: string): string {
  const { joints, devices, limbs, commands } = model;
  const mostJoints = Math.max(1, ...limbs.map((l) => l.joints.length));
  const lines = [
    '#pragma once',
    ...banner('c', 'Robot model', controllerName, 'the robot and its wiring', HOW),
    '#include <stdint.h>',
    '#include "pins.h"',
    '',
    `#define ROBOT_NAME ${quoted(model.robot)}`,
    `#define ROBOT_JOINT_COUNT ${joints.length}`,
    `#define ROBOT_DEVICE_COUNT ${devices.length}`,
    `#define ROBOT_LIMB_COUNT ${limbs.length}`,
    `#define ROBOT_LIMB_MAX_JOINTS ${mostJoints}`,
    '',
    '#define ROBOT_REVOLUTE 0   /* turns, degrees */',
    '#define ROBOT_PRISMATIC 1  /* slides, mm */',
    ...(joints.some((j) => j.type === 'continuous') ? ['#define ROBOT_CONTINUOUS 2  /* turns continuously, degrees */'] : []),
    '#define ROBOT_DRIVE_NONE 0     /* this controller cannot command it */',
    '#define ROBOT_DRIVE_PIN 1      /* its signal is on a pin of this controller: channel is that pin */',
    '#define ROBOT_DRIVE_CHANNEL 2  /* its signal is on a driver this controller reaches: device and channel */',
    '',
  ];
  if (!joints.length) lines.push('// The robot has no joints yet: turn a mate into one and the tables appear here.', '');
  if (devices.length) {
    lines.push('// Devices this controller is wired to, in the order of ROBOT_DEVICES.');
    for (const d of devices) lines.push(`#define DEVICE_${d.ident} ${d.index}`);
    lines.push(
      '',
      'typedef struct {',
      '  const char *part;   /* its designator in the design */',
      '  const char *name;',
      '  uint8_t address;    /* its I2C address as its module states it; 0 when it has none or does not say */',
      '} RobotDevice;',
      '',
      'static const RobotDevice ROBOT_DEVICES[ROBOT_DEVICE_COUNT] = {',
      ...devices.map((d) => `  {${quoted(d.part)}, ${quoted(d.name)}, ${d.address !== undefined ? `0x${d.address.toString(16).toUpperCase().padStart(2, '0')}` : '0'}},  // ${d.links.join(', ')}${d.addressNote ? ` — the module says: ${plain(d.addressNote)}` : ''}`),
      '};',
      '',
    );
  }
  if (joints.length) {
    lines.push('// Joints, in the order of ROBOT_JOINTS — the order robot_motions and every controller of this robot share.');
    for (const j of joints) lines.push(`#define JOINT_${j.ident} ${j.index}`);
    lines.push(
      '',
      'typedef struct {',
      '  const char *name;',
      '  uint8_t type;        /* ROBOT_REVOLUTE, ROBOT_PRISMATIC or ROBOT_CONTINUOUS */',
      '  float min, max;      /* its travel; both ignored for ROBOT_CONTINUOUS */',
      '  float rest;          /* where it stands in the pose the robot is built in */',
      '  int16_t parent;      /* the joint it hangs on; -1 when it hangs on the body */',
      '  float origin[3];     /* its axis point from its parent\'s (from the robot\'s origin for the body), at rest */',
      '  float axis[3];       /* its axis, at rest */',
      '  uint8_t drive;       /* ROBOT_DRIVE_... */',
      '  int16_t device;      /* index into ROBOT_DEVICES when drive is ROBOT_DRIVE_CHANNEL, else -1 */',
      '  int16_t channel;     /* the driver\'s channel, or this controller\'s pin; -1 when neither */',
      '  float travel;        /* full travel of what drives it, degrees; 0 when its module does not say */',
      '  float speed;         /* its fastest speed, degrees per second; 0 when its module does not say */',
      '  float per_rev;       /* travel of a slide per turn of its motor, mm (belt pulley, lead screw); 0 when it has none */',
      '} RobotJoint;',
      '',
      'static const RobotJoint ROBOT_JOINTS[ROBOT_JOINT_COUNT] = {',
      ...joints.map((j) => {
        const d = driveC(model, j);
        const cells = [quoted(j.name), JOINT_C[j.type], cFloat(j.min ?? 0), cFloat(j.max ?? 0), cFloat(j.rest), String(j.parent), cVec(j.origin, 3), cVec(j.axis, 6), d.kind, d.device, d.channel, cFloat(j.travel_deg ?? 0), cFloat(j.speed_dps ?? 0), cFloat(j.per_rev_mm ?? 0)];
        return `  {${cells.join(', ')}},  // ${j.actuator ? `${j.actuator} · ` : ''}${plain(d.note)}`;
      }),
      '};',
      '',
    );
  }
  if (limbs.length) {
    lines.push('// Limbs: the joints of each from the body outward, and where it ends.');
    for (const l of limbs) lines.push(`#define LIMB_${l.ident} ${l.index}`);
    lines.push(
      '',
      'typedef struct {',
      '  const char *name;',
      '  uint8_t joints;                          /* how many */',
      '  int16_t joint[ROBOT_LIMB_MAX_JOINTS];    /* indices into ROBOT_JOINTS; -1 beyond the last */',
      '  float length[ROBOT_LIMB_MAX_JOINTS];     /* link lengths: from each axis to the next; from the last axis to the tip */',
      '  float tip[3];                            /* the limb\'s end from its last joint\'s point, at rest */',
      '} RobotLimb;',
      '',
      'static const RobotLimb ROBOT_LIMBS[ROBOT_LIMB_COUNT] = {',
      ...limbs.map((l) => {
        const pad = <T,>(list: T[], fill: T) => [...list, ...Array<T>(mostJoints - list.length).fill(fill)];
        return `  {${quoted(l.name)}, ${l.joints.length}, {${pad(l.joints.map(String), '-1').join(', ')}}, {${pad(l.lengths.map((v) => cFloat(v, 2)), '0.0f').join(', ')}}, ${cVec(l.tip, 3)}},`;
      }),
      '};',
      '',
    );
  }
  if (commands.length) {
    lines.push('// Commands this controller is sent (the controls of the robot that it handles by itself).');
    for (const c of commands) lines.push(`#define COMMAND_${c.ident} ${quoted(c.send)}  // ${plain(c.label)}`);
    lines.push('');
  }
  return lines.join('\n');
}

function pyFile(model: CodeModel, controllerName: string): string {
  const { joints, devices, limbs, commands } = model;
  const lines = [...banner('python', 'Robot model', controllerName, 'the robot and its wiring', HOW), 'import pins  # noqa: F401', '', `ROBOT_NAME = ${quoted(model.robot)}`, ''];
  lines.push('# Devices this controller is wired to. "address" is the I2C address its module states (None when it has none).');
  lines.push('DEVICES = [', ...devices.map((d) => `    {"part": ${quoted(d.part)}, "name": ${quoted(d.name)}, "links": (${d.links.map(quoted).join(', ')}${d.links.length === 1 ? ',' : ''}), "address": ${d.address !== undefined ? `0x${d.address.toString(16).toUpperCase().padStart(2, '0')}` : 'None'}},`), ']');
  lines.push(`DEVICE = {${devices.map((d) => `${quoted(d.part)}: ${d.index}`).join(', ')}}`, '');
  lines.push('# Joints, in the order robot_motions and every controller of this robot share.');
  lines.push('# "drive" is how this controller commands the joint: ("pin", <pin of this controller>), ("channel", <device part>, <channel>) or None.');
  lines.push(
    'JOINTS = [',
    ...joints.map((j) => {
      const d = j.drive;
      const drive = d.via === 'pin' ? `("pin", pins.${d.define})` : d.via === 'channel' ? `("channel", ${quoted(d.device)}, ${d.channel})` : 'None';
      const cells = [
        `"name": ${quoted(j.name)}`,
        `"type": ${quoted(j.type)}`,
        `"min": ${j.min === undefined ? 'None' : pyFloat(j.min)}`,
        `"max": ${j.max === undefined ? 'None' : pyFloat(j.max)}`,
        `"rest": ${pyFloat(j.rest)}`,
        `"parent": ${j.parent}`,
        `"origin": ${pyVec(j.origin, 3)}`,
        `"axis": ${pyVec(j.axis, 6)}`,
        `"drive": ${drive}`,
        `"travel": ${j.travel_deg !== undefined ? pyFloat(j.travel_deg) : 'None'}`,
        `"speed": ${j.speed_dps !== undefined ? pyFloat(j.speed_dps) : 'None'}`,
        `"per_rev": ${j.per_rev_mm !== undefined ? pyFloat(j.per_rev_mm) : 'None'}`,
      ];
      return `    {${cells.join(', ')}},${d.via === 'none' ? `  # ${plain(d.why)}` : ''}`;
    }),
    ']',
  );
  lines.push(`JOINT = {${joints.map((j) => `${quoted(j.name)}: ${j.index}`).join(', ')}}`, '');
  lines.push('# Limbs: the joints of each from the body outward, its link lengths (axis to axis; the last axis to the tip), and where it ends from its last joint, at rest.');
  lines.push('LIMBS = [', ...limbs.map((l) => `    {"name": ${quoted(l.name)}, "joints": (${l.joints.join(', ')}${l.joints.length === 1 ? ',' : ''}), "lengths": (${l.lengths.map((v) => pyFloat(v, 2)).join(', ')}${l.lengths.length === 1 ? ',' : ''}), "tip": ${pyVec(l.tip, 3)}},`), ']', '');
  if (commands.length) {
    lines.push('# Commands this controller is sent (the controls of the robot that it handles by itself).');
    lines.push('COMMANDS = {', ...commands.map((c) => `    ${quoted(c.label)}: ${quoted(c.send)},`), '}', '');
  }
  return lines.join('\n');
}

export function robotFile(model: CodeModel, controllerName: string, language: CodeLanguage): string {
  return language === 'python' ? pyFile(model, controllerName) : cFile(model, controllerName);
}
