import { Diamond, Layers } from 'lucide-react';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { hasInput, inputName } from '@core/controls';
import { flowLanes, liveSteps, stepProgress } from '@core/flow';
import { motionDuration } from '@core/motion';
import type { Motion } from '@core/types';
import { useApp } from '@/state/store';
import { useStable } from '@/ui/stable';
import type { Playback } from '@/features/motion/usePlayback';
import { ActionBlock } from './ActionBlock';
import { CodeCard } from './CodeCard';
import { Gate } from './Gate';
import { HEAD, TAIL, clock, jointRanges, landAt, laneColor, momentsOf, scaleOf, stepCurves, ticks } from './sequencerModel';
import './sequencer.css';

/** Heights of the rows, px. */
const RULER = 48;
const LANE = 42;
const POSES = 30;
/** A block's height inside its lane. */
const BLOCK = 32;

interface SequencerProps {
  motion: Motion;
  playback: Playback;
  /** Go to a moment: shown when the motion is being watched or has poses, else only the time cursor moves. */
  onSeek(time: number): void;
}

/**
 * The motion over time, as the robot's software does it (brief 197): on the left what starts it, on the right what
 * ends it, between them a lane for each part of the robot that acts — the actions of the code as blocks on their
 * lanes, so what happens at the same moment stands one above the other — and under them the poses it is made of.
 * The time cursor runs across all of it; the actions it is in glow and fill.
 */
