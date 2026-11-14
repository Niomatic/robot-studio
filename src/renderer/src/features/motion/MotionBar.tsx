import { Circle, Hand, Loader, Pause, Pencil, Play, Plus, Repeat, ShieldCheck, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { motionDuration, valuesAt } from '@core/motion';
import type { Motion } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';
import { TextField } from '@/ui/TextField';
import { Flow } from '@/features/motion/Flow';
import { Track } from '@/features/motion/Track';
import type { Playback } from '@/features/motion/usePlayback';

interface MotionBarProps {
  motions: Motion[];
  motion: Motion | null;
  playback: Playback;
  onPick(id: string): void;
  onPlay(): void;
  onPause(): void;
}

/** What `check_motion` answers. */
interface Checked {
  tested: number;
  complete: boolean;
  collisions: { at: number; hit: { a: string; b: string; volume_mm3: number } }[];
}

const SPEEDS = [1, 0.5, 0.25];
const seconds = (t: number) => `${t.toFixed(2)} s`;

/** The motion's controls and time line, docked under the robot. */
export function MotionBar({ motions, motion, playback, onPick, onPlay, onPause }: MotionBarProps) {
  const toast = useApp((s) => s.toast);
  const [checking, setChecking] = useState(false);
  const [renaming, setRenaming] = useState(false);
  // A motion that is told as a flow is shown as one; its keyframes are a click away.
  const [timeline, setTimeline] = useState(false);
  const { time, playing, watching } = playback;

  const create = async () => {
    let n = motions.length + 1;
    while (motions.some((m) => m.name === `Motion ${n}`)) n++;
    const made = await dispatch<{ id: string }>({ type: 'motion.set', name: `Motion ${n}` });
    if (made) onPick(made.id);
  };

  if (!motion) {
    return (
      <div className="motion-bar empty-bar">
        <span className="muted">A motion is the robot’s joints over time: pose the robot, record the pose, move on in time, record the next.</span>
        <button className="btn sm primary" onClick={() => void create()}>
          <Plus size={13} /> New motion
        </button>
      </div>
    );
  }

  const duration = motionDuration(motion);
  const span = Math.max(1, Math.ceil(duration * 1.25 * 4) / 4);
  const onKeyframe = motion.keyframes.some((k) => Math.abs(k.at - time) < 0.0006);

  const editHere = async () => {
    // The robot takes the pose of this moment for real, so it can be changed and recorded again.
    if (motion.keyframes.length) await dispatch({ type: 'joint.move', values: valuesAt(motion, time) });
    playback.point(time);
  };

  const record = async () => {
    const done = await dispatch({ type: 'motion.keyframe', motion: motion.id, at: time });
    if (done) toast('info', `Pose recorded at ${seconds(time)}. Move the time cursor, pose the robot again, record the next.`);
  };

  const check = async () => {
    setChecking(true);
    const found = await request<Checked>('motion.check', { motion: motion.id });
    setChecking(false);
    if (!found) return;
    if (!found.complete) return toast('error', 'The design changed while the motion was being tested. Check it again.');
    if (!found.collisions.length) return toast('info', `${motion.name}: nothing touches. ${found.tested} moments tested on the real solids, all joints moving together.`);
    const first = found.collisions[0];
    toast('error', `${motion.name}: parts collide at ${found.collisions.length} moment(s) — first at ${seconds(first.at)}, ${first.hit.a} runs into ${first.hit.b} (${first.hit.volume_mm3.toFixed(1)} mm³).`);
    playback.seek(first.at);
  };

  return (
    <div className="motion-bar">
      <div className="motion-controls">
        {renaming ? (
          <TextField className="input motion-name" value={motion.name} autoFocus onDone={() => setRenaming(false)} onCommit={(name) => void dispatch({ type: 'motion.set', id: motion.id, name })} />
        ) : (
          <select className="input motion-name" value={motion.id} title="Which motion" onChange={(e) => onPick(e.target.value)}>
            {motions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <button className="icon-btn" title="Rename this motion" onClick={() => setRenaming(true)}>
          <Pencil size={14} />
        </button>
        <button className={`icon-btn ${motion.loop ? 'on' : ''}`} title={motion.loop ? 'Repeats when it ends (a cycle). Click to play it once.' : 'Plays once. Click to make it repeat.'} onClick={() => void dispatch({ type: 'motion.set', id: motion.id, loop: !motion.loop })}>
          <Repeat size={15} />
        </button>
        <button className="icon-btn" title="New motion" onClick={() => void create()}>
          <Plus size={15} />
        </button>
        <button className="icon-btn" title="Delete this motion" onClick={() => void dispatch({ type: 'motion.remove', id: motion.id })}>
          <Trash2 size={15} />
        </button>
        <div className="sep" />
        <button className="btn sm primary play" disabled={duration <= 0} title={duration <= 0 ? 'Record at least two poses at different times first' : playing ? 'Pause' : 'Play'} onClick={playing ? onPause : onPlay}>
          {playing ? <Pause size={13} /> : <Play size={13} />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <span className="clock">
          {seconds(time)} <span className="muted">/ {seconds(duration)}</span>
        </span>
        <select className="input speed" value={playback.speed} title="Playback speed" onChange={(e) => playback.setSpeed(Number(e.target.value))}>
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <div className="sep" />
        {watching ? (
          <>
            <button className="btn sm" title="Put the robot in the pose of this moment, so you can change it and record it again" onClick={() => void editHere()}>
              <Hand size={13} /> Edit this moment
            </button>
            <button className="icon-btn" title="Stop showing the motion: back to the pose the robot stands in" onClick={playback.release}>
              <X size={15} />
            </button>
          </>
        ) : (
          <button className="btn sm record" title={`Store the pose the robot stands in now as a keyframe at ${seconds(time)} (the time cursor)`} onClick={() => void record()}>
            <Circle size={11} fill="currentColor" /> Record pose
          </button>
        )}
        <button className="icon-btn" title="Remove the keyframe at the time cursor" disabled={!onKeyframe} onClick={() => void dispatch({ type: 'motion.keyframe.remove', motion: motion.id, at: time })}>
          <Trash2 size={15} />
        </button>
        <span className="grow" />
        {motion.flow && (
          <div className="seg" title="The same motion, as steps or as keyframes over time">
            <button className={timeline ? '' : 'on'} onClick={() => setTimeline(false)}>
              Flow
            </button>
            <button className={timeline ? 'on' : ''} onClick={() => setTimeline(true)}>
              Timeline
            </button>
          </div>
        )}
        <button className="btn sm ghost" disabled={checking || duration <= 0} title="Play the motion through the real solids, all joints moving together, and report where parts collide" onClick={() => void check()}>
          {checking ? <Loader size={13} className="spin" /> : <ShieldCheck size={13} />}
          {checking ? 'Testing…' : 'Test'}
        </button>
      </div>
      {motion.flow && !timeline ? <Flow motion={motion} time={time} watching={watching} /> : <Track motion={motion} span={span} time={time} onSeek={watching || motion.keyframes.length > 0 ? playback.seek : playback.point} />}
    </div>
  );
}
