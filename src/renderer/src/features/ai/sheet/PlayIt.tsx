import { AlertTriangle, Check, Gamepad2, Loader2, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { commandText, wentText, type PolicyRun } from '@core/ai/policyRun';
import type { AiModel } from '@core/ai/types';
import { matchJoints, wiredJoints, wiringText } from '@core/ai/wiring';
import { useApp } from '@/state/store';
import type { Models } from '../useModels';

const W = 320;
const H = 150;
const PAD = 18;

/** The body's path seen from above, forward to the right: where it started, where it went, where it ended. */
function PathView({ run }: { run: PolicyRun }) {
  const { points, scale, bar } = useMemo(() => {
    const xs = run.path.map((p) => p[0]);
    const ys = run.path.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // At least a hand's width of ground, so that a robot that stood still is a dot and not noise blown up.
    const span = Math.max(x1 - x0, 100);
    const rise = Math.max(y1 - y0, 100);
    const s = Math.min((W - 2 * PAD) / span, (H - 2 * PAD) / rise);
    const at = ([x, y]: [number, number]): [number, number] => [PAD + (x - (x0 + x1) / 2) * s + (W - 2 * PAD) / 2, H / 2 - (y - (y0 + y1) / 2) * s];
    const length = [1000, 500, 200, 100, 50, 20, 10].find((mm) => mm * s <= W / 3) ?? 10;
    return { points: run.path.map(at), scale: s, bar: length };
  }, [run]);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return (
    <svg className="ai-path-view" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The body's path seen from above">
      <polyline points={points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')} />
      <circle className="start" cx={first[0]} cy={first[1]} r={4} />
      <circle className={run.fell ? 'end fell' : 'end'} cx={last[0]} cy={last[1]} r={4} />
      <g className="scale" transform={`translate(${PAD}, ${H - 8})`}>
        <line x1={0} y1={0} x2={bar * scale} y2={0} />
        <text x={bar * scale + 6} y={3}>
          {bar >= 1000 ? `${bar / 1000} m` : `${bar} mm`}
        </text>
      </g>
      <text className="way" x={W - PAD} y={14} textAnchor="end">
        forward →
      </text>
    </svg>
  );
}

/** A number of the command, typed: kept as text while it is being written. */
function Told({ label, unit, hint, value, onChange }: { label: string; unit: string; hint: string; value: string; onChange(next: string): void }) {
  return (
    <label className="ai-try-field" title={hint}>
      <span>{label}</span>
      <input className="input num" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,-]/g, '').replace(',', '.'))} />
      <small>{unit}</small>
    </label>
  );
}

/**
 * A policy played on the robot in the studio's own physics (package AI3): told a velocity, it moves the simulated
 * robot's servos by itself, and the block says what it did against what it was told. Only a policy whose exporter
 * wrote its wiring beside it can be played, and only on the robot whose joints it names.
 */
