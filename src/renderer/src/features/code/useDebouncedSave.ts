import { useEffect, useState } from 'react';
import { dispatch, useApp } from '@/state/store';

export interface OpenFile {
  partId: string;
  path: string;
}

const SAVE_DELAY_MS = 450;
const keyOf = (file: OpenFile) => `${file.partId}/${file.path}`;

/**
 * Local edits of source files are sent to the server a moment after typing stops, each file on
 * its own (several tabs can be waiting), and flushed before anything that needs them.
 */
function createSaver() {
  const pending = new Map<string, { timer: number; projectId: string | undefined; file: OpenFile; content: string }>();
  const sent = new Map<string, { content: string; saved: Promise<boolean> }>();
  let latest: string | null = null;
  const send = (key: string) => {
    const item = pending.get(key);
    if (!item) return;
    window.clearTimeout(item.timer);
    pending.delete(key);
    if (item.projectId !== useApp.getState().project?.id) return;
    latest = item.content;
    const saved = dispatch({ type: 'firmware.write', partId: item.file.partId, path: item.file.path, content: item.content }).then((result) => result !== null);
    sent.set(key, { content: item.content, saved });
  };
  return {
    /** Sends what is waiting: of one file, or of all. */
    flush(file?: OpenFile) {
      for (const key of file ? [keyOf(file)] : [...pending.keys()]) send(key);
    },
    /** A Git review must use the server revision that includes the editor's latest saves. */
    async settle() {
      for (const key of pending.keys()) send(key);
      const writes = [...sent];
      const results = await Promise.all(writes.map(([, { saved }]) => saved));
      for (const [index, [key, write]] of writes.entries()) {
        if (!results[index] && sent.get(key) === write) sent.delete(key);
      }
      return results.every(Boolean);
    },
    edit(file: OpenFile, content: string) {
      const key = keyOf(file);
      const item = pending.get(key);
      if (item) window.clearTimeout(item.timer);
      pending.set(key, { file, content, projectId: useApp.getState().project?.id, timer: window.setTimeout(() => send(key), SAVE_DELAY_MS) });
    },
    /** Called when another file is opened in a one-file editor: its text is not an echo of ours. */
    forget() {
      sent.clear();
      latest = null;
    },
    /** Whether an edit has not reached the server yet — of this file, or of any. */
    isPending: (file?: OpenFile) => (file ? pending.has(keyOf(file)) : pending.size > 0),
    /** The text most recently sent — of this file, or of any (its echo is not a change from elsewhere). */
    lastSent: (file?: OpenFile) => (file ? (sent.get(keyOf(file))?.content ?? null) : latest),
  };
}

export type Saver = ReturnType<typeof createSaver>;

/** One saver for the life of a component; what is still waiting is sent when it goes. */
export function useDebouncedSave(): Saver {
  const [saver] = useState(createSaver);
  useEffect(() => () => saver.flush(), [saver]);
  return saver;
}
