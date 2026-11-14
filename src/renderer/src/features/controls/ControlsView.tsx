import { Gamepad2, Keyboard, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { isGamepad } from '@core/controls';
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
 * The Controls place (brief 37): the keyboard and a gamepad, with what each key, button
 * and stick is linked to — a motion, or one motor — and "Test drive" to try them on the
 * robot. The links are set up by the AI agent (set_control); here they are seen, tried
 * and, if need be, taken away.
 */
export function ControlsView() {
  const project = useApp((s) => s.project)!;
  const [device, setDevice] = useState<'keyboard' | 'gamepad'>('keyboard');
  const [driving, setDriving] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [physics, setPhysics] = useState(false);
  const drive = useDrive(project, driving);
  const sim = useApp((s) => s.simFrame);
  usePhysics(driving && physics, () => setPhysics(false));
  // What the physics did to the robot, beside what it was asked to do.
  const outcome = !sim ? '' : sim.fell ? ' · it fell over — switch Physics off and on to stand it up' : ` · ${Math.round(Math.hypot(sim.position[0], sim.position[1]))} mm travelled · leaning ${Math.round(sim.tilt)}° · servos at ${sim.load} %`;
  const links = project.controls.filter((c) => isGamepad(c.input) === (device === 'gamepad'));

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
              No input is linked yet. Ask your agent — for example: “link W to Walk forward and Space to stop”.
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
        <button className={`switch ${driving ? 'on' : ''}`} title="While on, the keyboard and the gamepad play their links on the robot. Nothing is stored and no hardware moves." onClick={() => setDriving(!driving)}>
          <i /> Test drive
        </button>
        <button
          className={`switch ${physics && driving ? 'on' : ''}`}
          disabled={!driving}
          title="Gravity, the ground and the strength of the servos, simulated by MuJoCo: the robot stands as it is built and really walks — or slips, or falls. Nothing is stored and no hardware moves."
          onClick={() => setPhysics(!physics)}
        >
          <i /> Physics
        </button>
        <span className="sep" />
        <span className="hint">
          {drive.readout}
          {outcome}
        </span>
      </div>
    </div>
  );
}
