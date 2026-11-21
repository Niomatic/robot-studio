import { create } from 'zustand';
import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import type { ProfileOperation } from './profileFeature';
import { stepWizardHistory, useWizardHistory } from './wizard/wizardHistory';
import { partEdits, finishEdits, previewEdits } from './draftHistory';

export interface ProfileSession {
  stage: 'drawing' | 'ready';
  plane: PlaneName;
  value: Sketch | null;
  points: Vec2[];
  tool: Sketch['type'] | null;
  sourceKey: string;
  owner: number | null;
  intent?: ProfileOperation;
  previous?: { plane: PlaneName; value: Sketch };
}

interface ProfileHistory {
  session: ProfileSession | null;
  past: ProfileSession[];
  future: ProfileSession[];
}

// One renderer owns one drawing window. Nothing in this stack is a project edit.
export const useSketchHistory = create<ProfileHistory>(() => ({ session: null, past: [], future: [] }));
const retain = (stack: ProfileSession[], entry: ProfileSession) => [...stack.slice(-127), entry];
export const resetProfile = (session: ProfileSession | null) => useSketchHistory.setState({ session, past: [], future: [] });
export const canUndoProfile = (s: ProfileHistory) => s.session?.stage === 'drawing' && (s.past.length > 0 || s.session.points.length > 0);
export const canRedoProfile = (s: ProfileHistory) => s.session?.stage === 'drawing' && s.future.length > 0;

export function updateProfile(patch: Partial<ProfileSession>) {
  useSketchHistory.setState((s) => {
    const current = s.session;
    if (!current) return s;
    const next = { ...current, ...patch };
    if (!patch.points && (current.tool !== next.tool || current.plane !== next.plane)) next.points = [];
    const changedPoints = next.points !== current.points && (next.points.length > 0 || current.points.length > 0);
    const record = current.stage === 'drawing' && (next.value !== current.value || next.plane !== current.plane || changedPoints);
    return record ? { session: next, past: retain(s.past, current), future: [] } : { session: next };
  });
}

export function stepProfileHistory(action: 'undo' | 'redo') {
  useSketchHistory.setState((s) => {
    const current = s.session;
    if (current?.stage !== 'drawing') return s;
    if (action === 'redo') {
      const next = s.future.at(-1);
      return next ? { session: next, past: retain(s.past, current), future: s.future.slice(0, -1) } : s;
    }
    // Even a polyline longer than the bounded snapshot history can shed its first vertices.
    const previous = s.past.at(-1) ?? (current.points.length ? { ...current, points: current.points.slice(0, -1) } : null);
    return previous ? { session: previous, past: s.past.slice(0, -1), future: retain(s.future, current) } : s;
  });
}

/** An active modeling session owns the command even when its local stack is empty. */
export function runEditorHistory(action: 'undo' | 'redo', projectAction: () => unknown) {
  if (partEdits.useHistory.getState().blocked) return;
  if (previewEdits.useHistory.getState().current) previewEdits.step(action);
  else if (useSketchHistory.getState().session) stepProfileHistory(action);
  else if (useWizardHistory.getState().current) stepWizardHistory(action);
  else if (finishEdits.useHistory.getState().current) finishEdits.step(action);
  else {
    const { current, future } = partEdits.useHistory.getState();
    if (current || future.length) partEdits.step(action);
    else void projectAction();
  }
}
