import { useCallback, useEffect, useState } from 'react';
import type { ExtensionConfirm, ExtensionsState, RunState } from '@core/protocol';
import type { Extension } from '@core/types';
import { client } from '@/state/api';
import { request, useApp } from '@/state/store';

/** A button that waits for the person's yes: which one, and what the server says it would start. */
export type Asking = ExtensionConfirm & { id: string; action: string };

export interface Tools {
  /** What is on disk and what may run here; null until the server has answered. */
  state: ExtensionsState | null;
  asking: Asking | null;
  /** Presses a button of an extension. The first press of an extension asks instead of starting. */
  press(id: string, action: string): Promise<void>;
  /** The person's answer to `asking`. */
  answer(allow: boolean): void;
  remove(extension: Extension): Promise<void>;
  reveal(id: string): void;
}

/** The project's extensions as the window works with them (brief 133): what the server knows of their files, pressing their buttons, taking one away. */
export function useExtensions(): Tools {
  const extensions = useApp((s) => s.project?.extensions);
  const toast = useApp((s) => s.toast);
  const [state, setState] = useState<ExtensionsState | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const refresh = useCallback(async () => setState(await request<ExtensionsState>('extension.state')), []);

  // What is on disk can change whenever the project's list of them does.
  useEffect(() => {
    void refresh();
  }, [refresh, extensions]);

  // The console may already hold a job from before this place was opened.
  useEffect(() => {
    void client.call<RunState & { text: string }>('run.state').then(({ text, ...run }) => useApp.setState({ run, runText: text }), () => undefined);
  }, []);

  const press = async (id: string, action: string, allow = false) => {
    const answer = await request<RunState | ExtensionConfirm | { opened: string }>('extension.run', { id, action, allow });
    if (!answer) return;
    if ('confirm' in answer) return setAsking({ ...answer, id, action });
    if ('opened' in answer) toast('info', `Opened ${answer.opened}`);
    if (allow) void refresh();
  };

  return {
    state,
    asking,
    press: (id, action) => press(id, action),
    answer: (allow) => {
      const what = asking;
      setAsking(null);
      if (allow && what) void press(what.id, what.action, true);
    },
    remove: async (extension) => {
      const out = await request<{ folder: string }>('extension.remove', { id: extension.id });
      if (out) toast('info', `${extension.title} was taken out of the project. Its files are still in ${out.folder} — Undo brings it back.`);
    },
    reveal: (id) => void request('extension.reveal', { id }),
  };
}