export function PlayIt({ model, tools }: { model: AiModel; tools: Models }) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const [forward, setForward] = useState('0.15');
  const [left, setLeft] = useState('0');
  const [turn, setTurn] = useState('0');
  const [seconds, setSeconds] = useState('5');
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<PolicyRun | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const wiring = model.wiring;
  const runtime = tools.runtimes?.find((r) => r.formats.includes(model.format) && r.installed);
  const joints = useMemo(() => (wiring ? matchJoints(project, wiredJoints(wiring)) : null), [project.mates, wiring]);

  useEffect(() => {
    let live = true;
    setRun(null);
    setFailed(null);
    void tools.playOf(model.id).then((state) => live && setRun(state?.result ?? null));
    return () => {
      live = false;
    };
  }, [model.id]);

  if (!wiring || !runtime || !joints) return null;
  const count = Object.keys(joints.joints).length + joints.missing.length;
  const play = async () => {
    setBusy(true);
    setFailed(null);
    const number = (text: string) => Number(text) || 0;
    const answer = await tools.playIt(model.id, { seconds: Math.min(60, Math.max(0.5, number(seconds) || 5)), forward_m_s: number(forward), left_m_s: number(left), turn_rad_s: number(turn) });
    if ('failed' in answer) setFailed(answer.failed);
    else setRun(answer);
    setBusy(false);
  };

  return (
    <section className="ai-block" id="ai-block-play">
      <h3>
        Play it on the robot <span>in the studio&apos;s own physics</span>
      </h3>
      <div className="ai-try">
        <p className="ai-quiet">
          {wiringText(wiring)} Read from {wiring.file}
          {wiring.writer ? `, written by ${wiring.writer}` : ''}.
        </p>
        {joints.missing.length ? (
          <p className="ai-finding">
            <AlertTriangle size={14} /> {joints.missing.length} of the {count} joints it moves {joints.missing.length === 1 ? 'is' : 'are'} no joint of this robot ({joints.missing.slice(0, 6).join(', ')}
            {joints.missing.length > 6 ? ' …' : ''}): a policy is played on the robot it was trained for.
          </p>
        ) : (
          <>
            <div className="ai-try-bar">
              <button className="btn" disabled={busy} onClick={() => void play()} title="Stand the robot on the ground in the physics engine and let the policy move it">
                {busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />} {busy ? 'Playing…' : run ? 'Play again' : 'Play it'}
              </button>
              <Told label="Forward" unit="m/s" hint="The speed it is told to walk at, forward (negative: backward)" value={forward} onChange={setForward} />
              <Told label="To its left" unit="m/s" hint="The speed it is told to step sideways, to its left (negative: right)" value={left} onChange={setLeft} />
              <Told label="Turning" unit="rad/s" hint="How fast it is told to turn, counter-clockwise seen from above (negative: clockwise)" value={turn} onChange={setTurn} />
              <Told label="For" unit="s" hint="Simulated time, up to 60 s" value={seconds} onChange={setSeconds} />
              <button
                className="btn ghost ai-watch"
                title="Open the Robot place in control mode with this policy driving the robot: watch it move, and hold W A S D to tell it where to go"
                onClick={() => {
                  useApp.setState({ pilot: model.id });
                  setWorkspace('controls');
                }}
              >
                <Gamepad2 size={14} /> Watch it walk
              </button>
            </div>
            {failed && (
              <p className="ai-finding error">
                <AlertTriangle size={14} /> {failed}
              </p>
            )}
            {run && (
              <div className="ai-play">
                <PathView run={run} />
                <div className="ai-play-facts">
                  <p className={run.fell ? 'ai-play-state fell' : 'ai-play-state'}>
                    {run.fell ? <AlertTriangle size={14} /> : <Check size={14} />} {run.fell ? `Fell after ${run.seconds} s` : `Stayed on its feet for ${run.seconds} s`}
                  </p>
                  <dl>
                    <dt>Told</dt>
                    <dd>{commandText(run.command)}</dd>
                    <dt>Did</dt>
                    <dd>{commandText(run.speed)}</dd>
                    <dt>Went</dt>
                    <dd>{wentText(run, true)}</dd>
                    <dt>Leaned</dt>
                    <dd>{run.tilt_max_deg}° at most</dd>
                    <dt>Servos</dt>
                    <dd>{run.peak_load_pct} % of their stall torque at most</dd>
                  </dl>
                </div>
              </div>
            )}
            <p className="ai-quiet">
              {run
                ? `The policy was called ${run.calls} times, ${Number(run.rate_Hz.toFixed(2))} a second, with what a controller on the robot would sense; its answers moved the servos. `
                : `All ${count} joints it moves are joints of this robot. The robot stands on the ground as it is built; the policy is fed what a controller on it would sense, and its answers move the servos. `}
              This is Robot Studio&apos;s simulation of the robot as it is designed now — simplified shapes, an assumed servo model: a check before hardware, not a proof.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
