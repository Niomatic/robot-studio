import { CodeXml, SkipBack, X } from 'lucide-react';
import { codeOf } from '@core/flow';
import type { FlowStep } from '@core/types';
import { useApp } from '@/state/store';

interface CodeCardProps {
  step: FlowStep;
  color: string;
  /** Where the card stands over the sequencer, px from its left. */
  left: number;
  onSeek(time: number): void;
  onClose(): void;
}

/**
 * The code behind an action (briefs 38, 197), as it stands in the controller's file now: what the block is in the
 * robot's software. It floats over the robot, above the block it was opened from.
 */
export function CodeCard({ step, color, left, onSeek, onClose }: CodeCardProps) {
  const project = useApp((s) => s.project)!;
  const openCode = useApp((s) => s.openCode);
  const code = codeOf(project, step);
  const kind = step.kind === 'start' ? 'Starts it' : step.kind === 'end' ? 'Ends it' : (step.lane ?? 'Robot');
  return (
    <div className="seq-card float" style={{ left, ['--lane' as string]: color }} onPointerDown={(e) => e.stopPropagation()}>
      <div className="seq-card-head">
        <span className="seq-card-lane">{kind}</span>
        <b>{step.title}</b>
        {step.span && (
          <span className="seq-card-span">
            {step.span[0]} – {step.span[1]} s
          </span>
        )}
        <span className="grow" />
        {step.span && (
          <button className="icon-btn sm" title="Show the moment it starts" onClick={() => onSeek(step.span![0])}>
            <SkipBack size={13} />
          </button>
        )}
        <button className="icon-btn sm" title="Close" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      {step.detail && <p className="seq-card-detail">{step.detail}</p>}
      <div className="seq-card-file">
        <CodeXml size={13} />
        {step.code ? (
          <span>
            {step.code.partId} · <b>{step.code.path}</b>
            {code && <> · line {code.line}</>}
          </span>
        ) : (
          <span>No code yet</span>
        )}
        <span className="grow" />
        {code && (
          <button className="btn ghost sm" onClick={() => openCode({ partId: code.partId, path: code.path, line: code.line })}>
            Open in Code
          </button>
        )}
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
        <p className="seq-card-detail">
          {step.code ? 'The code this action pointed at has been rewritten: the text is no longer in that file. Ask your agent to point the action at it again.' : 'This action is not tied to code. Ask your agent which code does it — it can point the action there.'}
        </p>
      )}
    </div>
  );
}
