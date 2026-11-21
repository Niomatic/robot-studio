import { create } from 'zustand';
import type { DesignDraft } from './designDraft';
import type { Feature } from '@core/solid';

interface DraftStack<T> {
  current: T | null;
  past: (T | null)[];
  future: (T | null)[];
  blocked: boolean;
}

/** Local edits are immutable snapshots. Undoing the very first part edit restores the saved definition. */
export function draftHistory<T>() {
  const useHistory = create<DraftStack<T>>(() => ({ current: null, past: [], future: [], blocked: false }));
  const reset = (current: T | null) => useHistory.setState({ current, past: [], future: [], blocked: false });
  const set = (current: T) => useHistory.setState((s) => ({ current, past: [...s.past.slice(-127), s.current], future: [] }));
  function step(action: 'undo' | 'redo') {
    useHistory.setState((s) => {
      const stack = action === 'undo' ? s.past : s.future;
      if (s.blocked || !stack.length) return s;
      const current = stack[stack.length - 1];
      return action === 'undo'
        ? { current, past: stack.slice(0, -1), future: [...s.future, s.current] }
        : { current, past: [...s.past, s.current], future: stack.slice(0, -1) };
    });
  }
  return { useHistory, reset, set, step };
}

export const partEdits = draftHistory<DesignDraft>();
export const previewEdits = draftHistory<Feature>();
export const finishEdits = draftHistory<{ op: 'fillet' | 'chamfer'; size: number; selected: 'all' | 'existing' | number | null }>();
