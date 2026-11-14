import { Vector3 } from 'three';
import { poseMatrix, round } from '../../math';
import type { ModuleLookup, Project, RoutePoint, Vec3 } from '../../types';
import type { Run } from './assembler';
import { AXIS_Z, BOARD, COXA, LEGS, TOP, type LegSpec } from './dims';
import { channelOf, type Electronics } from './electronics';
import { legFrame, pointIn } from './kit';
import type { Body, Leg } from './mechanics';

/**
 * The wires of the hexapod (briefs 54, 58): the lead of each of the eighteen servos to
 * its channel on a servo driver, and the five power leads. Every point of a route is tied
 * to the part it lies on — the lower leg, the femur, the hip bracket, the body — so the
 * leads move with the legs. Each is as long as its route needs over the whole travel of
 * the joints it crosses; where that leaves it slack it hangs, by physics.
 *
 * A route is the corners of a path, written in the robot frame, each with the part it
 * rides on; `tie` turns each into a point on that part. The corners are drawn as arcs of
 * the lead's bend radius (core/routes.ts), so every run here is long enough for its arcs.
 */

const SERVO_LEAD = 'wire.servo-lead.22awg';
const POWER_HEAVY = 'wire.pair.14awg';
const POWER_LIGHT = 'wire.pair.18awg';
/** The radius a servo lead's corners are drawn with: the U over a plug is two of them wide. */
const LEAD_BEND = 7.5;
const SEGMENTS = ['coxa', 'femur', 'tibia'] as const;
type Segment = (typeof SEGMENTS)[number];

/**
 * Where the lead leaves a standard servo, in the servo's own frame: low on the end the
 * shaft is at. (Usual for standard-size servos; check the servo you buy.)
 */
const LEAD_OUT: Vec3 = [20, 0, -36];
/** How far above its board a plug ends (core/routes.ts). */
const PLUG = 8;
/** The servo leads run round the controller board as a harness three wide and three high: this far outside the board, this far apart, this far above the top plate. */
const HARNESS = { out: 9, pitch: 3.9, z: TOP + 36 };
const T = TOP;

/** A corner of a path: the part the lead is tied to there, and the place in the robot frame. */
type Corner = [partId: string, at: Vec3];

/** The corners that take a lead from `from` round the board and over into the plug at `plug`, on the side the driver is. */
function toPlug(from: Vec3, side: 1 | -1, row: number, lane: number, plug: Vec3, board: string): Corner[] {
  const x = BOARD.width / 2 + HARNESS.out + lane * HARNESS.pitch;
  const y = side * (BOARD.height / 2 + HARNESS.out + lane * HARNESS.pitch);
  const z = HARNESS.z + row * HARNESS.pitch;
  const xh = plug[0];
  const corners: Vec3[] = [];
  const end = Math.sign(from[0]) * x;
  if (Math.abs(from[0]) > x && side * from[1] > Math.abs(y) - 9) {
    // It arrives past a corner of the board: onto the long side just inside that corner.
    corners.push([end - Math.sign(end) * 4, y, z]);
  } else if (Math.abs(from[0]) > x) {
    // It arrives in front of or behind the board: up that end, round the corner, onto the long side.
    corners.push([end, from[1], z], [end, y, z]);
  } else {
    // It arrives at the long side: far enough from the plug to turn along the board before it turns up.
    const towards = Math.sign(xh - from[0]) || 1;
    corners.push([Math.abs(xh - from[0]) < 24 ? xh - towards * 24 : from[0], y, z]);
  }
  // Along the board to the plug, up, over and down into it.
  const top = Math.max(plug[2] + 5 + LEAD_BEND, z + 2 * LEAD_BEND + 1);
  corners.push([xh, y, z], [xh, y, top], [xh, plug[1], top]);
  return corners.map((at): Corner => [board, at]);
}

