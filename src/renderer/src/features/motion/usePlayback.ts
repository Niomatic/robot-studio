import { useEffect, useRef, useState } from 'react';
import { motionDuration, valuesAt } from '@core/motion';
import type { Motion } from '@core/types';
import { useApp } from '@/state/store';

export interface Playback {
  /** Seconds into the motion. */
  time: number;
  playing: boolean;
  /** The 3D view shows the motion at `time` (true) or the robot's own pose (false). */
  watching: boolean;
  speed: number;
  setSpeed(speed: number): void;
  play(): void;
  pause(): void;
  /** Go to a moment and show it. */
  seek(time: number): void;
  /** Move the time cursor without showing the motion there — the robot keeps its own pose, ready to be recorded. */
  point(time: number): void;
  /** Back to the robot's own pose; the time cursor stays. */
  release(): void;
}

/**
 * Plays a motion in the 3D view as a preview over the robot (nothing is stored): a clock
 * on animation frames, and the joint values of that moment handed to the view.
 */
export function usePlayback(motion: Motion | null): Playback {
  const setPreview = useApp((s) => s.setJointPreview);
  const setMotionShown = useApp((s) => s.setMotionShown);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [watching, setWatching] = useState(false);
  const [speed, setSpeed] = useState(1);
  const clock = useRef(0);
  const duration = motion ? motionDuration(motion) : 0;

  // What is shown: the motion at this moment, or nothing (the robot as it stands).
  useEffect(() => {
    const shown = watching && !!motion && motion.keyframes.length > 0;
    setMotionShown(shown);
    setPreview(shown ? valuesAt(motion, time) : null);
  }, [watching, motion, time, setPreview, setMotionShown]);

  useEffect(
    () => () => {
      setPreview(null);
      setMotionShown(false);
    },
    [setPreview, setMotionShown],
  );

  // Another motion, or none: start over.
  const id = motion?.id;
  useEffect(() => {
    clock.current = 0;
    setTime(0);
    setPlaying(false);
    setWatching(false);
  }, [id]);

  useEffect(() => {
    if (!playing || !motion || duration <= 0) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      clock.current += ((now - last) / 1000) * speed;
      last = now;
      if (clock.current >= duration) {
        if (motion.loop) clock.current %= duration;
        else {
          clock.current = duration;
          setPlaying(false);
        }
      }
      setTime(clock.current);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, motion, duration, speed]);

  const at = (t: number) => {
    clock.current = Math.max(0, t);
    setTime(clock.current);
  };

  return {
    time,
    playing,
    watching,
    speed,
    setSpeed,
    play() {
      if (!motion || duration <= 0) return;
      if (clock.current >= duration) at(0);
      setWatching(true);
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    seek(t) {
      setPlaying(false);
      setWatching(true);
      at(t);
    },
    point(t) {
      setPlaying(false);
      setWatching(false);
      at(t);
    },
    release() {
      setPlaying(false);
      setWatching(false);
    },
  };
}
