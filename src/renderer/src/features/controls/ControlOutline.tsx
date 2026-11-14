import { Bluetooth, CircleStop, Cog, Gamepad2, Globe, Link2, Radio, RadioTower, Trash2, Usb, Waves, Wifi, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { controlName, describeConnection, describeControl, inputName } from '@core/controls';
import type { ConnectionKind, ControlAction, ControlLink } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { ControlGroup } from './ControlGroup';
import './controls.css';

const ACTION_ICON: Record<ControlAction['kind'], LucideIcon> = { motion: Waves, joint: Cog, stop: CircleStop, command: Zap };
const CONNECTION_ICON: Record<ConnectionKind, LucideIcon> = { wifi: Wifi, bluetooth: Bluetooth, usb: Usb, internet: Globe, radio: RadioTower, other: Link2 };

type Group = 'controls' | 'connections';
/** Where a row inside a group starts: under its group's icon, like a part under the groups above. */
const INSIDE = 33;

/**
 * The lower part of the robot's outline (briefs 79, 84), under a line of its own: two
 * groups that open with a click, like the robot's groups above them. Controls — what the
 * robot can be told to do, each with the keys that give it — and Connections, the ways a
 * command reaches it. A click on a row inside says what it does and lets it be taken away;
 * new ones come from "Add" or from the agent.
 */
export function ControlOutline() {
  const project = useApp((s) => s.project)!;
  // Both groups start folded, like the robot's.
  const [unfolded, setUnfolded] = useState<ReadonlySet<Group>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const connections = project.connections ?? [];
  const toggle = (id: string) => setOpen(open === id ? null : id);
  const fold = (group: Group) => {
    const next = new Set(unfolded);
    if (!next.delete(group)) next.add(group);
    setUnfolded(next);
  };
  // One line for one thing the robot can be told, however many keys and sticks give it.
  const actions = useMemo(() => {
    const same = new Map<string, ControlLink[]>();
    for (const control of project.controls) {
      const key = `${controlName(project, control)}|${JSON.stringify(control.action)}`;
      same.set(key, [...(same.get(key) ?? []), control]);
    }
    return [...same];
  }, [project]);

  // What is added shows itself: the group it went into opens.
  const count = { controls: project.controls.length, connections: connections.length };
  const had = useRef(count);
  useEffect(() => {
    const grew = (['controls', 'connections'] as const).filter((group) => count[group] > had.current[group]);
    had.current = count;
    if (grew.length) setUnfolded((was) => new Set([...was, ...grew]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count.controls, count.connections]);

  return (
    <div className="panel control-outline">
      <div className="panel-body">
        <ControlGroup
          icon={Gamepad2}
          label="Controls"
          what="What the robot can be told to do — each with the keys and sticks that give it."
          count={actions.length}
          open={unfolded.has('controls')}
          onToggle={() => fold('controls')}
          none="Nothing the robot can be told yet. “Add” makes a control — or ask your agent."
        >
          {actions.map(([key, same]) => {
            const control = same[0];
            const Icon = ACTION_ICON[control.action.kind];
            const via = connections.find((c) => same.some((s) => s.via === c.id));
            const inputs = same.flatMap((c) => (c.input ? [inputName(c.input)] : []));
            return (
              <div key={key}>
                <div className={`tree-item ${open === key ? 'selected' : ''}`} style={{ paddingLeft: INSIDE }} onClick={() => toggle(key)} title={describeControl(project, control)}>
                  <Icon size={14} className={`control-icon ${control.action.kind}`} />
                  <span className="name">{controlName(project, control)}</span>
                  {inputs.map((input) => (
                    <span key={input} className="kc sm">
                      {input.replace(/^Pad /, '')}
                    </span>
                  ))}
                </div>
                {open === key && (
                  <div className="outline-more">
                    <p>
                      It {describeControl(project, control)}.{inputs.length ? ` From this window: ${inputs.join(', ')}.` : ' No key gives it from this window.'}
                      {via ? ` It arrives over ${via.name}.` : ''}
                    </p>
                    <button className="btn ghost sm" title="Take this control away" onClick={() => same.forEach((c) => void dispatch({ type: 'control.remove', control: c.id }))}>
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </ControlGroup>

        <ControlGroup
          icon={Radio}
          label="Connections"
          what="How commands reach the robot — Wi-Fi, Bluetooth, a cable, a server, a radio link."
          count={connections.length}
          open={unfolded.has('connections')}
          onToggle={() => fold('connections')}
          none="None yet: how do commands reach the robot? “Add” makes one."
        >
          {connections.map((connection) => {
            const Icon = CONNECTION_ICON[connection.kind];
            return (
              <div key={connection.id}>
                <div className={`tree-item ${open === connection.id ? 'selected' : ''}`} style={{ paddingLeft: INSIDE }} onClick={() => toggle(connection.id)} title={describeConnection(project, connection)}>
                  <Icon size={14} className="control-icon" />
                  <span className="name">{connection.name}</span>
                  <span className="ref">{connection.controller ?? ''}</span>
                </div>
                {open === connection.id && (
                  <div className="outline-more">
                    <p>
                      {describeConnection(project, connection)}.{connection.note ? ` ${connection.note}` : ''}
                    </p>
                    <button className="btn ghost sm" title="Take this connection away" onClick={() => void dispatch({ type: 'connection.remove', connection: connection.id })}>
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </ControlGroup>
      </div>
    </div>
  );
}