/**
 * What each lead of a leg runs through between its servo and the harness: corners in the
 * leg frame. `side` is the side of the leg (+y or −y) on which the coxa lead leaves the
 * body, chosen so that it comes out beside the controller board and not in front of it.
 *
 * The hip is the narrow place. The web of the bracket fills the space between the femur
 * servo and the body up to the top arm, so both leads cross over its top; the femur's cross
 * post swings past just above that when the femur is raised all the way. The two leads
 * therefore cross the web low and close to it, then drop beside the top arm before they
 * turn towards the board: there they are nearer the hip axis than the post ever comes.
 */
function alongLeg(leg: Leg, body: Body, side: 1 | -1): Record<Segment, Corner[]> {
  // Over the web, down beside the top arm, and on past the hip axis clear of the arm's round end and the horn screws on it.
  const overWeb = (y: number): Corner[] => [
    [leg.bracket, [24, y, T + 36.5]],
    [leg.bracket, [10, y, T + 21]],
    [leg.bracket, [-20, y + 1, T + 21]],
  ];
  return {
    // Between the body plates: half a turn in front of the servo, back along the arm of the plate, out of its side and up past the edge.
    coxa: [
      [body.topPlate, [17.5, 0, T - 23.5]],
      [body.topPlate, [17.5, side * 15, T - 22.5]],
      [body.topPlate, [-34, side * 16.5, T - 19.5]],
      [body.topPlate, [-34, side * 37, T - 16]],
      [body.topPlate, [-34, side * 37, T + 14]],
    ],
    // Out of the bottom of the upright servo, a turn outwards under it, up its outer side (the web of the bracket fills the inner one), over its top and over the web.
    femur: [
      [leg.bracket, [40, 18.5, T - 38]],
      [leg.bracket, [55.5, 18.5, T - 38]],
      [leg.bracket, [55.5, 18.5, T + 16]],
      ...overWeb(14.5),
    ],
    // Up from the knee, along the femur above its cross post, over the femur servo and over the web.
    tibia: [
      [leg.femur, [COXA + 80, 18.5, AXIS_Z + 40]],
      [leg.femur, [COXA + 36, 18.5, AXIS_Z + 40]],
      ...overWeb(19),
    ],
  };
}

