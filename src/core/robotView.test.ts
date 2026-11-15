import { describe, expect, it } from 'vitest';
import { DEFAULT_ROBOT_VIEW, robotView } from './robotView';

describe('how the robot is drawn', () => {
  it('takes what a patch validly says and keeps the rest', () => {
    expect(robotView(DEFAULT_ROBOT_VIEW, { display: 'wireframe' })).toEqual({ projection: 'perspective', display: 'wireframe' });
    expect(robotView({ projection: 'isometric', display: 'realistic' }, { projection: 'perspective' })).toEqual({ projection: 'perspective', display: 'realistic' });
  });

  it('ignores what is not a projection or a display — a saved file or an agent may say anything', () => {
    expect(robotView(DEFAULT_ROBOT_VIEW, { projection: 'top', display: 7, extra: true })).toBe(DEFAULT_ROBOT_VIEW);
    expect(robotView(DEFAULT_ROBOT_VIEW, undefined)).toBe(DEFAULT_ROBOT_VIEW);
    expect(robotView(DEFAULT_ROBOT_VIEW, 'realistic')).toBe(DEFAULT_ROBOT_VIEW);
  });
});
