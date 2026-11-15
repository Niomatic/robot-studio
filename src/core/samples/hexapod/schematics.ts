import type { Run } from './assembler';
import type { Electronics } from './electronics';
import { ESP32_DEVKIT_PICTURE, PI_ZERO_2W_PICTURE } from './pictures';

/** Functional drawing pages of the same carrier PCB; no parts or connections are copied. */
export function buildSchematics(run: Run, parts: Electronics): void {
  const boardId = 'PCB1';
  run({ type: 'board.update', id: boardId, patch: { name: 'Controller carrier' } });
  run({ type: 'schematic.sheet.update', boardId, id: 'SCH1', patch: { name: 'Control & vision' } });
  const drivers = String(run({ type: 'schematic.sheet.create', boardId, name: 'Servo interfaces' }).sheetId);
  const power = String(run({ type: 'schematic.sheet.create', boardId, name: 'Power input' }).sheetId);
  run({ type: 'schematic.sheet.assign', boardId, sheetId: 'SCH1', partIds: [parts.esp32, parts.pi, parts.imu] });
  run({ type: 'schematic.sheet.assign', boardId, sheetId: drivers, partIds: [parts.drivers.L, parts.drivers.R, parts.pullup] });
  run({ type: 'schematic.sheet.assign', boardId, sheetId: power, partIds: [parts.buck, parts.input] });
  // The two computers carry a picture, so a reader of the sheet knows them at a glance (brief 114).
  run({ type: 'schematic.appearance.set', target: { kind: 'part', id: parts.esp32 }, appearance: { imageDataUrl: ESP32_DEVKIT_PICTURE } });
  run({ type: 'schematic.appearance.set', target: { kind: 'part', id: parts.pi }, appearance: { imageDataUrl: PI_ZERO_2W_PICTURE } });
  for (const sheetId of ['SCH1', drivers, power]) run({ type: 'schematic.arrange', boardId, sheetId });
}