export function buildWires(run: Run, look: () => { project: Project; lookup: ModuleLookup }, body: Body, legs: Leg[], electronics: Electronics): void {
  const { project, lookup } = look();
  const partOf = (id: string) => project.parts.find((p) => p.id === id)!;
  const matrixOf = (id: string) => poseMatrix(partOf(id).position, partOf(id).rotation);
  /** A point of a part in the robot frame. */
  const placeOf = (partId: string, local: Vec3): Vec3 => pointIn(matrixOf(partId), local);
  /** The plug on a pin of a part, in the robot frame. */
  const plugOn = (partId: string, pin: string): Vec3 => {
    const pos = lookup(partOf(partId).moduleId)?.pins?.find((x) => x.id === pin)?.pos;
    if (!pos) throw new Error(`Hexapod wiring: ${partId} has no place for pin ${pin}.`);
    return placeOf(partId, [pos[0], pos[1], PLUG]);
  };
  const tie = ([partId, at]: Corner): RoutePoint => {
    const local = new Vector3(...at).applyMatrix4(matrixOf(partId).invert());
    return { partId, at: [round(local.x, 2), round(local.y, 2), round(local.z, 2)] };
  };
  /** Lays a lead along the corners of `path`; `last` replaces its final point (the plug on a pin). */
  const lay = (moduleId: string, name: string, path: Corner[], last?: RoutePoint) => {
    const route = path.map(tie);
    if (last) route[route.length - 1] = last;
    run({ type: 'part.add', moduleId, name, route });
  };

  // ── the servo leads
  for (const leg of legs) {
    const spec: LegSpec = LEGS.find((l) => l.id === leg.id)!;
    const L = legFrame(spec);
    const side = spec.id[0] as 'L' | 'R';
    const driver = electronics.drivers[side];
    const row = LEGS.filter((l) => l.id[0] === side).findIndex((l) => l.id === spec.id);
    // The coxa lead leaves the body on the side of the leg that faces the long edge of the board: the other side of a
    // corner leg comes out in front of the body (where the camera is) or behind it.
    const exit = (y: 1 | -1) => (side === 'L' ? 1 : -1) * pointIn(L, [-34, y * 37, 0])[1];
    const along = alongLeg(leg, body, exit(1) >= exit(-1) ? 1 : -1);
    SEGMENTS.forEach((segment, lane) => {
      const servo = leg.servos[segment];
      const pin = `PWM${channelOf(spec.id, segment).channel}`;
      const plug = plugOn(driver, pin);
      const onLeg = along[segment].map(([partId, p]): Corner => [partId, pointIn(L, p)]);
      const path: Corner[] = [[servo, placeOf(servo, LEAD_OUT)], ...onLeg, ...toPlug(onLeg[onLeg.length - 1][1], side === 'L' ? 1 : -1, row, lane, plug, body.board), [driver, plug]];
      lay(SERVO_LEAD, `${leg.id} ${segment} servo lead`, path, { partId: driver, pin });
    });
  }

  // ── power: the pack feeds the two servo supplies and the 5 V regulator; each servo supply feeds its driver
  const { battery, topPlate, board } = body;
  const { ubecs, drivers, buck } = electronics;
  /** The pack's plug is at its front end; the three leads leave it side by side. */
  const pack = (y: number): Corner => [battery, placeOf(battery, [81, y, 12.5])];
  /** A regulator's two wires are soldered to the pads at its end: the lead ends between them, lying flat. */
  const pads = (partId: string, end: -1 | 1): Corner => [partId, placeOf(partId, [end * 20, 0, 4])];
  const plate = (...points: Vec3[]): Corner[] => points.map((p): Corner => [topPlate, p]);
  const onBoard = (...points: Vec3[]): Corner[] => points.map((p): Corner => [board, p]);

  // Out through the open front of the body, up in front of the nose clear of the camera mast, then back over the
  // top plate under the controller board, past the board standoffs, to the far end of each servo supply.
  lay(POWER_HEAVY, 'Battery lead, right servo supply', [pack(5), ...plate([96, 12, T - 21], [96, 19.5, T + 9], [74, 19.5, T + 9], [66, 15, T + 9], [15, 15, T + 8]), pads(ubecs.R, -1)]);
  lay(POWER_HEAVY, 'Battery lead, left servo supply', [pack(-5), ...plate([96, -12, T - 21], [96, -19.5, T + 9], [74, -19.5, T + 9], [66, -15, T + 9], [-55, -15, T + 8]), pads(ubecs.L, -1)]);
  // Forward and up beside the nose, over the corner of the board above the harness, onto the regulator from the side.
  const buckIn = plugOn(buck, 'IN+');
  lay(
    POWER_LIGHT,
    'Battery lead, 5 V regulator',
    [pack(0), ...plate([99, 8, T - 21], [99, 24, T + 4]), ...onBoard([84, 56, T + 52], [buckIn[0], 59.5, T + 50]), [buck, buckIn]],
    { partId: buck, pin: 'IN+' },
  );
  // From each servo supply out from under the board, up between its edge and the harness, onto the driver's supply pin from the side.
  const supply = (side: 'L' | 'R', sign: 1 | -1, under: (x: number) => Vec3[]) => {
    const plug = plugOn(drivers[side], 'V+');
    const path: Corner[] = [pads(ubecs[side], 1), ...plate(...under(plug[0])), ...onBoard([plug[0], sign * 54.5, T + 26], [plug[0], sign * 54.5, plug[2]]), [drivers[side], plug]];
    lay(POWER_LIGHT, `Servo supply lead, ${side === 'L' ? 'left' : 'right'} driver`, path, { partId: drivers[side], pin: 'V+' });
  };
  supply('L', 1, () => [[2, 0, T + 6], [2, 40, T + 12]]);
  supply('R', -1, (x) => [[68, 0, T + 6], [68, -30, T + 10], [x, -30, T + 12]]);
}
