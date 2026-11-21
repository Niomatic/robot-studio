import { holePresetSizes, resolveHolePreset, type HolePreset, type StandardHoleKind } from '@core/holeStandards';
import type { HoleFeature } from './types';

export function applyHolePreset(value: HoleFeature, preset: HolePreset): HoleFeature {
  const resolved = resolveHolePreset(preset);
  let profile = resolved.profile;
  if (profile?.type === 'tapped' && value.profile?.type === 'tapped') {
    profile = { ...profile, depth: value.profile.depth, representation: value.profile.representation ?? 'tap-drill' };
  }
  return { ...value, preset, diameter: resolved.diameter, profile };
}

/** Keep the screw size when changing tooling if that size has a published seat. */
export function changePresetKind(value: HoleFeature, kind: StandardHoleKind): HoleFeature {
  const sizes = holePresetSizes(kind);
  const oldSize = value.preset?.size ?? (value.profile?.type === 'tapped' ? value.profile.thread : 'M3');
  const size = [oldSize, oldSize.split('x')[0], 'M3'].find((s) => sizes.includes(s)) ?? sizes[0];
  return applyHolePreset(value, { kind, size, ...(kind === 'clearance' ? { fit: value.preset?.fit ?? 'medium' } : {}) });
}
