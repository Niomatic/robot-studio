import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { Motion } from '@core/types';

interface TrackProps {
  motion: Motion;
  /** Seconds the track spans (at least the motion, with room to record beyond its end). */
  span: number;
  time: number;
  onSeek(time: number): void;
}

/** Within this many pixels the cursor lands exactly on a keyframe. */
const SNAP_PX = 7;
/** Otherwise it lands on this grid, seconds. */
const GRID = 0.05;

const ticks = (span: number): number[] => {
  const step = span <= 2 ? 0.25 : span <= 6 ? 0.5 : span <= 20 ? 2 : 10;
  return Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
};

/** The motion's time line: its keyframes as marks, and the cursor that says which moment is shown. */
export function Track({ motion, span, time, onSeek }: TrackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const percent = (t: number) => `${(Math.min(t, span) / span) * 100}%`;

  const seekTo = (e: ReactPointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const raw = Math.min(span, Math.max(0, ((e.clientX - box.left) / box.width) * span));
    const near = motion.keyframes.find((k) => (Math.abs(k.at - raw) / span) * box.width <= SNAP_PX);
    onSeek(near ? near.at : Math.round(raw / GRID) * GRID);
  };

  return (
    <div
      ref={ref}
      className="track"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seekTo(e);
      }}
      onPointerMove={(e) => e.buttons === 1 && seekTo(e)}
    >
      <div className="track-rail" />
      <div className="track-length" style={{ width: percent(motion.keyframes.at(-1)?.at ?? 0) }} />
      {ticks(span).map((t) => (
        <span key={t} className="track-tick" style={{ left: percent(t) }}>
          {t}
        </span>
      ))}
      {motion.keyframes.map((k) => (
        <span key={k.at} className={`track-key ${Math.abs(k.at - time) < 0.0006 ? 'on' : ''}`} style={{ left: percent(k.at) }} title={`Keyframe at ${k.at} s · ${Object.keys(k.joints).length} joints`} />
      ))}
      <span className="track-cursor" style={{ left: percent(time) }} />
    </div>
  );
}
