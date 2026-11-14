import { CircleStop, Cog, Trash2, Waves } from 'lucide-react';
import { describeControl, inputName, type KeyedControl } from '@core/controls';
import type { Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';

const MODE = { hold: 'while held', once: 'once' } as const;

/** Every link of one device as a line: the input, what it does, and how. A click says more. */
export function ControlList({ project, links, live, open, onOpen }: { project: Project; links: KeyedControl[]; live: string[]; open: string | null; onOpen(id: string | null): void }) {
  const setWorkspace = useApp((s) => s.setWorkspace);
  const setPlayingMotion = useApp((s) => s.setPlayingMotion);
  if (!links.length) return <div className="bottom-empty">Nothing on this device is linked yet.</div>;
  return (
    <>
      {links.map((link) => {
        const { action } = link;
        const motion = action.kind === 'motion' ? project.motions.find((m) => m.id === action.motion) : undefined;
        const name = action.kind === 'stop' ? 'Stop and stand' : action.kind === 'command' ? (link.label ?? action.send) : action.kind === 'motion' ? (motion?.name ?? action.motion) : describeControl(project, link).replace(/^moves /, '').replace(/ each press$/, '');
        return (
          <div key={link.id}>
            <div className={`bind ${live.includes(link.input) ? 'live' : ''}`} onClick={() => onOpen(open === link.id ? null : link.id)}>
              <span className="kc">{inputName(link.input).replace(/^Pad /, '')}</span>
              <span className={`what ${action.kind}`}>
                {action.kind === 'joint' ? <Cog size={15} /> : action.kind === 'stop' ? <CircleStop size={15} /> : <Waves size={15} />}
                {name}
              </span>
              <span className="mode">{action.kind === 'motion' ? MODE[action.mode] : action.kind === 'joint' ? 'each press' : 'once'}</span>
            </div>
            {open === link.id && (
              <div className="bind-more">
                <p>
                  {inputName(link.input)} {describeControl(project, link)}.{' '}
                  {action.kind === 'joint' ? 'One motor, on its own — good for checking which way a servo turns.' : action.kind === 'motion' ? 'A whole motion: every joint it moves, together.' : 'Whatever is playing ends and the robot stands as it is built.'}
                </p>
                <div className="row">
                  {motion && (
                    <a
                      className="link"
                      onClick={() => {
                        setPlayingMotion(motion.id);
                        setWorkspace('motion');
                      }}
                    >
                      See its flow in Motion
                    </a>
                  )}
                  <span className="grow" />
                  <button className="btn ghost sm" title="Take this link away" onClick={() => void dispatch({ type: 'control.remove', control: link.id })}>
                    <Trash2 size={13} /> Remove
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
