import { useEffect } from 'react';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import type { Saver } from '../useDebouncedSave';
import { useCode } from '../ide/codeStore';
import { attachDiagnostics } from './diagnostics';
import { isGenerated, pruneModels, refOfUri, sourceOf, textOf } from './sources';

/**
 * Keeps every source model of the open project in step with it while the Code place is shown:
 * the person's typing is saved (file by file), what changed elsewhere — an agent, undo, the
 * wiring behind a pin map — comes into the model as an edit (its cursor and undo history stay),
 * and clangd's messages follow each C++ model.
 */
export function useSourceModels(saver: Saver): void {
  useEffect(() => {
    const attached = new Map<monaco.editor.ITextModel, () => void>();
    let remote = false;

    const attach = (model: monaco.editor.ITextModel) => {
      const ref = refOfUri(model.uri);
      if (!ref || attached.has(model) || !sourceOf(model)) return;
      const changes = model.onDidChangeContent(() => {
        if (remote) return;
        const project = useApp.getState().project;
        if (!project || isGenerated(project, ref)) return;
        saver.edit(ref, model.getValue());
        useCode.getState().noteEdit();
      });
      const diagnostics = attachDiagnostics(model);
      attached.set(model, () => { changes.dispose(); diagnostics(); });
    };

    /** The project changed: each model takes the new text, unless the person's own edit of it is still on its way. */
    const sync = () => {
      const project = useApp.getState().project;
      pruneModels(project);
      for (const [model, detach] of attached) if (model.isDisposed()) { detach(); attached.delete(model); }
      if (!project) return;
      for (const model of monaco.editor.getModels()) {
        const ref = refOfUri(model.uri);
        if (!ref) continue;
        attach(model);
        const text = textOf(project, ref);
        if (text === null || model.getValue() === text || saver.isPending(ref) || text === saver.lastSent(ref)) continue;
        remote = true;
        try {
          model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
        } finally {
          remote = false;
        }
      }
      const s = useCode.getState();
      const gone = s.tabs.filter((t) => textOf(project, t) === null);
      for (const t of gone) s.closeTab(t);
    };

    // A model is announced before ensureModel ties it to its file: attach once that is done.
    const created = monaco.editor.onDidCreateModel((model) => queueMicrotask(() => attach(model)));
    const unsubscribe = useApp.subscribe((next, prev) => { if (next.project !== prev.project || next.catalog !== prev.catalog) sync(); });
    sync();
    return () => {
      saver.flush();
      created.dispose();
      unsubscribe();
      for (const detach of attached.values()) detach();
    };
  }, [saver]);
}
