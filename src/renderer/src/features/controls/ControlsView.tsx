import { BrainCircuit, CarFront, Gamepad2, Hand, Keyboard, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { policiesFor } from '@core/ai/wiring';
import { hasInput, isGamepad } from '@core/controls';
import type { BaseVelocity } from '@core/drivebase';
import { useApp } from '@/state/store';
import { Assembly3D } from '@/features/robot/Assembly3D';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { SensorReadback } from '@/features/simulation/SensorReadback';
import { ControlList } from './ControlList';
import { GamepadView, KeyboardView } from './DeviceViews';
import { DriveBasePanel } from './DriveBasePanel';
import { PolicyPilot } from './PolicyPilot';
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
 * is stored and no hardware moves. A project with a policy for this robot (package AI3) has a
 * third way to drive: the policy moves the servos, and the keys tell it where to go.
 */
export function ControlsView() {
  const project = useApp((s) => s.project)!;
  const [device, setDevice] = useState<'keyboard' | 'gamepad' | 'drive'>(() => project.driveBase ? 'drive' : 'keyboard');
  const [open, setOpen] = useState<string | null>(null);
  // Physics is on by default (brief 78): the robot is driven as it would really move.
  // On or off as the person's settings say (brief 180); on unless they chose otherwise (brief 78).
  const [physics, setPhysics] = useState(() => settingNow('robot.physics'));
  // The robot may be held with the mouse while physics is on (brief 198): on unless it is switched off.
  const [grab, setGrab] = useState(true);
  const [run, setRun] = useState(0);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const toast = useApp((s) => s.toast);
  // A policy of the project drives instead of the linked keys, while it is chosen here (or was asked for from the AI place).
  const policies = useMemo(() => policiesFor(project), [project.aiModels, project.mates]);
  const asked = useApp((s) => s.pilot);
  const pilot = policies.find((m) => m.id === asked) ?? null;
  const hasBase = !!project.driveBase || project.mates.some((mate) => mate.joint?.type === 'continuous');
  const activeDevice = device === 'drive' && !hasBase ? 'keyboard' : device;
  const drive = useDrive(project, !pilot && activeDevice !== 'drive');
  const baseVelocity = useRef<BaseVelocity | undefined>(undefined);
  const fell = useApp((s) => !!s.simFrame?.fell);
  usePhysics(physics, () => setPhysics(false), run, baseVelocity);
  // The one thing the dock used to say that a person has to be told: why the keys do nothing any more.
  useEffect(() => {
    if (fell) toast('info', 'The robot fell over. Pull it up with the mouse, or Stand up puts it on its feet again.');
  }, [fell, toast]);
  const links = project.controls.filter(hasInput).filter((c) => isGamepad(c.input) === (activeDevice === 'gamepad'));

  return (
    <div className="controls-place">
      <Assembly3D bare right={PANEL} grab={physics && grab} />
      <aside className="controls-panel float">
        <div className={`controls-head ${hasBase ? 'has-drive' : ''}`}>
          <b>Controls</b>
          <div className="seg">
            <button className={!pilot && activeDevice === 'keyboard' ? 'on' : ''} onClick={() => (setDevice('keyboard'), useApp.setState({ pilot: null }))}>
              <Keyboard size={14} /> Keyboard
            </button>
            <button className={!pilot && activeDevice === 'gamepad' ? 'on' : ''} onClick={() => (setDevice('gamepad'), useApp.setState({ pilot: null }))}>
              <Gamepad2 size={14} /> Gamepad
            </button>
            {hasBase && (
              <button className={!pilot && activeDevice === 'drive' ? 'on' : ''} onClick={() => (setDevice('drive'), useApp.setState({ pilot: null }))}>
                <CarFront size={14} /> Drive
              </button>
            )}
            {policies.length > 0 && (
              <button className={pilot ? 'on' : ''} title="Let a policy of the AI place drive the robot: it moves the servos by itself, and the keys tell it where to go" onClick={() => useApp.setState({ pilot: policies[0]!.id })}>
                <BrainCircuit size={14} /> Policy
              </button>
            )}
          </div>
        </div>
        <div className="controls-content workspace-dock-scroll">
          {pilot ? (
            <PolicyPilot model={pilot} policies={policies} physics={physics} run={run} />
          ) : activeDevice === 'drive' ? (
            <DriveBasePanel key={project.id} physics={physics} run={run} velocity={baseVelocity} />
          ) : (
            <>
              <p className="controls-sum">Keys and sticks, linked to what the robot does. Press one to try it.</p>
              <div className="device">{activeDevice === 'keyboard' ? <KeyboardView links={links} drive={drive} /> : <GamepadView links={links} drive={drive} />}</div>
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
            </>
          )}
          {!!project.sensors?.length && <SensorReadback sensors={project.sensors} physics={physics} />}
        </div>
      </aside>
      <WorkspaceDock label="Robot control tools">
        <button className="tool on" title="Leave control mode: back to building the robot" onClick={() => setWorkspace('assembly')}>
          <Gamepad2 size={15} /> Controls
        </button>
        <button
          className={`switch ${physics ? 'on' : ''}`}
          title="Gravity, the ground, parts pushing against each other and the strength of the servos, simulated by MuJoCo: the robot stands as it is built and really walks — or slips, or falls, or a leg meets the body. Nothing is stored and no hardware moves."
          onClick={() => setPhysics(!physics)}
        >
          <i /> Physics
        </button>
        {physics && (
          <>
            <div className="sep" />
            <button className={`tool ${grab ? 'on' : ''}`} title="Hold the robot with the mouse: press on any part and pull — it hangs from an elastic band at that point; let go and it falls. Drag beside the robot to turn the view." onClick={() => setGrab(!grab)}>
              <Hand size={15} /> Grab
            </button>
            <button className="tool" title="Stand the robot on its feet again, as it is built" onClick={() => setRun((n) => n + 1)}>
              <RotateCcw size={15} /> Stand up
            </button>
          </>
        )}
      </WorkspaceDock>
    </div>
  );
}
