import { afterEach, expect, it, vi } from 'vitest';
import { canUndoProfile, resetProfile, runEditorHistory, updateProfile, useSketchHistory, type ProfileSession } from './profileHistory';
import { resetWizardHistory, updateWizard, useWizardHistory } from './wizard/wizardHistory';
import type { Vec3 } from '@core/types';
import type { ShaftThread } from './wizard/types';
import { partEdits, finishEdits } from './draftHistory';
import type { ModuleDef } from '@core/types';

const start: ProfileSession = { sourceKey: 'new', stage: 'drawing', plane: 'XY', owner: null, points: [], value: null, tool: 'polygon' };
const current = () => useSketchHistory.getState().session;
afterEach(() => resetProfile(null));

it('undoes a finished operation within the unsaved part, including the edit back to an empty draft', () => {
  const project = vi.fn();
  const source: ModuleDef = { id: 'plate', name: 'Plate', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [] } };
  const draft = { source, module: { ...source, name: 'Plate 2' } };
  partEdits.set(draft);
  try {
    finishEdits.reset({ op: 'fillet', selected: null, size: 1 });
    runEditorHistory('undo', project);
    expect(partEdits.useHistory.getState().current).toBe(draft);
    finishEdits.set({ op: 'fillet', selected: 2, size: 1 });
    runEditorHistory('undo', project);
    expect(finishEdits.useHistory.getState().current?.selected).toBeNull();
    finishEdits.reset(null);
    runEditorHistory('undo', project);
    expect(partEdits.useHistory.getState().current).toBeNull();
    runEditorHistory('undo', project);
    runEditorHistory('redo', project);
    expect(partEdits.useHistory.getState().current).toBe(draft);
    expect(project).not.toHaveBeenCalled();
  } finally { partEdits.reset(null); finishEdits.reset(null); }
});

it('undoes a machining position and its inferred dimensions together before the project history', () => {
  const projectAction = vi.fn();
  const at: Vec3 = [0, 0, 8], axis: Vec3 = [0, 0, -1];
  const draft: ShaftThread = { op: 'externalThread', thread: 'M6', length: 8, at, axis };
  resetWizardHistory({ value: draft, positions: [] });
  try {
    runEditorHistory('undo', projectAction);
    updateWizard({ value: { ...draft, thread: 'M4', length: 5 }, positions: [{ at: [4, 0, 5], axis }] });
    runEditorHistory('undo', projectAction);
    expect(useWizardHistory.getState().current).toMatchObject({ value: { thread: 'M6', length: 8 }, positions: [] });
    runEditorHistory('redo', projectAction);
    expect(useWizardHistory.getState().current).toMatchObject({ value: { thread: 'M4', length: 5 }, positions: [{ at: [4, 0, 5] }] });
    expect(projectAction).not.toHaveBeenCalled();
  } finally { resetWizardHistory(null); }
  runEditorHistory('undo', projectAction);
  expect(projectAction).toHaveBeenCalledOnce();
});

it('keeps vertex, closed profile and dimension undo/redo within the active window', () => {
  resetProfile(start);
  const project = vi.fn();
  const undo = () => runEditorHistory('undo', project);
  const redo = () => runEditorHistory('redo', project);
  undo(); redo();
  updateProfile({ points: [[0, 0]] });
  updateProfile({ points: [[0, 0], [8, 0]] });
  undo(); expect(current()?.points).toEqual([[0, 0]]);
  redo(); expect(current()?.points).toEqual([[0, 0], [8, 0]]);
  updateProfile({ points: [[0, 0], [8, 0], [8, 10]] });
  updateProfile({ value: { type: 'polygon', points: current()!.points }, tool: null, points: [] });
  undo(); expect(current()).toMatchObject({ value: null, tool: 'polygon', points: [[0, 0], [8, 0], [8, 10]] });
  redo(); expect(current()).toMatchObject({ value: { type: 'polygon' }, tool: null, points: [] });
  updateProfile({ value: { type: 'polygon', points: [[0, 0], [16, 0], [8, 10]] } });
  undo(); expect(current()?.value).toMatchObject({ points: [[0, 0], [8, 0], [8, 10]] });
  redo(); expect(current()?.value).toMatchObject({ points: [[0, 0], [16, 0], [8, 10]] });
  updateProfile({ stage: 'ready' });
  expect(canUndoProfile(useSketchHistory.getState())).toBe(false);
  undo(); redo();
  expect(project).not.toHaveBeenCalled();
  resetProfile(null);
  undo(); expect(project).toHaveBeenCalledOnce();
});

it('restores plane and vertices together and drops the old redo branch on a new edit', () => {
  resetProfile(start);
  updateProfile({ points: [[3, 7]] });
  updateProfile({ plane: 'XZ' });
  expect(current()?.points).toEqual([]);
  runEditorHistory('undo', vi.fn());
  expect(current()).toMatchObject({ plane: 'XY', points: [[3, 7]] });
  updateProfile({ points: [[3, 7], [11, 5]] });
  runEditorHistory('redo', vi.fn());
  expect(current()).toMatchObject({ plane: 'XY', points: [[3, 7], [11, 5]] });
});
