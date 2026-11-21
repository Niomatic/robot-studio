import { normalizeActuator, type ActuatorProfile } from '@core/actuators';

export const MODE_NAME: Record<ActuatorProfile['mode'], string> = { position: 'Position', velocity: 'Velocity', torque: 'Torque' };
export const SOURCE_NAME: Record<ActuatorProfile['source']['kind'], string> = { assumed: 'Assumed', datasheet: 'Datasheet', identified: 'Identified from a recording' };

export const FIELDS = [
  { key: 'stall_Nm', label: 'Stall torque', unit: 'N·m' },
  { key: 'no_load_rad_s', label: 'No-load output speed', unit: 'rad/s' },
  { key: 'reducer_ratio', label: 'Reducer ratio', unit: '' },
  { key: 'rotor_inertia_kg_m2', label: 'Rotor inertia', unit: 'kg·m²' },
  { key: 'delay_s', label: 'Command delay', unit: 's' },
  { key: 'kp', label: 'Position gain', unit: 'N·m/rad', optional: true },
  { key: 'kd', label: 'Velocity gain', unit: 'N·m·s/rad', optional: true },
] as const;

type Field = (typeof FIELDS)[number]['key'];
export interface ActuatorDraft {
  mode: ActuatorProfile['mode'];
  source: ActuatorProfile['source'];
  values: Record<Field, string>;
}

export const actuatorDraft = (profile: ActuatorProfile | null): ActuatorDraft => ({
  mode: profile?.mode ?? 'position',
  source: profile?.source ?? { kind: 'assumed', reference: '' },
  values: Object.fromEntries(FIELDS.map(({ key }) => [key, profile?.[key]?.toString() ?? ''])) as Record<Field, string>,
});

export function fieldsForMode(mode: ActuatorProfile['mode']) {
  return FIELDS.filter(({ key }) => key === 'kp' ? mode === 'position' : key !== 'kd' || mode !== 'torque');
}

export function draftProfile(draft: ActuatorDraft): ActuatorProfile {
  const entries = fieldsForMode(draft.mode).flatMap((field) => {
    const text = draft.values[field.key].trim();
    if (!text && 'optional' in field) return [];
    if (!text) throw new Error(`Enter the ${field.label.toLowerCase()}.`);
    return [[field.key, Number(text)]];
  });
  return normalizeActuator({ mode: draft.mode, ...Object.fromEntries(entries), source: draft.source });
}
