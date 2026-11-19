import { CodeXml } from 'lucide-react';
import { memo } from 'react';
import type { FlowStep } from '@core/types';
import { curvePath } from './sequencerModel';

interface ActionBlockProps {
  step: FlowStep;
  index: number;
  color: string;
  left: number;
  width: number;
  height: number;
  /** How far through it the motion is (0 … 1), or null when it is not live. */
  progress: number | null;
  open: boolean;
  /** The joints it drives, each as points 0 … 1 over its span. */
  curves: [number, number][][];
  onOpen(index: number): void;
  onSeek(time: number): void;
}

/**
 * One action of the motion (brief 197): a block on its lane from where it starts to where it ends, in the lane's
 * colour, named as the code names it, with the curves of the joints it drives behind its name. Live, it glows and
 * fills as the motion goes through it. A click opens the code behind it; a double-click shows its first moment.
 */
export const ActionBlock = memo(function ActionBlock({ step, index, color, left, width, height, progress, open, curves, onOpen, onSeek }: ActionBlockProps) {
  const live = progress !== null;
  const span = step.span ? `${step.span[0]} … ${step.span[1]} s` : 'not timed';
  const file = step.code?.path;
  return (
    <button
      className={`seq-block${live ? ' live' : ''}${open ? ' open' : ''}${width < 64 ? ' narrow' : ''}`}
      style={{ left, width, height, ['--lane' as string]: color }}
      title={`${step.title}${step.detail ? ` — ${step.detail}` : ''}\n${span}${file ? ` · ${step.code!.partId}/${file}` : ''}\nClick: the code behind it · double-click: show its start`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => onOpen(index)}
      onDoubleClick={() => step.span && onSeek(step.span[0])}
    >
      {curves.length > 0 && (
        <svg className="seq-curves" width={width} height={height} aria-hidden>
          {curves.map((points, i) => (
            <path key={i} d={curvePath(points, width, height)} />
          ))}
        </svg>
      )}
      {live && <span className="seq-fill" style={{ width: `${progress * 100}%` }} />}
      <span className="seq-block-body">
        <b>{step.title}</b>
        {file && width >= 132 && (
          <small>
            <CodeXml size={10} /> {file}
          </small>
        )}
      </span>
    </button>
  );
});
