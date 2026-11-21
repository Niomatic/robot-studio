import type { Feature } from '@core/solid';
import type { Vec3 } from '@core/types';

export type HoleFeature = Extract<Feature, { op: 'hole' }>;
export type ShaftThread = Extract<Feature, { op: 'externalThread' }>;
export type WizardFeature = HoleFeature | ShaftThread;
export interface WizardPosition {
  at: Vec3;
  /** Direction from the entry face into the part. */
  axis: Vec3;
}

export interface WizardPanelProps {
  value: WizardFeature;
  onChange(value: WizardFeature): void;
  positions: WizardPosition[];
  onPositionsChange(positions: WizardPosition[]): void;
  activePosition: number;
  onSelectPosition(index: number): void;
  picking: boolean;
  onPick(mode: 'add' | 'replace'): void;
  onCancelPick(): void;
  resultView: boolean;
  onResultView(value: boolean): void;
  onApply(): void;
  onCancel(): void;
  canApply: boolean;
  error?: string | null;
  busy?: boolean;
  validating?: boolean;
}
