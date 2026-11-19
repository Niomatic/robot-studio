import { MessageSquarePlus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useApp } from '@/state/store';
import { useAnnotate } from './annotateStore';
import { AnnotationTray } from './AnnotationTray';
import './annotate.css';

/**
 * The purple button of the notes for the agent (brief 204): the same in every place, set where each place has room for it — in
 * its own bar, or floating in a corner where it has none (`floating`). It switches the mode in which a click writes a note on
 * what it picks, says how many notes wait for the agent, and carries the queue beside it.
 */
export function AnnotateButton({ floating = false }: { floating?: boolean }) {
  const mode = useAnnotate((s) => s.mode), setMode = useAnnotate((s) => s.setMode), trayHidden = useAnnotate((s) => s.trayHidden);
  const queued = useApp((s) => s.project?.annotations?.filter((note) => note.status === 'queued').length ?? 0);
  const button = useRef<HTMLButtonElement>(null);
  // A place that has the button in its own bar says so: the corner stays empty.
  useEffect(() => (floating ? undefined : useAnnotate.getState().host()), [floating]);
  const title = mode
    ? 'Annotating: click a part, a pin, a track or a line and write what the agent should do — click here or Esc to stop'
    : `Annotate for the agent: click what a note is about, then write or say what to do${queued ? ` — ${queued} waiting for the agent` : ''}`;
  return (
    <span className={`annotate-host annotate-ui ${floating ? 'floating' : ''}`}>
      <button ref={button} className={`annotate-btn ${mode ? 'on' : ''}`} title={title} aria-pressed={mode} onClick={() => setMode(!mode)}>
        <MessageSquarePlus size={15} />
        <span className="lbl">Annotate</span>
        {queued > 0 && (
          // With the queue folded away, its count brings it back.
          <span className="annotate-count" title={trayHidden ? 'Show the queue' : undefined} onClick={(e) => { if (!trayHidden) return; e.stopPropagation(); useAnnotate.getState().setTrayHidden(false); }}>{queued}</span>
        )}
      </button>
      <AnnotationTray anchor={button} />
    </span>
  );
}
