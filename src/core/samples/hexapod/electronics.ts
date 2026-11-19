import { Matrix4 } from 'three';
import type { PinRef } from '../../types';
import type { Assembler, Run } from './assembler';
import { BOARD, COVER, LEGS, ON_BOARD, TOP, type BoardSite } from './dims';
import { PCB_MODULES } from '../../catalog/pcbModules';
import { at } from './kit';
import { buildH1TestPoints } from './pcbTestPoints';
import type { Body, Leg } from './mechanics';

/**
 * The electrical side of the hexapod: the boards on the controller board, the two servo
 * regulators, every wire, and the carrier board's outline and placement.
 *
 * Power: the 2S pack feeds two 6 V UBECs — one per bank of nine servos, so no driver
 * board carries the current of all eighteen — and a 5 V regulator for the two computers.
 * Signals: the ESP32 talks I²C to both PCA9685 drivers and the IMU, and UART to the Pi.
 */

const UBEC = 'power.regulator.ubec-6v-10a';
const SEGMENTS = ['coxa', 'femur', 'tibia'] as const;

export interface Electronics {
  esp32: string;
  pi: string;
  imu: string;
  input: string;
  pullup: string;
  antenna: string;
  /** The servo driver and the 6 V supply of each side, and the 5 V regulator: where the wires end. */
  drivers: Record<'L' | 'R', string>;
  ubecs: Record<'L' | 'R', string>;
  buck: string;
  /** The test pads of the carrier (brief 160), on its supply rails. */
  testPoints: string[];
}

/** Driver channel of a joint: three per leg, in the order of LEGS on each side. */
export const channelOf = (legId: string, segment: (typeof SEGMENTS)[number]): { side: 'L' | 'R'; channel: number } => {
  const side = legId[0] as 'L' | 'R';
  const row = LEGS.filter((l) => l.id[0] === side).findIndex((l) => l.id === legId);
  return { side, channel: row * 3 + SEGMENTS.indexOf(segment) };
};

