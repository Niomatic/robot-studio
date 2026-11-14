import { inputName } from '@core/controls';
import type { ControlLink } from '@core/types';
import type { Drive } from './useDrive';

/** The corner of the keyboard a hand rests on while driving; linked keys elsewhere are drawn in a row of their own. */
const ROWS = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB'],
];
const CLUSTER = new Set([...ROWS.flat(), 'Space']);

interface DeviceProps {
  links: ControlLink[];
  drive: Drive;
}

/** The keyboard with what each linked key does written on it. Keys can be pressed here too. */
export function KeyboardView({ links, drive }: DeviceProps) {
  const byCode = new Map(links.map((c) => [c.input.slice(4), c]));
  const cap = (code: string, wide = '') => {
    const link = byCode.get(code);
    const input = `key:${code}`;
    const tone = !link ? '' : link.action.kind === 'joint' ? 'bound motor' : 'bound';
    return (
      <button
        key={code}
        className={`key ${tone} ${wide} ${drive.down.includes(input) ? 'down' : ''}`}
        disabled={!link}
        onPointerDown={() => drive.press(input)}
        onPointerUp={() => drive.release(input)}
        onPointerLeave={() => drive.release(input)}
      >
        {inputName(input)}
        <small>{link?.label ?? ''}</small>
      </button>
    );
  };
  const others = links.map((c) => c.input.slice(4)).filter((code) => !CLUSTER.has(code));
  return (
    <div className="kb">
      {ROWS.map((row, i) => (
        <div key={i} style={{ marginLeft: i * 14 }}>
          {row.map((code) => cap(code))}
        </div>
      ))}
      <div style={{ marginLeft: 42 }}>{cap('Space', 'space')}</div>
      {others.length > 0 && <div className="kb-others">{others.map((code) => cap(code))}</div>}
    </div>
  );
}

/** Buttons as a common gamepad has them: index, name, where it is drawn. */
const BUTTONS: [number, string, number, number][] = [
  [0, 'A', 296, 124],
  [1, 'B', 320, 100],
  [2, 'X', 272, 100],
  [3, 'Y', 296, 76],
];

/** A gamepad with its linked sticks and buttons; the sticks follow the real ones once a pad is connected. */
export function GamepadView({ links, drive }: DeviceProps) {
  const linked = new Set(links.map((c) => c.input));
  const stick = (axisX: number, cx: number, label: string) => {
    const on = [`pad:axis:${axisX}-`, `pad:axis:${axisX}+`, `pad:axis:${axisX + 1}-`, `pad:axis:${axisX + 1}+`].some((i) => linked.has(i));
    return (
      <g>
        <circle className="gp-base" cx={cx} cy={100} r={31} />
        <circle className={`gp-knob ${on ? 'bound' : ''}`} cx={cx + (drive.axes[axisX] ?? 0) * 18} cy={100 + (drive.axes[axisX + 1] ?? 0) * 18} r={18} />
        <text className="cap" x={cx} y={152}>
          {label}
        </text>
      </g>
    );
  };
  return (
    <>
      <svg className="gp" viewBox="0 0 380 190">
        <rect className="gp-body" x={20} y={24} width={340} height={150} rx={75} />
        {stick(0, 98, 'left stick')}
        {stick(2, 200, 'right stick')}
        {BUTTONS.map(([index, name, x, y]) => {
          const input = `pad:button:${index}`;
          return (
            <g key={index} onPointerDown={() => drive.press(input)} onPointerUp={() => drive.release(input)} onPointerLeave={() => drive.release(input)}>
              <circle className={`gp-btn ${linked.has(input) ? 'bound' : ''} ${drive.down.includes(input) ? 'down' : ''}`} cx={x} cy={y - 6} r={12.5} />
              <text x={x} y={y - 2}>
                {name}
              </text>
            </g>
          );
        })}
      </svg>
      <div className={`gp-state ${drive.pad ? 'on' : ''}`}>{drive.pad ? `Connected: ${drive.pad.replace(/\s*\(.*\)\s*$/, '')}` : 'No gamepad yet — plug one in and press a button on it'}</div>
    </>
  );
}
