import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { SPEEDS, clockText, useClock, type PlayClock } from './clock';

/** Play and pause, the time as a bar to drag, and how fast it plays. */
export function Transport({ clock }: { clock: PlayClock }) {
  useClock(clock);
  const step = Math.max(0.01, clock.total / 4000);
  return (
    <div className="tp-transport">
      <button className="icon-btn" title="To the start (Home)" onClick={() => clock.set({ t: 0, playing: false })}>
        <SkipBack size={15} />
      </button>
      <button className={`tp-play ${clock.playing ? 'on' : ''}`} title={clock.playing ? 'Pause (Space)' : clock.t >= clock.total ? 'Play from the start (Space)' : 'Play (Space)'} onClick={() => clock.toggle()}>
        {clock.playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <button className="icon-btn" title="To the end: everything made (End)" onClick={() => clock.set({ t: clock.total, playing: false })}>
        <SkipForward size={15} />
      </button>
      <span className="tp-time">{clockText(clock.t)}</span>
      <input
        className="tp-scrub"
        type="range"
        min={0}
        max={clock.total}
        step={step}
        value={clock.t}
        aria-label="Time in the program"
        style={{ ['--done' as string]: `${clock.total ? (clock.t / clock.total) * 100 : 100}%` }}
        onChange={(e) => clock.set({ t: Number(e.target.value) })}
      />
      <span className="tp-time total">{clockText(clock.total)}</span>
      <div className="seg tp-speed" role="group" aria-label="How fast it plays">
        {SPEEDS.map((s) => (
          <button key={s} className={clock.speed === s ? 'on' : ''} title={s === 1 ? 'As fast as the machine' : `${s} times as fast as the machine: ${clockText(clock.total / s)} for all of it`} onClick={() => clock.set({ speed: s })}>
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}
