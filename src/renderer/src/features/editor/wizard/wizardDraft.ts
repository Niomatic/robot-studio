import { parseThread } from '@core/drawing/thread';
import { holePresetSizes } from '@core/holeStandards';
import type { Bounds, Vec3 } from '@core/types';
import type { HoleKind } from '../HoleEditor';
import { applyHolePreset } from './presets';
import type { WizardFeature, WizardPosition } from './types';

export interface WizardStart {
  initial: WizardFeature;
  editing: number | null;
  sourceKey: string;
}

/** Seed the coordinate fields; a new operation gets its first entry from a surface pick or explicit numeric placement. */
export function startMachining(kind: HoleKind | 'Wizard' | 'Die', bounds: Bounds): WizardFeature {
  const [x, y, z] = bounds.max;
  const at: Vec3 = [(x + bounds.min[0]) / 2, (y + bounds.min[1]) / 2, z];
  const axis: Vec3 = [0, 0, -1];
  if (kind === 'Die') {
    const span = x - bounds.min[0];
    const size = holePresetSizes('clearance').find((s) => Math.abs(parseThread(s).nominal - span) <= 0.005 && Math.abs(span - (y - bounds.min[1])) <= 0.005);
    return { op: 'externalThread', thread: size ?? 'M6', at, axis, length: Math.max(0.1, Math.min(8, z - bounds.min[2])), representation: 'cosmetic' };
  }
  const hole = { op: 'hole', diameter: 3, at, axis, entry: 'face' } as const;
  if (kind === 'Drilled') return hole;
  const presetKind = kind === 'Counterbore' ? 'counterbore' : kind === 'Countersink' ? 'countersink' : kind === 'Tapped' ? 'tapped' : 'clearance';
  return applyHolePreset(hole, { kind: presetKind, size: 'M3', ...(presetKind === 'clearance' ? { fit: 'medium' } : {}) });
}

export function wizardPositions(value: WizardFeature): WizardPosition[] {
  const first = { at: value.at, axis: value.axis ?? [0, 0, -1] as Vec3 };
  return [first, ...(value.op === 'hole' ? value.positions ?? [] : []).map((p) => ({ at: p.at, axis: p.axis ?? first.axis }))];
}

export function positionWizard(value: WizardFeature, positions: WizardPosition[]): WizardFeature {
  const [first, ...extra] = positions;
  if (!first) throw new Error('Add a position on the part.');
  return value.op === 'externalThread' ? { ...value, ...first } : { ...value, ...first, positions: extra.length ? extra : undefined };
}
