import { describe, expect, it } from 'vitest';
import { MAX_BASE_SPEED_M_S, MAX_BASE_YAW_RAD_S } from '@core/drivebase';
import { baseCommand } from './driveBaseControls';

describe('drive base controls', () => {
  it('bounds translation and turning, including diagonal mecanum travel', () => {
    const command = baseCommand('mecanum', new Set(['KeyW', 'KeyQ', 'KeyD']), '100', '100')!;
    expect(command.forward_m_s).toBeCloseTo(MAX_BASE_SPEED_M_S / Math.SQRT2);
    expect(command.left_m_s).toBeCloseTo(command.forward_m_s);
    expect(command.yaw_rad_s).toBe(-MAX_BASE_YAW_RAD_S);
  });

  it('clears when keys are released or cancel each other and keeps fixed wheels from strafing', () => {
    expect(baseCommand('differential', new Set(['KeyW', 'KeyS', 'KeyQ']), '0.2', '0.6')).toBeUndefined();
    expect(baseCommand('steered', new Set(), '0.2', '0.6')).toBeUndefined();
    expect(baseCommand('steered', new Set(['KeyA']), '0.2', '0.6')).toBeUndefined();
    expect(baseCommand('steered', new Set(['KeyA', 'KeyW']), '0', '0.6')).toBeUndefined();
    expect(baseCommand('steered', new Set(['KeyS', 'KeyA']), '0.2', '0.6')).toEqual({ forward_m_s: -0.2, left_m_s: 0, yaw_rad_s: 0.6 });
  });
});
