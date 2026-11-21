import { draftHistory } from '../draftHistory';
import type { WizardFeature, WizardPosition } from './types';

export interface MachiningDraft {
  value: WizardFeature;
  positions: WizardPosition[];
}

/** The part window owns this draft until Apply. A pick and its inferred shaft size undo together. */
const history = draftHistory<MachiningDraft>();
export const { useHistory: useWizardHistory, reset: resetWizardHistory, step: stepWizardHistory } = history;

export function updateWizard(patch: Partial<MachiningDraft>, continuingDrag = false) {
  const { current } = useWizardHistory.getState();
  if (!current) return;
  const next = { ...current, ...patch };
  if (continuingDrag) useWizardHistory.setState({ current: next });
  else history.set(next);
}
