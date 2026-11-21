import { describe, expect, it } from 'vitest';
import { actuatorDraft, draftProfile } from './actuatorFields';

const input = () => actuatorDraft({
  mode: 'position', stall_Nm: 2, no_load_rad_s: 5, reducer_ratio: 10, rotor_inertia_kg_m2: 1e-6,
  delay_s: 0.02, kp: 5, kd: 0.2, source: { kind: 'assumed', reference: 'Simulation fixture' },
});

describe('actuator editor draft', () => {
  it('retains typed units and strips gains that do not apply to the selected mode', () => {
    const draft = input();
    expect(draftProfile(draft)).toMatchObject({ kp: 5, kd: 0.2, rotor_inertia_kg_m2: 1e-6 });
    expect(draftProfile({ ...draft, mode: 'velocity' })).not.toHaveProperty('kp');
    expect(draftProfile({ ...draft, mode: 'torque' })).not.toHaveProperty('kd');
  });

  it('refuses unknown required numbers and unlabelled sources', () => {
    const draft = input();
    expect(() => draftProfile({ ...draft, values: { ...draft.values, delay_s: '' } })).toThrow('Enter the command delay');
    expect(() => draftProfile({ ...draft, source: { kind: 'assumed', reference: '' } })).toThrow(/source/);
  });
});
