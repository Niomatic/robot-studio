import { useEffect, useState } from 'react';
import { dispatch } from '@/state/store';
import type { OpenFile } from './FilePane';

const SAVE_DELAY_MS = 450;

/** Local edits of a source file are sent to the server a moment after typing stops, and flushed before anything that needs them. */
function createSaver() {
  let pending: { timer: number; file: OpenFile; content: string } | null = null;
  let sent: string | null = null;
  const flush = () => {
    if (!pending) return;
    const { timer, file, content } = pending;
    window.clearTimeout(timer);
    pending = null;
    sent = content;
    void dispatch({ type: 'firmware.write', partId: file.partId, path: file.path, content });
  };
  return {
    flush,
    edit(file: OpenFile, content: string) {
      if (pending) window.clearTimeout(pending.timer);
      pending = { file, content, timer: window.setTimeout(flush, SAVE_DELAY_MS) };
    },
    /** Called when another file is opened: its text is not an echo of ours. */
    forget() {
      sent = null;
    },
    isPending: () => pending !== null,
    lastSent: () => sent,
  };
}

export type Saver = ReturnType<typeof createSaver>;

/** One saver for the life of a component; what is still waiting is sent when it goes. */
export function useDebouncedSave(): Saver {
  const [saver] = useState(createSaver);
  useEffect(() => () => saver.flush(), [saver]);
  return saver;
}
