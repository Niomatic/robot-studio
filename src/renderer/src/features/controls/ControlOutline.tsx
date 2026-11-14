import { Bluetooth, CircleStop, Cog, Globe, Link2, RadioTower, Trash2, Usb, Waves, Wifi, Zap, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { controlName, describeConnection, describeControl, inputName } from '@core/controls';
import type { ConnectionKind, ControlAction, ControlLink } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import './controls.css';

const ACTION_ICON: Record<ControlAction['kind'], LucideIcon> = { motion: Waves, joint: Cog, stop: CircleStop, command: Zap };
const CONNECTION_ICON: Record<ConnectionKind, LucideIcon> = { wifi: Wifi, bluetooth: Bluetooth, usb: Usb, internet: Globe, radio: RadioTower, other: Link2 };

/**
 * The controls of the robot in its outline (brief 79), under a line of their own: what the
 * robot can be told to do — each with the key that gives it, if one does — and under them
 * the connections, the ways a command reaches it. A click on a row says what it does and
 * lets it be taken away; new ones come from "Add" or from the agent.
 */
export function ControlOutline() {
  const project = useApp((s) => s.project)!;
  const [open, setOpen] = useState<string | null>(null);
  const connections = project.connections ?? [];
  const toggle = (id: string) => setOpen(open === id ? null : id);
  // One line for one thing the robot can be told, however many keys and sticks give it.
  const actions = useMemo(() => {
    const same = new Map<string, ControlLink[]>();
    for (const control of project.controls) {
      const key = `${controlName(project, control)}|${JSON.stringify(control.action)}`;
      same.set(key, [...(same.get(key) ?? []), control]);
    }
    return [...same];
  }, [project]);

  return (
    <div className="panel control-outline">
      <div className="panel-head">
        Controls
        <span className="count">{actions.length}</span>
      </div>
      <div className="panel-body">
        {actions.map(([key, same]) => {
          const control = same[0];
          const Icon = ACTION_ICON[control.action.kind];
          const via = connections.find((c) => same.some((s) => s.via === c.id));
          const inputs = same.flatMap((c) => (c.input ? [inputName(c.input)] : []));
          return (
            <div key={key}>
              <div className={`tree-item ${open === key ? 'selected' : ''}`} style={{ paddingLeft: 12 }} onClick={() => toggle(key)} title={describeControl(project, control)}>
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
        {!project.controls.length && <div className="outline-none">Nothing the robot can be told yet. “Add” makes a control — or ask your agent.</div>}

        <div className="outline-sub">Connections</div>
        {connections.map((connection) => {
          const Icon = CONNECTION_ICON[connection.kind];
          return (
            <div key={connection.id}>
              <div className={`tree-item ${open === connection.id ? 'selected' : ''}`} style={{ paddingLeft: 12 }} onClick={() => toggle(connection.id)} title={describeConnection(project, connection)}>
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
        {!connections.length && <div className="outline-none">None yet: how do commands reach the robot?</div>}
      </div>
    </div>
  );
}
