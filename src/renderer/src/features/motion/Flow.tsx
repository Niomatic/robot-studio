import { ChevronRight, CodeXml, Repeat, X } from 'lucide-react';
import { Fragment, useState } from 'react';
import { hasInput, inputName } from '@core/controls';
import { codeOf, liveStep } from '@core/flow';
import type { Motion } from '@core/types';
import { useApp } from '@/state/store';
import './flow.css';

/**
 * A motion as a flow (brief 38): what starts it, the steps it goes through, what ends
 * it. The step the robot is in is lit while the motion plays; a click on a step shows
 * the code that does it, as it stands in the controller's file now.
 */
export function Flow({ motion, time, watching }: { motion: Motion; time: number; watching: boolean }) {
  const project = useApp((s) => s.project)!;
  const openCode = useApp((s) => s.openCode);
  const [open, setOpen] = useState<number | null>(null);
  const steps = motion.flow?.steps ?? [];
  const live = watching ? liveStep(motion, time) : -1;
  // The keys and sticks that play this motion: they are what "starts" it for a person.
  const inputs = project.controls.filter(hasInput).filter((c) => c.action.kind === 'motion' && c.action.motion === motion.id).map((c) => inputName(c.input));
  const shown = open !== null ? steps[open] : undefined;
  const code = shown ? codeOf(project, shown) : null;

  return (
    <div className="mflow">
      {shown && (
        <div className="mflow-code float">
          <div className="mflow-code-head">
            <CodeXml size={14} />
            {shown.code ? (
              <b>
                {shown.code.partId} · {shown.code.path}
              </b>
            ) : (
              <b>No code yet</b>
            )}
            <span className="muted">behind “{shown.title}”</span>
            <span className="grow" />
            {code && (
              <button className="btn ghost sm" onClick={() => openCode({ partId: code.partId, path: code.path, line: code.line })}>
                Open in Code
              </button>
            )}
            <button className="icon-btn sm" title="Close" onClick={() => setOpen(null)}>
              <X size={14} />
            </button>
          </div>
          {code ? (
            <pre>
              {code.lines.map((text, i) => (
                <div key={i} className={code.first + i === code.line ? 'at' : ''}>
                  <span>{code.first + i}</span>
                  {text || ' '}
                </div>
              ))}
            </pre>
          ) : (
            <p className="desc" style={{ margin: 0 }}>
              {shown.code ? 'The code this step pointed at has been rewritten: the text is no longer in that file. Ask your agent to point the step at it again.' : 'This step is not tied to code. Ask your agent which code does it — it can point the step there.'}
            </p>
          )}
        </div>
      )}
      {steps.map((step, i) => (
        <Fragment key={i}>
          {i > 0 && <ChevronRight className="mflow-arrow" size={14} />}
          <button className={`mflow-box ${step.kind} ${i === live ? 'live' : ''} ${open === i ? 'open' : ''}`} title="Show the code behind this step" onClick={() => setOpen(open === i ? null : i)}>
            <b>{step.title}</b>
            <small>{step.kind === 'start' && inputs.length ? inputs.join(' · ') : (step.detail ?? '')}</small>
          </button>
        </Fragment>
      ))}
      {motion.loop && (
        <span className="mflow-loop" title="The steps repeat for as long as the motion is asked for">
          <Repeat size={12} /> repeats
        </span>
      )}
    </div>
  );
}
