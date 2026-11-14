import type { Run } from './assembler';
import type { Electronics } from './electronics';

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
  for (const sheetId of ['SCH1', drivers, power]) run({ type: 'schematic.arrange', boardId, sheetId });
}
