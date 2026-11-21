import { ChevronDown, ListFilter } from 'lucide-react';
import { useId, useState } from 'react';
import type { AiTask } from '@core/ai/types';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import { TaskIcon } from '../TaskIcon';
import { CAPABILITIES } from './capabilities';
import { pipelineHelp } from './taskInfo';
import './taskPicker.css';

export function PipelineTile({ task, pipeline }: { task: AiTask; pipeline?: string }) {
  const Icon = pipeline === '' ? ListFilter : pipelineHelp(pipeline)?.Icon;
  return (
    <span className={`ai-tile ai-pipeline-tile task-${task}`} aria-hidden>
      {Icon ? <Icon size={16} /> : <TaskIcon task={task} />}
    </span>
  );
}

interface Props {
  task: AiTask;
  pipeline: string;
  allLabel: string;
  disabled: boolean;
  onChange(pipeline: string): void;
}

export function TaskPicker({ task, pipeline, allLabel, disabled, onChange }: Props) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const pipelines = CAPABILITIES[task].pipelines;
  const selected = pipelines.find((item) => item.id === pipeline);
  const help = pipelineHelp(pipeline);
  const close = () => {
    setAnchor(null);
    anchor?.focus({ preventScroll: true });
  };
  const items: MenuItem[] = [{ id: '', label: allLabel }, ...pipelines].map((item) => {
    const info = pipelineHelp(item.id);
    return {
      label: item.label,
      detail: info ? `${info.outcome} ${info.example.input} → ${info.example.output}.` : undefined,
      icon: <PipelineTile task={task} pipeline={item.id} />,
      on: item.id === pipeline,
      run: () => onChange(item.id),
    };
  });

  return (
    <div className="ai-wizard-field" onKeyDown={(event) => { if (event.key === 'Tab' && anchor) close(); }}>
      <span id={`${id}-label`}>Task</span>
      <button
        type="button"
        className="input ai-task-picker-trigger"
        aria-haspopup="menu"
        aria-expanded={!!anchor && !disabled}
        aria-labelledby={`${id}-label ${id}-task`}
        aria-describedby={help ? `${id}-outcome` : undefined}
        disabled={disabled}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !anchor) {
            event.preventDefault();
            setAnchor(event.currentTarget);
          }
        }}
      >
        <PipelineTile task={task} pipeline={pipeline} />
        <span className="ai-task-picker-text">
          <strong id={`${id}-task`}>{selected?.label ?? allLabel}</strong>
          {help ? <small id={`${id}-outcome`}>{help.outcome}</small> : null}
        </span>
        <ChevronDown size={15} className="ai-task-picker-arrow" aria-hidden />
      </button>
      {anchor && !disabled ? <ContextMenu anchor={anchor} title="Filter by task" items={items} close={close} /> : null}
    </div>
  );
}
