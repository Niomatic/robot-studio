import { AlertTriangle, BrainCircuit } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PolicyCommand } from '@core/ai/policy';
import { commandText } from '@core/ai/policyRun';
import type { AiModel } from '@core/ai/types';
import { client } from '@/state/api';
import { useApp } from '@/state/store';

interface ToldKey {
  code: string;
  cap: string;
  says: string;
  /** What the key adds to the command while it is held: forward, to the left, turning left. */
  add: [number, number, number];
}

/** The keys that tell a policy where to go, laid out as a game lays them out. Read by where a key is, so any layout works. */
const KEYS: ToldKey[][] = [
  [
    { code: 'KeyQ', cap: 'Q', says: 'Step left', add: [0, 1, 0] },
    { code: 'KeyW', cap: 'W', says: 'Forward', add: [1, 0, 0] },
    { code: 'KeyE', cap: 'E', says: 'Step right', add: [0, -1, 0] },
  ],
  [
    { code: 'KeyA', cap: 'A', says: 'Turn left', add: [0, 0, 1] },
    { code: 'KeyS', cap: 'S', says: 'Back', add: [-1, 0, 0] },
    { code: 'KeyD', cap: 'D', says: 'Turn right', add: [0, 0, -1] },
  ],
];
const CODES = new Set(KEYS.flat().map((key) => key.code));
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
const amount = (text: string, most: number): number => Math.min(most, Math.abs(Number(text)) || 0);

/**
 * A policy drives the robot of control mode (package AI3): while this is shown and Physics is on, the policy — not the
 * window — says where the servos go, many times a second, in the physics engine on the server. The keys only tell it
 * where to go, as the controller on the robot would be told; let go, it is told to stand. Nothing is stored and no
 * hardware moves.
 */
export function PolicyPilot({ model, policies, physics, run }: { model: AiModel; policies: AiModel[]; physics: boolean; run: number }) {
  const [speed, setSpeed] = useState('0.15');
  const [rate, setRate] = useState('0.5');
  const [down, setDown] = useState<string[]>([]);
  const [engaged, setEngaged] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const command = useMemo<PolicyCommand>(() => {
    const sum = [0, 0, 0];
    for (const key of KEYS.flat()) if (down.includes(key.code)) key.add.forEach((v, i) => (sum[i]! += v));
    const [v, w] = [amount(speed, 5), amount(rate, 10)];
    return { forward_m_s: Math.sign(sum[0]!) * v || 0, left_m_s: Math.sign(sum[1]!) * v || 0, turn_rad_s: Math.sign(sum[2]!) * w || 0 };
  }, [down, speed, rate]);
  const told = useRef(command);
  told.current = command;

  // The policy takes the joints once the physics runs — again after "Stand up", which starts the physics over.
  useEffect(() => {
    if (!physics) return;
    let alive = true;
    setProblem(null);
    client
      .call('sim.pilot', { id: model.id, command: told.current })
      .then(() => alive && setEngaged(true))
      .catch((e: Error) => alive && setProblem(e.message));
    return () => {
      alive = false;
      setEngaged(false);
      void client.call('sim.pilot').catch(() => undefined);
    };
  }, [model.id, physics, run]);

  useEffect(() => {
    if (engaged) void client.call('sim.command', command).catch(() => undefined);
  }, [engaged, command]);

  // Captured before the window's own shortcuts, as the linked keys are.
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || !CODES.has(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) setDown((d) => (d.includes(e.code) ? d : [...d, e.code]));
    };
    const onUp = (e: KeyboardEvent) => setDown((d) => d.filter((code) => code !== e.code));
    const onBlur = () => setDown([]);
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const press = (code: string) => setDown((d) => (d.includes(code) ? d : [...d, code]));
  const release = (code: string) => setDown((d) => d.filter((c) => c !== code));
  const rateHz = model.wiring ? Number(model.wiring.rate_Hz.toFixed(2)) : 0;

  return (
    <>
      <p className="controls-sum">
        The policy moves the servos by itself, {rateHz} times a second, from what the robot senses. Hold a key to tell it where to go; let go and it is told to stand.
      </p>
      <div className="device">
        <div className="kb">
          {KEYS.map((row, i) => (
            <div key={i} style={{ marginLeft: i * 14 }}>
              {row.map((key) => (
                <button
                  key={key.code}
                  className={`key told bound ${down.includes(key.code) ? 'down' : ''}`}
                  onPointerDown={() => press(key.code)}
                  onPointerUp={() => release(key.code)}
                  onPointerLeave={() => release(key.code)}
                >
                  {key.cap}
                  <small>{key.says}</small>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="pilot">
        <div className="pilot-model">
          <BrainCircuit size={15} />
          {policies.length > 1 ? (
            <select className="input" value={model.id} onChange={(e) => useApp.setState({ pilot: e.target.value })} title="The policy that drives the robot">
              {policies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : (
            <span title={model.id}>{model.name}</span>
          )}
        </div>
        <div className="pilot-fields">
          <label title="The speed W, S, Q and E tell it to move at">
            Walking speed
            <span>
              <input className="input num" inputMode="decimal" value={speed} onChange={(e) => setSpeed(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} /> m/s
            </span>
          </label>
          <label title="How fast A and D tell it to turn">
            Turning
            <span>
              <input className="input num" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} /> rad/s
            </span>
          </label>
        </div>
        <p className="pilot-told">
          <b>Told</b>
          {commandText(command)}
        </p>
        {!physics && (
          <p className="pilot-problem">
            <AlertTriangle size={14} /> Physics is off. A policy moves the simulated robot: switch Physics on in the bar under the robot.
          </p>
        )}
        {problem && (
          <p className="pilot-problem">
            <AlertTriangle size={14} /> {problem}
          </p>
        )}
        <p className="pilot-quiet">
          Robot Studio&apos;s own physics, on the robot as it is designed now — simplified shapes, an assumed servo model. A check before hardware, not a proof that the real robot walks.
        </p>
      </div>
    </>
  );
}
