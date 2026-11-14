import { Gamepad2, Keyboard, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { hasInput, isGamepad } from '@core/controls';
import { useApp } from '@/state/store';
import { Assembly3D } from '@/features/robot/Assembly3D';
import { ControlList } from './ControlList';
import { GamepadView, KeyboardView } from './DeviceViews';
import { useDrive } from './useDrive';
import { usePhysics } from './usePhysics';
import './controls.css';

/** Width of the panel, as controls.css draws it, plus the gap to the window's edge. */
const PANEL = 428 + 12;

/**
 * Control mode of the Robot place (briefs 37, 78): the keyboard and a gamepad drive the
 * robot — each key, button and stick gives the control it is linked to — with physics on
 * unless it is switched off. The panel shows the two devices with their links; the
 * controls themselves, and the connections, are in the outline. Entered and left from the
 * dock; nothing is stored and no hardware moves.
 */
export function ControlsView() {
  const project = useApp((s) => s.project)!;
  const [device, setDevice] = useState<'keyboard' | 'gamepad'>('keyboard');
  const [open, setOpen] = useState<string | null>(null);
  // Physics is on by default (brief 78): the robot is driven as it would really move.
  const [physics, setPhysics] = useState(true);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const drive = useDrive(project, true);
  const sim = useApp((s) => s.simFrame);
  usePhysics(physics, () => setPhysics(false));
  // What the physics did to the robot, beside what it was asked to do: three numbers, each in its own place.
  const stats: [string, string, string][] = !sim || sim.fell ? [] : [['travelled', String(Math.round(Math.hypot(sim.position[0], sim.position[1]))), 'mm'], ['leaning', String(Math.round(sim.tilt)), '°'], ['servos', String(sim.load), '%']];
  const links = project.controls.filter(hasInput).filter((c) => isGamepad(c.input) === (device === 'gamepad'));

  return (
    <div className="controls-place">
      <Assembly3D bare right={PANEL} />
      <aside className="controls-panel float">
        <div className="controls-head">
          <b>Controls</b>
          <div className="seg">
            <button className={device === 'keyboard' ? 'on' : ''} onClick={() => setDevice('keyboard')}>
              <Keyboard size={14} /> Keyboard
            </button>
            <button className={device === 'gamepad' ? 'on' : ''} onClick={() => setDevice('gamepad')}>
              <Gamepad2 size={14} /> Gamepad
            </button>
          </div>
        </div>
        <p className="controls-sum">Keys and sticks, linked to what the robot does. Press one to try it.</p>
        <div className="device">{device === 'keyboard' ? <KeyboardView links={links} drive={drive} /> : <GamepadView links={links} drive={drive} />}</div>
        <div className="binds">
          {project.controls.length === 0 ? (
            <div className="bottom-empty">
              No key is linked yet. “Add” in the outline makes a control — or ask your agent: “link W to Walk forward and Space to stop”.
            </div>
          ) : (
            <ControlList project={project} links={links} live={drive.down} open={open} onOpen={setOpen} />
          )}
        </div>
        <div className="agent-note">
          <Sparkles size={14} />
          <span>Your AI agent sets these links up. Ask it for a new one — “make F wave the front leg”.</span>
        </div>
      </aside>
      <div className="dock float controls-dock">
        <button className="tool on" title="Leave control mode: back to building the robot" onClick={() => setWorkspace('assembly')}>
          <Gamepad2 size={15} /> Controls
        </button>
        <button
          className={`switch ${physics ? 'on' : ''}`}
          title="Gravity, the ground and the strength of the servos, simulated by MuJoCo: the robot stands as it is built and really walks — or slips, or falls. Nothing is stored and no hardware moves."
          onClick={() => setPhysics(!physics)}
        >
          <i /> Physics
        </button>
        <span className="sep" />
        <span className="readout">
          <span className="state">{sim?.fell ? 'It fell over — switch Physics off and on' : drive.readout}</span>
          {stats.map(([what, value, unit]) => (
            <span key={what} className="stat">
              {what} <b>{value}</b> {unit}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
