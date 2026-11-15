import { Gamepad2, Play } from 'lucide-react';
import { useMemo } from 'react';
import { controlName, describeControl, hasInput, inputName, isGamepad } from '@core/controls';
import type { ControlAction, ControlLink, Project } from '@core/types';
import { ACTION_ICON, CONNECTION_ICON } from '@/features/controls/icons';
import { useApp } from '@/state/store';
import { Block, FileLink, Page, Stats, fileOf, type OverviewProps } from './blocks';

/** What happens when a control is given, in a sentence a newcomer understands. */
function effect(action: ControlAction): string {
  if (action.kind === 'motion') return action.mode === 'hold' ? 'Every joint of the motion moves together for as long as it is held; letting go ends it.' : 'The whole motion plays once for each press.';
  if (action.kind === 'joint') return 'One motor on its own — the way to check which way a servo turns.';
  if (action.kind === 'stop') return 'Whatever is playing ends, and the robot stands as it is built.';
  return 'The board runs its own code for it — a lamp, a sound, an algorithm — so nothing in the 3D view moves.';
}

const KIND: Record<ControlAction['kind'], string> = { motion: 'Motion', joint: 'One motor', stop: 'Stop', command: 'Board command' };

/** The keys, buttons and sticks that give a control, as caps. */
export function InputCaps({ inputs }: { inputs: string[] }) {
  if (!inputs.length) return <span className="pv-key none">No key — over a connection only</span>;
  return (
    <span className="pv-keys">
      {inputs.map((input) => (
        <kbd key={input} className={`pv-key ${isGamepad(input) ? 'pad' : ''}`}>
          {isGamepad(input) && <Gamepad2 size={12} />}
          {inputName(input).replace(/^Pad /, '')}
        </kbd>
      ))}
    </span>
  );
}

/** One line for one thing the robot can be told, however many keys and sticks give it. */
export function sameControls(project: Project): ControlLink[][] {
  const same = new Map<string, ControlLink[]>();
  for (const control of project.controls) {
    const key = `${controlName(project, control)}|${JSON.stringify(control.action)}|${control.via ?? ''}`;
    same.set(key, [...(same.get(key) ?? []), control]);
  }
  return [...same.values()];
}

/** The controls file: every control as a card — what gives it, what it does and what then happens. */
export function ControlsOverview({ listing, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const groups = useMemo(() => sameControls(project), [project]);
  const connections = project.connections ?? [];
  const inputs = project.controls.filter(hasInput);

  return (
    <Page lead="What the robot can be told to do. A key, a gamepad button or a stick gives a control from the window; over a connection, the robot is sent the same command.">
      <div className="pv-actions">
        <button className="btn primary" onClick={() => setWorkspace('controls')}>
          <Gamepad2 size={14} /> Try them on the robot
        </button>
      </div>
      <Stats
        items={[
          { value: groups.length, label: groups.length === 1 ? 'control' : 'controls' },
          { value: inputs.filter((c) => !isGamepad(c.input)).length, label: 'on keys' },
          { value: inputs.filter((c) => isGamepad(c.input)).length, label: 'on a gamepad' },
          { value: connections.length, label: connections.length === 1 ? 'connection' : 'connections' },
        ]}
      />
      <Block title="Controls" flat>
        {groups.length ? (
          <div className="pv-cards">
            {groups.map((links) => {
              const control = links[0];
              const { action } = control;
              const Icon = ACTION_ICON[action.kind];
              const via = connections.find((c) => c.id === control.via);
              const ViaIcon = via ? CONNECTION_ICON[via.kind] : null;
              const motion = action.kind === 'motion' ? project.motions.find((m) => m.id === action.motion) : undefined;
              const sentence = describeControl(project, control);
              return (
                <article key={control.id} className={`pv-control kind-${action.kind}`}>
                  <header>
                    <InputCaps inputs={links.flatMap((l) => (l.input ? [l.input] : []))} />
                    <span className="pv-kind">
                      <Icon size={13} />
                      {KIND[action.kind]}
                    </span>
                  </header>
                  <h4>{controlName(project, control)}</h4>
                  <p className="pv-does">{sentence[0].toUpperCase() + sentence.slice(1)}.</p>
                  <p className="pv-effect">{effect(action)}</p>
                  {(motion || via || action.kind === 'command') && (
                    <footer>
                      {motion && (
                        <FileLink path={fileOf.motion(listing, motion.id)} go={go}>
                          <Play size={11} /> {motion.name}
                        </FileLink>
                      )}
                      {action.kind === 'command' && action.file && (
                        <FileLink path={fileOf.code(listing, action.controller, action.file)} go={go}>
                          <span className="mono">{action.file}</span>
                        </FileLink>
                      )}
                      {via && ViaIcon && (
                        <FileLink path={fileOf.kind(listing, 'connections')} go={go} title={`Arrives by ${via.name}`}>
                          <ViaIcon size={11} /> by {via.name}
                        </FileLink>
                      )}
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="pv-card">
            <div className="pv-none">No controls yet. An agent defines them (set_control), or Add → Control in the Robot place.</div>
          </div>
        )}
      </Block>
    </Page>
  );
}
