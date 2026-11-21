import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MakingGuidePhase, MakingGuideRef } from '@core/makingGuides';
import { GuideArt } from './GuideArt';
import { GuideSteps } from './GuideSteps';

const PHASE_MS = 2600;

interface Props {
  guide: MakingGuideRef;
  title: string;
  part: string;
  note?: string;
  phases: readonly MakingGuidePhase[];
  close(): void;
}

export function GuideDialog({ guide, title, part, note, phases, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const clock = useRef({ phase: -1, replay: -1, remaining: PHASE_MS });
  const [playback, setPlayback] = useState(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { phase: 0, playing: !still, still, finished: false, replay: 0 };
  });
  const phase = Math.min(playback.phase, phases.length - 1);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (clock.current.phase !== phase || clock.current.replay !== playback.replay) {
      clock.current = { phase, replay: playback.replay, remaining: PHASE_MS };
    }
    if (!playback.playing) return;
    const frameClock = clock.current;
    const started = performance.now();
    const timer = window.setTimeout(() => {
      setPlayback((state) => phase + 1 < phases.length
        ? { ...state, phase: phase + 1 }
        : { ...state, playing: false, finished: true });
    }, frameClock.remaining);
    return () => {
      window.clearTimeout(timer);
      frameClock.remaining = Math.max(0, frameClock.remaining - (performance.now() - started));
    };
  }, [phase, phases.length, playback.playing, playback.replay]);

  const jump = (next: number) => setPlayback((state) => ({ ...state, phase: next, playing: false, still: true, finished: false }));
  const toggle = () => setPlayback((state) => {
    if (state.finished || state.still) {
      return { phase: state.finished ? 0 : phase, playing: true, still: false, finished: false, replay: state.replay + 1 };
    }
    return { ...state, playing: !state.playing };
  });

  return createPortal(
    <dialog ref={ref} className="dialog mg-dialog" aria-labelledby={titleId}
      onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => { event.preventDefault(); close(); }}>
      <header className="dialog-head">
        <div><h2 id={titleId}>{title}</h2><p>{part}</p></div>
        <button className="icon-btn" type="button" title="Close guide" aria-label="Close guide" onClick={close} autoFocus><X size={17} /></button>
      </header>
      <div className="dialog-body">
        <div className="mg-stage">
          <GuideArt key={`${phase}:${playback.replay}`} guide={guide} phase={phase} playing={playback.playing} still={playback.still} animate />
        </div>
        <div className="mg-transport">
          <button className="icon-btn" type="button" aria-label="Previous step" disabled={phase === 0} onClick={() => jump(phase - 1)}><ChevronLeft size={17} /></button>
          <button className="btn" type="button" onClick={toggle}>
            {playback.finished ? <><RotateCcw size={14} /> Replay</> : playback.playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Play</>}
          </button>
          <button className="icon-btn" type="button" aria-label="Next step" disabled={phase === phases.length - 1} onClick={() => jump(phase + 1)}><ChevronRight size={17} /></button>
          <span>{phase + 1} / {phases.length}</span>
        </div>
        <GuideSteps phases={phases} details={guide.details} current={phase} playing={playback.playing} note={note} select={jump} />
      </div>
    </dialog>,
    document.body,
  );
}