export function Sequencer({ motion, playback, onSeek }: SequencerProps) {
  const project = useApp((s) => s.project)!;
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    const seen = new ResizeObserver(() => setWidth(el.clientWidth));
    seen.observe(el);
    setWidth(el.clientWidth);
    return () => seen.disconnect();
  }, []);
  useLayoutEffect(() => setOpen(null), [motion.id]);

  const { time, playing, watching } = playback;
  const duration = motionDuration(motion);
  const scale = useMemo(() => scaleOf(width, duration), [width, duration]);
  const marks = useMemo(() => (width ? ticks(scale) : []), [scale, width]);
  const steps = motion.flow?.steps ?? [];
  const lanes = useMemo(() => flowLanes(motion), [motion]);
  const moments = useMemo(() => momentsOf(motion), [motion]);
  const curves = useMemo(() => {
    const ranges = jointRanges(motion);
    return (motion.flow?.steps ?? []).map((s) => stepCurves(motion, s, ranges));
  }, [motion]);
  const live = useMemo(() => new Set(watching ? liveSteps(motion, time) : []), [watching, motion, time]);
  const start = steps.findIndex((s) => s.kind === 'start');
  const end = steps.findIndex((s) => s.kind === 'end');
  // The keys and sticks that play this motion: they are what starts it for a person.
  const inputs = useMemo(() => project.controls.filter(hasInput).filter((c) => c.action.kind === 'motion' && c.action.motion === motion.id).map((c) => inputName(c.input)), [project.controls, motion.id]);

  const rows = Math.max(1, lanes.length);
  const height = RULER + rows * LANE + POSES;
  const laneY = (i: number) => RULER + i * LANE + LANE / 2;
  // The same handler every frame: the blocks are memoized and only the live ones draw again while the motion plays.
  const seek = useStable((t: number) => onSeek(t));
  const toggle = useCallback((i: number) => setOpen((now) => (now === i ? null : i)), []);

  // A press on the time area goes to that moment, and a drag scrubs through the motion.
  const scrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = root.current!;
    const at = (x: number) => seek(landAt(x - el.getBoundingClientRect().left, scale, moments));
    e.currentTarget.setPointerCapture(e.pointerId);
    at(e.clientX);
    const move = (ev: PointerEvent) => ev.buttons === 1 && at(ev.clientX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Where the flow comes in and goes out: from the start gate into the first action of every lane, from the last into the end gate.
  const links = useMemo(() => {
    if (!width || !lanes.length) return [];
    const gateIn: [number, number] = [HEAD - 10, RULER / 2 + 4];
    const gateOut: [number, number] = [scale.x1 + 24, RULER / 2 + 4];
    const curve = ([ax, ay]: [number, number], [bx, by]: [number, number]) => {
      const bend = Math.max(18, Math.abs(bx - ax) * 0.5);
      return `M${ax} ${ay}C${ax + bend} ${ay} ${bx - bend} ${by} ${bx} ${by}`;
    };
    return lanes.flatMap((lane, i) => {
      const timed = lane.steps.map((k) => steps[k].span).filter((s): s is [number, number] => !!s);
      const first = timed.length ? Math.min(...timed.map((s) => s[0])) : 0;
      const last = timed.length ? Math.max(...timed.map((s) => s[1])) : duration;
      const y = laneY(i);
      return [
        { key: `in${i}`, d: curve(gateIn, [scale.x(first) - 2, y]), color: laneColor(i) },
        { key: `out${i}`, d: curve([scale.x(last) + 2, y], gateOut), color: laneColor(i) },
      ];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, lanes, scale, steps, duration]);

  const shown = open !== null ? steps[open] : undefined;
  const openLane = shown ? lanes.findIndex((l) => l.steps.includes(open!)) : -1;
  const cardAt = shown ? (shown.kind === 'start' ? 8 : shown.kind === 'end' ? width - 560 : scale.x(shown.span?.[0] ?? 0) - 12) : 0;
  const inMotion = Math.min(time, scale.span);

  const timeline = (
    <div ref={root} className={`seq${playing ? ' playing' : ''}`} style={{ height }}>
      {width > 0 && (
        <>
          {/* The rows: the ruler, a lane for each part of the robot that acts, the poses. */}
          <div className="seq-ruler" style={{ height: RULER }} />
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className={`seq-lane-row${i % 2 ? '' : ' alt'}`} style={{ top: RULER + i * LANE, height: LANE }} />
          ))}
          <div className="seq-poses-row" style={{ top: RULER + rows * LANE, height: POSES }} />
          <div className="seq-span" style={{ left: scale.x(0), width: scale.x(duration) - scale.x(0), top: RULER - 6 }} />

          {/* The time area takes presses and drags: a moment, or a scrub through the motion. */}
          <div className="seq-hit" style={{ left: scale.x0 - 10, width: scale.x1 - scale.x0 + 20 }} onPointerDown={scrub} />

          {marks.map((m) => (
            <span key={m.at} className={`seq-tick${m.label ? ' major' : ''}`} style={{ left: scale.x(m.at), top: m.label ? RULER - 16 : RULER - 9 }}>
              {m.label && <em>{m.label}</em>}
            </span>
          ))}

          <svg className="seq-links" width={width} height={height} aria-hidden>
            {links.map((l) => (
              <path key={l.key} d={l.d} style={{ stroke: l.color }} />
            ))}
          </svg>

          <div className="seq-head" style={{ top: 0, height: RULER }}>
            <Gate kind="start" step={steps[start]} inputs={inputs} playing={playing} open={open === start && start >= 0} onOpen={() => start >= 0 && toggle(start)} />
          </div>
          <div className="seq-tail" style={{ left: scale.x1 + 24, top: 0, height: RULER }}>
            <Gate kind="end" step={steps[end]} loop={motion.loop} playing={playing} open={open === end && end >= 0} onOpen={() => end >= 0 && toggle(end)} />
          </div>

          {lanes.length ? (
            lanes.map((lane, i) => {
              const color = laneColor(i);
              const top = RULER + i * LANE;
              const driven = new Set(lane.steps.flatMap((k) => steps[k].joints ?? [])).size;
              return (
                <div key={lane.name} className="seq-lane" style={{ ['--lane' as string]: color }}>
                  <div className="seq-lane-head" style={{ top, height: LANE }} title={lane.name}>
                    <i />
                    <span>
                      <b>{lane.name}</b>
                      <small>
                        {lane.steps.length} action{lane.steps.length === 1 ? '' : 's'}
                        {driven ? ` · ${driven} joint${driven === 1 ? '' : 's'}` : ''}
                      </small>
                    </span>
                  </div>
                  {lane.steps.map((k) => {
                    const step = steps[k];
                    const [from, to] = step.span ?? [0, duration];
                    const left = scale.x(from) + 1;
                    const w = Math.max(10, scale.x(to) - scale.x(from) - 3);
                    return (
                      <div key={k} className={`seq-slot${step.span ? '' : ' untimed'}`} style={{ top: top + (LANE - BLOCK) / 2 }}>
                        <ActionBlock step={step} index={k} color={color} left={left} width={w} height={BLOCK} progress={live.has(k) ? stepProgress(motion, step, time) : null} open={open === k} curves={curves[k]} onOpen={toggle} onSeek={seek} />
                      </div>
                    );
                  })}
                </div>
              );
            })
          ) : (
            <div className="seq-none" style={{ top: RULER, height: LANE, left: HEAD, right: TAIL }}>
              <Layers size={14} />
              <span>
                No actions yet. Ask your agent to tell this motion as the actions of its code: what starts it, which part of the robot does what and when, what ends it.
              </span>
            </div>
          )}

          <div className="seq-head" style={{ top: RULER + rows * LANE, height: POSES }}>
            <span className="seq-poses-label">
              <Diamond size={11} /> Poses <small>{motion.keyframes.length}</small>
            </span>
          </div>
          {motion.keyframes.map((k) => (
            <span key={k.at} className={`seq-pose${Math.abs(k.at - time) < 0.0006 ? ' on' : ''}`} style={{ left: scale.x(k.at), top: RULER + rows * LANE + POSES / 2 }} title={`Pose at ${k.at} s · ${Object.keys(k.joints).length} joints`} />
          ))}

          {duration > 0 && <span className={`seq-end${motion.loop ? ' loop' : ''}`} style={{ left: scale.x(duration), top: RULER, height: height - RULER }} />}
          <span className={`seq-cursor${watching ? ' watching' : ''}`} style={{ left: scale.x(inMotion), height }}>
            <em>{clock(time)}</em>
          </span>
        </>
      )}
    </div>
  );

  return (
    <>
      {shown && <CodeCard step={shown} color={openLane >= 0 ? laneColor(openLane) : 'var(--accent)'} left={Math.max(8, Math.min(cardAt, width - 560))} onSeek={seek} onClose={() => setOpen(null)} />}
      <div className="seq-scroll" style={{ height }}>
        {timeline}
      </div>
    </>
  );
}
