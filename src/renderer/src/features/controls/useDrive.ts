import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { describeControl, hasInput, type KeyedControl } from '@core/controls';
import { joints } from '@core/joints';
import type { ControlLink, Motion, Project } from '@core/types';
import { useApp } from '@/state/store';
import { usePlayback } from '@/features/motion/usePlayback';

export interface Drive {
  /** Inputs that are down right now ("key:KeyW", "pad:axis:1-" …). */
  down: string[];
  /** The motion the inputs are playing, if any. */
  motion: Motion | null;
  /** What the robot is doing, in words. */
  readout: string;
  /** The gamepad that is connected (its name), or null. */
  pad: string | null;
  /** Where its sticks are, −1 … 1: left x, left y, right x, right y. */
  axes: number[];
  press(input: string): void;
  release(input: string): void;
}

const STICK = 0.5;

/** The inputs a gamepad holds down right now. */
function padInputs(pad: Gamepad): string[] {
  const down = pad.buttons.flatMap((b, i) => (b.pressed ? [`pad:button:${i}`] : []));
  pad.axes.slice(0, 4).forEach((v, i) => {
    if (v <= -STICK) down.push(`pad:axis:${i}-`);
    else if (v >= STICK) down.push(`pad:axis:${i}+`);
  });
  return down;
}

/**
 * Test drive (brief 37): the keyboard and a gamepad play the robot's input links on the
 * model. Everything is a preview — a motion shown over the robot, a motor nudged — and
 * nothing is stored: leaving, or switching it off, puts the robot back as it stands.
 */
export function useDrive(project: Project, enabled: boolean): Drive {
  const setPreview = useApp((s) => s.setJointPreview);
  const [down, setDown] = useState<string[]>([]);
  const [once, setOnce] = useState<string | null>(null);
  const [nudge, setNudge] = useState<Record<string, number>>({});
  const [pad, setPad] = useState<string | null>(null);
  const [axes, setAxes] = useState<number[]>([0, 0, 0, 0]);
  const links = useMemo(() => new Map(project.controls.filter(hasInput).map((c) => [c.input, c])), [project.controls]);
  // A command a board handles by itself moves nothing here: what was given is said instead.
  const [said, setSaid] = useState<string | null>(null);

  // The motion that plays: the one of the input pressed last and still held, else one that was asked for once.
  const held = [...down].reverse().map((i) => links.get(i)).find((c): c is KeyedControl => c?.action.kind === 'motion' && c.action.mode === 'hold');
  const motionId = held?.action.kind === 'motion' ? held.action.motion : once;
  const motion = project.motions.find((m) => m.id === motionId) ?? null;
  const playback = usePlayback(motion);

  // After usePlayback's own effects: it starts every motion paused, this sets it going.
  useEffect(() => {
    if (motion) playback.play();
    else playback.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motion?.id]);
  // A motion asked for once is over when it reaches its end.
  useEffect(() => {
    if (once && !held && !playback.playing && playback.time > 0) setOnce(null);
  }, [once, held, playback.playing, playback.time]);

  // One motor nudged: shown as a preview while no motion plays.
  useEffect(() => {
    if (!motion) setPreview(Object.keys(nudge).length ? nudge : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nudge, motion?.id]);

  const stop = useCallback(() => {
    setDown([]);
    setOnce(null);
    setNudge({});
  }, []);
  useEffect(() => {
    if (!enabled) stop();
  }, [enabled, stop]);

  const projectRef = useRef(project);
  projectRef.current = project;
  const press = useCallback(
    (input: string) => {
      const link = links.get(input);
      setDown((d) => (d.includes(input) ? d : [...d, input]));
      if (!link || !enabled) return;
      const { action } = link;
      setSaid(action.kind === 'command' ? describeControl(projectRef.current, link) : null);
      if (action.kind === 'stop') stop();
      else if (action.kind === 'motion' && action.mode === 'once') setOnce(action.motion);
      else if (action.kind === 'joint') {
        const mate = joints(projectRef.current).find((m) => m.id === action.mate);
        if (!mate) return;
        setNudge((n) => ({ ...n, [mate.id]: Math.min(mate.joint.max, Math.max(mate.joint.min, (n[mate.id] ?? mate.joint.value) + action.step)) }));
      }
    },
    [links, enabled, stop],
  );
  const release = useCallback((input: string) => setDown((d) => d.filter((i) => i !== input)), []);

  // The keyboard. Captured before the window's own shortcuts, so a linked key does only what it is linked to.
  useEffect(() => {
    if (!enabled) return;
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    const onDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || !links.has(`key:${e.code}`)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) press(`key:${e.code}`);
    };
    const onUp = (e: KeyboardEvent) => release(`key:${e.code}`);
    const onBlur = () => setDown((d) => d.filter((i) => !i.startsWith('key:')));
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled, links, press, release]);

  // The gamepad: browsers only show one after a button on it was pressed, and only by asking each frame.
  useEffect(() => {
    if (!enabled) return;
    let before: string[] = [];
    let frame = requestAnimationFrame(function poll() {
      const found = navigator.getGamepads?.().find((g) => g?.connected) ?? null;
      setPad((name) => (name === (found?.id ?? null) ? name : (found?.id ?? null)));
      const now = found ? padInputs(found) : [];
      for (const input of now) if (!before.includes(input)) press(input);
      for (const input of before) if (!now.includes(input)) release(input);
      before = now;
      if (found) setAxes((a) => (found.axes.slice(0, 4).every((v, i) => Math.abs(v - a[i]) < 0.02) ? a : found.axes.slice(0, 4).map((v) => Math.round(v * 100) / 100)));
      frame = requestAnimationFrame(poll);
    });
    return () => cancelAnimationFrame(frame);
  }, [enabled, press, release]);

  const nudged = Object.entries(nudge)[0];
  const jointName = nudged && joints(project).find((m) => m.id === nudged[0])?.joint.name;
  const readout = !enabled
    ? 'Test drive is off — a key only shows what it is linked to'
    : motion
      ? `Playing ${motion.name}${playback.playing ? '' : ' — done'}`
      : nudged
        ? `${jointName} at ${nudged[1]}°`
        : said
          ? `It ${said} — nothing moves here`
          : project.controls.length
          ? 'Standing — press a linked key'
          : 'Nothing is linked yet';
  return { down, motion, readout, pad, axes, press, release };
}
