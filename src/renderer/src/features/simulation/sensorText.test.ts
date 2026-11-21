import { expect, it } from 'vitest';
import { sensorReadingText } from './sensorText';

it('labels sensor values in model units without confusing angular and linear encoders', () => {
  expect(sensorReadingText({ kind: 'joint_encoder', position: 0.0123, velocity: -0.0123, unit: 'm' })).toEqual(['Position 0.012 m', 'Velocity -0.012 m/s']);
  expect(sensorReadingText({ kind: 'joint_encoder', position: 0, velocity: 1.5, unit: 'rad' })).toEqual(['Position 0 rad', 'Velocity 1.5 rad/s']);
  expect(sensorReadingText({ kind: 'foot_contact', normal_force_N: 0 })).toEqual(['Normal force 0 N']);
});
