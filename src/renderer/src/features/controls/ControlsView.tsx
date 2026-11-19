import { Gamepad2, Keyboard, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { hasInput, isGamepad } from '@core/controls';
import { useApp } from '@/state/store';
import { Assembly3D } from '@/features/robot/Assembly3D';
import { ControlList } from './ControlList';
import { GamepadView, KeyboardView } from './DeviceViews';
import { useDrive } from './useDrive';
import { usePhysics } from './usePhysics';
import './controls.css';
import { settingNow } from '@/state/settings';

/** Width of the panel, as controls.css draws it, plus the gap to the window's edge. */
const PANEL = 428 + 12;

/**
 * Control mode of the Robot place (briefs 37, 78): the keyboard and a gamepad drive the
 * robot — each key, button and stick gives the control it is linked to — with physics on
 * unless it is switched off. The panel shows the two devices with their links. The view is
 * the robot's (brief 139): the outline is put away while it is driven, and the dock holds
 * the way out and the Physics switch, nothing else. Entered and left from the dock; nothing
 * is stored and no hardware moves.
 */
export function ControlsView() {
  const project = useApp((s) => s.project)!;
  const [device, setDevice] = useState<'keyboard' | 'gamepad'>('keyboard');
  const [open, setOpen] = useState<string | null>(null);
  // Physics is on by default (brief 78): the robot is driven as it would really move.
  // On or off as the person's settings say (brief 177); on unless they chose otherwise (brief 78).
  const [physics, setPhysics] = useState(() => settingNow('robot.physics'));
  const setWorkspace = useApp((s) => s.setWorkspace);
  const toast = useApp((s) => s.toast);
  const drive = useDrive(project, true);
  const fell = useApp((s) => !!s.simFrame?.fell);
  usePhysics(physics, () => setPhysics(false));
  // The one thing the dock used to say that a person has to be told: why the keys do nothing any more.
  useEffect(() => {
    if (fell) toast('info', 'The robot fell over. Switch Physics off and on to stand it up again.');
  }, [fell, toast]);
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
              No key is linked yet. Leave control mode and “Add” in the outline makes a control — or ask your agent: “link W to Walk forward and Space to stop”.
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
      </div>
    </div>
  );
}
