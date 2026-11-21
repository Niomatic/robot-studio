import { MAX_BASE_SPEED_M_S, MAX_BASE_YAW_RAD_S, type BaseVelocity, type DriveBase } from '@core/drivebase';

export const BASE_NAME: Record<DriveBase['kind'], string> = {
  differential: 'Differential',
  mecanum: 'Mecanum',
  steered: 'Steered',
};

const FORWARD = { code: 'KeyW', cap: 'W', label: 'Forward' };
const AIM = [
  { code: 'KeyA', cap: 'A', label: 'Turn left' },
  { code: 'KeyS', cap: 'S', label: 'Reverse' },
  { code: 'KeyD', cap: 'D', label: 'Turn right' },
];

export function baseKeys(kind: DriveBase['kind']) {
  return kind === 'mecanum'
    ? [[{ code: 'KeyQ', cap: 'Q', label: 'Slide left' }, FORWARD, { code: 'KeyE', cap: 'E', label: 'Slide right' }], AIM]
    : [[FORWARD], AIM];
}

const limit = (value: string, max: number): number => Math.max(0, Math.min(max, Number(value) || 0));

/** Diagonal translation keeps the same speed as either axis by itself. */
export function baseCommand(kind: DriveBase['kind'], held: ReadonlySet<string>, speed: string, turn: string): BaseVelocity | undefined {
  const axis = (positive: string, negative: string) => Number(held.has(positive)) - Number(held.has(negative));
  const forward = axis('KeyW', 'KeyS');
  const left = kind === 'mecanum' ? axis('KeyQ', 'KeyE') : 0;
  const linear = limit(speed, MAX_BASE_SPEED_M_S) / (Math.hypot(forward, left) || 1);
  const forward_m_s = forward * linear;
  if (kind === 'steered' && !forward_m_s) return undefined;
  const left_m_s = left * linear;
  const yaw_rad_s = axis('KeyA', 'KeyD') * limit(turn, MAX_BASE_YAW_RAD_S);
  return forward_m_s || left_m_s || yaw_rad_s ? { forward_m_s, left_m_s, yaw_rad_s } : undefined;
}
