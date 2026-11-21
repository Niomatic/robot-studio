import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MakingGuideRef } from '@core/makingGuides';
import { GuideArt } from './GuideArt';

const PHASE_MS = 2600;

interface Props {
  guide: MakingGuideRef;
  title: string;
  part: string;
  note?: string;
  phases: ReadonlyArray<{ title: string; description: string }>;
  close(): void;
}

export function GuideDialog({ guide, title, part, note, phases, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [playback, setPlayback] = useState(() => ({
    phase: 0,
    playing: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    finished: false,
    replay: 0,
  }));
  const phase = Math.min(playback.phase, phases.length - 1);
  const current = phases[phase];

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!playback.playing) return;
    const timer = window.setTimeout(() => {
      setPlayback((state) => phase + 1 < phases.length
        ? { ...state, phase: phase + 1 }
        : { ...state, playing: false, finished: true });
    }, PHASE_MS);
    return () => window.clearTimeout(timer);
  }, [phase, phases.length, playback.playing, playback.replay]);

  const jump = (next: number) => setPlayback((state) => ({ phase: next, playing: false, finished: false, replay: state.replay + 1 }));
  const toggle = () => setPlayback((state) => state.finished
    ? { phase: 0, playing: true, finished: false, replay: state.replay + 1 }
    : { ...state, playing: !state.playing });

  return createPortal(
    <dialog ref={ref} className="dialog mg-dialog" aria-labelledby={titleId}
      onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => { event.preventDefault(); close(); }}>
      <header className="dialog-head">
        <div><h2 id={titleId}>{title}</h2><p>{part}</p></div>
        <button className="icon-btn" type="button" title="Close guide" aria-label="Close guide" onClick={close} autoFocus><X size={17} /></button>
      </header>
      <div className="dialog-body">
        <div className="mg-stage">
          <GuideArt key={`${phase}:${playback.replay}`} guide={guide} phase={phase} playing={playback.playing} animate />
        </div>
        <div className="mg-transport">
          <button className="icon-btn" type="button" aria-label="Previous step" disabled={phase === 0} onClick={() => jump(phase - 1)}><ChevronLeft size={17} /></button>
          <button className="btn" type="button" onClick={toggle}>
            {playback.finished ? <><RotateCcw size={14} /> Replay</> : playback.playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Play</>}
          </button>
          <button className="icon-btn" type="button" aria-label="Next step" disabled={phase === phases.length - 1} onClick={() => jump(phase + 1)}><ChevronRight size={17} /></button>
          <span>{phase + 1} / {phases.length}</span>
        </div>
        <div className="mg-instruction" aria-live={playback.playing ? 'off' : 'polite'}>
          <h3>{current.title}</h3>
          <p>{current.description}</p>
        </div>
        {note && <aside className="mg-part-note"><strong>Part instructions</strong><p>{note}</p></aside>}
      </div>
    </dialog>,
    document.body,
  );
}
