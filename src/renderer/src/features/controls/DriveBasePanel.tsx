import { SlidersHorizontal, Square } from 'lucide-react';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { MAX_BASE_SPEED_M_S, MAX_BASE_YAW_RAD_S, resolveDriveBase, type BaseVelocity } from '@core/drivebase';
import { useApp, useLookup } from '@/state/store';
import { DriveBaseSetup } from './DriveBaseSetup';
import { baseCommand, baseKeys, BASE_NAME } from './driveBaseControls';
import './driveBase.css';

const editing = (target: EventTarget | null) => target instanceof HTMLElement &&
  (target.isContentEditable || !!target.closest('input, textarea, select, [role="dialog"], dialog'));

export function DriveBasePanel({ physics, run, velocity }: {
  physics: boolean;
  run: number;
  velocity: RefObject<BaseVelocity | undefined>;
}) {
  const project = useApp((s) => s.project)!;
  const overlay = useApp((s) => !!(s.addDialog || s.mcpDialog || s.librariesDialog || s.toolpath || s.settingsPage));
  const lookup = useLookup();
  const base = project.driveBase;
  const kind = base?.kind ?? 'differential';
  const [setup, setSetup] = useState(false);
  const [speed, setSpeed] = useState('0.2');
  const [turn, setTurn] = useState('0.6');
  const [down, setDown] = useState<ReadonlySet<string>>(() => new Set());
  const held = useRef(new Map<string, string>());
  const rows = useMemo(() => baseKeys(kind), [kind]);
  const problem = useMemo(() => {
    if (!base) return '';
    try { resolveDriveBase(project, lookup); return ''; }
    catch (error) { return (error as Error).message; }
  }, [project, base, lookup]);
  const enabled = !!base && physics && !problem && !setup && !overlay;

  const tell = useCallback(() => {
    const keys = new Set(held.current.values());
    velocity.current = enabled ? baseCommand(kind, keys, speed, turn) : undefined;
    setDown(keys);
  }, [enabled, kind, speed, turn, velocity]);
  const stop = useCallback(() => {
    held.current.clear();
    velocity.current = undefined;
    setDown(new Set());
  }, [velocity]);
  const press = useCallback((source: string, code: string) => {
    if (enabled && !held.current.has(source)) {
      held.current.set(source, code);
      tell();
    }
  }, [enabled, tell]);
  const release = useCallback((source: string) => {
    if (held.current.delete(source)) tell();
  }, [tell]);

  useLayoutEffect(() => {
    stop();
    if (!enabled) return;
    const codes = new Set(rows.flat().map(({ code }) => code));
    const keydown = (event: KeyboardEvent) => {
      if (editing(event.target) || document.querySelector('[role="dialog"], dialog[open]')) return;
      const halt = event.code === 'Escape' && held.current.size > 0;
      if (!halt && (event.metaKey || event.ctrlKey || event.altKey || !codes.has(event.code))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (halt) stop();
      else if (!event.repeat) press(event.code, event.code);
    };
    const keyup = (event: KeyboardEvent) => release(event.code);
    const focus = (event: FocusEvent) => { if (editing(event.target)) stop(); };
    const visibility = () => { if (document.hidden) stop(); };
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('keyup', keyup, true);
    window.addEventListener('blur', stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('focusin', focus);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      held.current.clear();
      velocity.current = undefined;
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('blur', stop);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [enabled, press, release, rows, run, stop, velocity, base]);

  return (
    <div className="drive-base-panel">
      <div className="drive-base-head">
        <div><b>{base ? `${BASE_NAME[kind]} drive` : 'Drive base'}</b>{base && <small>{base.wheels.length} wheels</small>}</div>
        <button className="btn ghost" onClick={() => { stop(); setSetup(true); }}><SlidersHorizontal size={14} /> {base ? 'Configure…' : 'Set up…'}</button>
      </div>
      {!base ? <p className="drive-base-note">Set up the wheel joints to drive this robot in simulation.</p> : <>
        <p className="drive-base-note">Hold a key or button to drive. Release to stop.{kind === 'steered' && ' Hold Forward or Reverse while turning.'}</p>
        <div className="device drive-base-keys">
          <div className="kb">
            {rows.map((row, i) => <div key={i}>{row.map(({ code, cap, label }) => (
              <button key={code} type="button" className={`key told bound ${down.has(code) ? 'down' : ''}`}
                disabled={!enabled} aria-pressed={down.has(code)} aria-label={`${label} (${cap})`}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  press(`pointer:${event.pointerId}`, code);
                }}
                onPointerUp={(event) => release(`pointer:${event.pointerId}`)}
                onPointerCancel={(event) => release(`pointer:${event.pointerId}`)}
                onLostPointerCapture={(event) => release(`pointer:${event.pointerId}`)}
                onKeyDown={(event) => {
                  if (event.code !== 'Space' && event.code !== 'Enter') return;
                  event.preventDefault();
                  if (!event.repeat) press(`button:${code}`, code);
                }}
                onKeyUp={(event) => { if (event.code === 'Space' || event.code === 'Enter') release(`button:${code}`); }}
                onBlur={() => release(`button:${code}`)}>
                {cap}<small>{label}</small>
              </button>
            ))}</div>)}
          </div>
        </div>
        <div className="pilot-fields">
          <label>Speed (m/s)<input className="input num" type="number" min="0" max={MAX_BASE_SPEED_M_S} step="0.1" value={speed} onChange={(event) => setSpeed(event.target.value)} disabled={!enabled} /></label>
          <label>Turn rate (rad/s)<input className="input num" type="number" min="0" max={MAX_BASE_YAW_RAD_S} step="0.1" value={turn} onChange={(event) => setTurn(event.target.value)} disabled={!enabled} /></label>
        </div>
        <button className="btn block" title="Stop the drive (Esc)" onClick={stop} disabled={!enabled}><Square size={14} /> Stop</button>
        {problem && <p className="drive-base-error" role="alert">{problem}</p>}
        {!physics && <p className="drive-base-note">Turn on Physics to drive.</p>}
      </>}
      {setup && <DriveBaseSetup close={() => setSetup(false)} />}
    </div>
  );
}