export function buildElectronics(asm: Assembler, run: Run, body: Body, legs: Leg[]): Electronics {
  const boardTop = TOP + BOARD.lift + BOARD.thickness;
  const id = {} as Record<BoardSite, string>;
  for (const site of Object.keys(ON_BOARD) as BoardSite[]) {
    const { module, name, at: xy, turn } = ON_BOARD[site];
    const gap = Number(PCB_MODULES.find((def) => def.id === module)!.specs.carrier_gap_mm ?? 0);
    const pose = new Matrix4().makeRotationZ((turn * Math.PI) / 180).setPosition(xy[0], xy[1], boardTop + gap);
    // Where it stands is where the PCB has it: the board seats it there once it is placed on the PCB (below).
    id[site] = asm.add(module, body.electronics, name, pose);
  }
  const ubecLeft = asm.fixed(UBEC, body.electronics, 'Servo supply, left legs (6 V)', at([-35, 0, TOP]), `${body.topPlate}.ubec_1`, 'seat');
  const ubecRight = asm.fixed(UBEC, body.electronics, 'Servo supply, right legs (6 V)', at([35, 0, TOP]), `${body.topPlate}.ubec_2`, 'seat');
  const { battery } = body;

  const pin = (text: string): PinRef => ({ partId: text.slice(0, text.indexOf('.')), pinId: text.slice(text.indexOf('.') + 1) });
  const wire = (name: string, ...pins: string[]) => run({ type: 'net.connect', name, pins: pins.map(pin) });
  const servos = (side: 'L' | 'R') => legs.filter((l) => l.id[0] === side).flatMap((l) => SEGMENTS.map((s) => ({ leg: l.id, segment: s, part: l.servos[s] })));
  const { esp32, pi, driverLeft, driverRight, imu, buck, input, pullup } = id;
  const antenna = asm.add('comms.antenna.taoglas-fxp73-ufl', body.electronics, 'Wi-Fi antenna (external flex)', new Matrix4().makeRotationZ(Math.PI / 2).setPosition(-92, 0, boardTop + COVER.post - .1));

  // ── power
  wire('VBAT', `${battery}.+`, `${ubecLeft}.IN+`, `${ubecRight}.IN+`, `${input}.VBAT`, `${buck}.IN+`);
  wire('+6V_LEFT', `${ubecLeft}.OUT+`, ...servos('L').map((s) => `${s.part}.V+`));
  wire('+6V_RIGHT', `${ubecRight}.OUT+`, ...servos('R').map((s) => `${s.part}.V+`));
  wire('+5V', `${buck}.OUT+`, `${esp32}.VIN`, `${pi}.5V`);
  wire('+3V3', `${esp32}.3V3`, `${driverLeft}.VCC`, `${driverRight}.VCC`, `${imu}.VCC`, `${pullup}.1`);
  wire(
    'GND',
    `${battery}.-`, `${ubecLeft}.IN-`, `${ubecLeft}.OUT-`, `${ubecRight}.IN-`, `${ubecRight}.OUT-`,
    `${esp32}.GND`, `${pi}.GND`, `${driverLeft}.GND`, `${driverRight}.GND`, `${imu}.GND`, `${buck}.GND`, `${input}.GND`, `${antenna}.GND`,
    ...legs.flatMap((l) => SEGMENTS.map((s) => `${l.servos[s]}.GND`)),
  );

  // ── signals
  wire('I2C_SDA', `${esp32}.D21`, `${driverLeft}.SDA`, `${driverRight}.SDA`, `${imu}.SDA`);
  wire('I2C_SCL', `${esp32}.D22`, `${driverLeft}.SCL`, `${driverRight}.SCL`, `${imu}.SCL`);
  wire('SERVO_EN', `${esp32}.D25`, `${driverLeft}.OE`, `${driverRight}.OE`, `${pullup}.2`);
  wire('IMU_INT', `${esp32}.D34`, `${imu}.INT`);
  wire('ESP_TO_PI', `${esp32}.TX2`, `${pi}.GPIO15`);
  wire('PI_TO_ESP', `${esp32}.RX2`, `${pi}.GPIO14`);
  wire('WIFI_RF', `${esp32}.ANT`, `${antenna}.RF`);
  for (const side of ['L', 'R'] as const) {
    const driver = side === 'L' ? driverLeft : driverRight;
    for (const s of servos(side)) wire(`${s.leg}_${s.segment.toUpperCase()}`, `${driver}.PWM${channelOf(s.leg, s.segment).channel}`, `${s.part}.SIG`);
  }

  // ── the carrier board: what is soldered or socketed on it, where (its outline, stack and holes: mechanics.ts)
  for (const site of Object.keys(ON_BOARD) as BoardSite[]) {
    const { at: xy, turn } = ON_BOARD[site];
    run({ type: 'pcb.place', partId: id[site], x: xy[0] + BOARD.width / 2, y: BOARD.height / 2 - xy[1], rotation: turn });
  }
  const testPoints = buildH1TestPoints(asm, run, body.electronics);
  // The board in the robot is made again from its PCB: every module and test pad is now seated on it and held there.
  // Each was put where the PCB has it, so none may move — a pose or a placement is wrong otherwise.
  const synced = (run({ type: 'board.sync', boardId: 'PCB1' }).boards as { moved: string[]; elsewhere: string[] }[])[0];
  if (synced.moved.length || synced.elsewhere.length) throw new Error(`Sample build: the board moved ${[...synced.moved, ...synced.elsewhere].join(', ')} when it seated its components — a pose and a PCB placement disagree.`);
  return { esp32, pi, imu, input, pullup, antenna, drivers: { L: driverLeft, R: driverRight }, ubecs: { L: ubecLeft, R: ubecRight }, buck, testPoints };
}
