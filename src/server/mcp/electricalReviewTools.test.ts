import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerElectricalReviewTools } from './electricalReviewTools';

it('reviews the design electrically through MCP: its rails with their voltages, and what its rules find (brief 196, B)', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-review-tools-')));
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  registerElectricalReviewTools(tool, { store } as McpContext);
  const call = (args: Record<string, unknown> = {}) => handlers.get('review_electrical')!(args) as Record<string, any>;
  // An ESP32 and an IMU on I²C, no pull-ups: the IMU is a bought module, which may carry its own — a note, not a fault.
  store.dispatch({ type: 'schematic.write', boardId: 'PCB1', parts: [{ module: 'controller.esp32-devkit-v1', key: 'MCU' }, { module: 'sensor.imu.mpu6050', key: 'IMU' }], nets: [{ name: 'I2C_SDA', pins: ['MCU.D21', 'IMU.SDA'] }, { name: '+3V3', pins: ['MCU.3V3', 'IMU.VCC'] }, { name: 'GND', pins: ['MCU.GND', 'IMU.GND'] }] }, 'test');
  const review = call();
  expect(review.rails).toEqual([expect.objectContaining({ net: '+3V3', volts: 3.3, from: 'source', sources: [expect.objectContaining({ pin: 'U1.3V3' })] })]);
  expect(review.issues).toEqual([expect.objectContaining({ rule: 'i2c.pullup', severity: 'info', nets: ['I2C_SDA'] })]);
  expect(call({ rule: 'supply.range' }).issues).toEqual([]);
  expect(() => call({ rule: 'nothing' })).toThrow(/No rule nothing/);
});
