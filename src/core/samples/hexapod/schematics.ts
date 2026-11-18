import { partSymbolLayout } from '../../schematic';
import type { ModuleLookup, Project, Vec2 } from '../../types';
import type { Run } from './assembler';
import type { Electronics } from './electronics';
import { CARRIER_PICTURE, ESP32_DEVKIT_PICTURE, FLEX_ANTENNA_PICTURE, IMU_PICTURE, PI_ZERO_2W_PICTURE, REGULATOR_5V_PICTURE, SERVO_DRIVER_PICTURE, SERVO_UBEC_PICTURE, TERMINAL_PICTURE } from './pictures';

type Look = () => { project: Project; lookup: ModuleLookup };

/**
 * Functional drawing pages of the same carrier PCB; no parts or connections are copied. The sheet is
 * drawn the way an agent should draw one (brief 114): every board and module carries its picture, and
 * the page with the computers is placed and wired by hand.
 */
export function buildSchematics(run: Run, parts: Electronics, look: Look): void {
  const boardId = 'PCB1';
  run({ type: 'board.update', id: boardId, patch: { name: 'Controller carrier' } });
  run({ type: 'schematic.sheet.update', boardId, id: 'SCH1', patch: { name: 'Control & vision' } });
  const drivers = String(run({ type: 'schematic.sheet.create', boardId, name: 'Servo interfaces' }).sheetId);
  const power = String(run({ type: 'schematic.sheet.create', boardId, name: 'Power input' }).sheetId);
  run({ type: 'schematic.sheet.assign', boardId, sheetId: 'SCH1', partIds: [parts.esp32, parts.pi, parts.imu] });
  run({ type: 'schematic.sheet.assign', boardId, sheetId: drivers, partIds: [parts.drivers.L, parts.drivers.R, parts.pullup] });
  run({ type: 'schematic.sheet.assign', boardId, sheetId: power, partIds: [parts.buck, parts.input, ...parts.testPoints] });

  // A picture for the board and for every unit, so a reader of a sheet knows each at a glance.
  run({ type: 'schematic.appearance.set', target: { kind: 'board', id: boardId }, appearance: { imageDataUrl: CARRIER_PICTURE } });
  const pictures: [string, string][] = [
    [parts.esp32, ESP32_DEVKIT_PICTURE], [parts.pi, PI_ZERO_2W_PICTURE], [parts.imu, IMU_PICTURE],
    [parts.drivers.L, SERVO_DRIVER_PICTURE], [parts.drivers.R, SERVO_DRIVER_PICTURE],
    [parts.buck, REGULATOR_5V_PICTURE], [parts.input, TERMINAL_PICTURE],
    [parts.ubecs.L, SERVO_UBEC_PICTURE], [parts.ubecs.R, SERVO_UBEC_PICTURE], [parts.antenna, FLEX_ANTENNA_PICTURE],
  ];
  for (const [id, imageDataUrl] of pictures) run({ type: 'schematic.appearance.set', target: { kind: 'part', id }, appearance: { imageDataUrl } });

  for (const sheetId of [drivers, power]) run({ type: 'schematic.arrange', boardId, sheetId });
  drawControlSheet(run, parts, look);
}

/**
 * Control & vision, by hand: the ESP32 on the left, the Pi to its right with its UART pin level with the
 * ESP32's, the IMU under the ESP32. The UART pair crosses once on its way to the far side of the Pi, and the
 * crossing hops; I²C and the supplies go to other pages, so they are labels.
 */
function drawControlSheet(run: Run, parts: Electronics, look: Look): void {
  const layout = (id: string) => {
    const { project, lookup } = look();
    return partSymbolLayout(project, lookup, project.parts.find((part) => part.id === id)!)!;
  };
  const place = (id: string, x: number, y: number) => run({ type: 'part.update', id, patch: { schematic: { x, y } } });
  const grid = (v: number) => Math.ceil(v / 20) * 20;
  const [esp, pi, imu] = [layout(parts.esp32), layout(parts.pi), layout(parts.imu)];
  const ESP = { x: 80, y: 40 };
  // The Pi stands a fixed gap right of the ESP32's box, room for the labels of both, whatever its width.
  const PI = { x: ESP.x + esp.width + 260, y: ESP.y + esp.byId.RX2.y - pi.byId.GPIO14.y };
  const IMU = { x: ESP.x, y: grid(ESP.y + esp.bounds.y1 + 40) };
  place(parts.esp32, ESP.x, ESP.y);
  place(parts.pi, PI.x, PI.y);
  place(parts.imu, IMU.x, IMU.y);
  const at = (base: { x: number; y: number }, l: typeof esp, pin: string) => ({ x: base.x + l.byId[pin].x, y: base.y + l.byId[pin].y });
  const [tx2, d34] = [at(ESP, esp, 'TX2'), at(ESP, esp, 'D34')];
  const [gpio15, int] = [at(PI, pi, 'GPIO15'), at(IMU, imu, 'INT')];
  // A lane clear of the ESP32's pin labels and of the Pi's, under the Pi's caption, and right of its labels.
  const lane = tx2.x + 120, under = grid(PI.y + pi.bounds.y1 + 20), right = gpio15.x + 60, left = d34.x - 160;
  const pin = (id: string, name: string) => ({ partId: id, pinId: name });
  const draw = (net: string, from: [string, string], to: [string, string], via: Vec2[]) =>
    run({ type: 'schematic.wires.set', net, wires: [{ from: pin(...from), to: pin(...to), via }] });
  draw('PI_TO_ESP', [parts.esp32, 'RX2'], [parts.pi, 'GPIO14'], []);
  draw('ESP_TO_PI', [parts.esp32, 'TX2'], [parts.pi, 'GPIO15'], [[lane, tx2.y], [lane, under], [right, under], [right, gpio15.y]]);
  draw('IMU_INT', [parts.esp32, 'D34'], [parts.imu, 'INT'], [[left, d34.y], [left, int.y]]);
}
