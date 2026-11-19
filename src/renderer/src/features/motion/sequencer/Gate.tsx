import { CircleStop, Repeat, Zap } from 'lucide-react';
import type { FlowStep } from '@core/types';

interface GateProps {
  kind: 'start' | 'end';
  step: FlowStep | undefined;
  /** What a person presses to start it: the keys and sticks linked to this motion. */
  inputs?: string[];
  loop?: boolean;
  /** The motion is playing: the start's spark and the end's loop move. */
  playing: boolean;
  open: boolean;
  onOpen(): void;
}

/**
 * Where the flow comes in and goes out (brief 197): what starts the motion — with the keys that start it — on the
 * left of the lanes, what ends it on their right. A motion with no such step still says how it starts and ends.
 */
export function Gate({ kind, step, inputs = [], loop = false, playing, open, onOpen }: GateProps) {
  const start = kind === 'start';
  const title = step?.title ?? (start ? (inputs.length ? 'Asked for' : 'Starts') : loop ? 'Repeats' : 'Ends');
  const detail = start ? (inputs.length ? inputs.join(' · ') : step?.detail) : (step?.detail ?? (loop ? 'from the start, while it is asked for' : 'at its last pose'));
  return (
    <button className={`seq-gate ${kind}${playing ? ' playing' : ''}${open ? ' open' : ''}${step ? '' : ' bare'}`} disabled={!step} title={step ? `${title}${step.detail ? ` — ${step.detail}` : ''}\nClick: the code behind it` : undefined} onPointerDown={(e) => e.stopPropagation()} onClick={onOpen}>
      <i className="seq-gate-ico">{start ? <Zap size={13} /> : loop ? <Repeat size={13} /> : <CircleStop size={13} />}</i>
      <span>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
    </button>
  );
}
