import { AlertTriangle, ArrowRight, Check, CircleAlert, CircleDashed } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AI_FORMAT_INFO, AI_TASKS, AI_TASK_INFO, bytesText, modelBytes, originText, parametersText } from '@core/ai/models';
import type { AiModel, AiTask } from '@core/ai/types';
import { useApp, useLookup } from '@/state/store';
import { modelStages, type ModelFinding, type StageId } from '../aiModel';
import { TaskTile } from '../TaskIcon';
import type { Models } from '../useModels';
import { InCode } from './InCode';
import { ModelFiles } from './ModelFiles';
import { ModelSignature } from './ModelSignature';
import { PlayIt } from './PlayIt';
import { RunsOn } from './RunsOn';
import { TryIt } from './TryIt';

const scrollTo = (id: StageId | 'files') => document.getElementById(`ai-block-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** A text of the model that is saved when the person leaves the field or presses Enter. */
function Saved({ value, onSave, className, placeholder, area = false }: { value: string; onSave(next: string): void; className: string; placeholder: string; area?: boolean }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const save = () => {
    if (text.trim() !== value) onSave(text.trim());
  };
  if (area) return <textarea className={className} value={text} placeholder={placeholder} rows={2} dir="auto" onChange={(e) => setText(e.target.value)} onBlur={save} />;
  return <input className={className} value={text} placeholder={placeholder} dir="auto" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}

/**
 * One model, on one page (brief 220): what it is, its way into the robot as a strip of steps, what it reads and gives,
 * trying it here, the computer it runs on, what that computer's code is given, and its files.
 */
export function ModelSheet({ model, findings, tools }: { model: AiModel; findings: ModelFinding[]; tools: Models }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const stages = modelStages(project, lookup, model, findings, tools.runtimes?.filter((r) => r.installed).flatMap((r) => r.formats));
  const facts = [
    { label: 'Format', value: AI_FORMAT_INFO[model.format].label, note: model.opset !== undefined ? `opset ${model.opset}` : model.architecture },
    { label: 'Parameters', value: model.parameters !== undefined ? parametersText(model.parameters) : '—', note: model.precision },
    { label: 'Size', value: bytesText(modelBytes(model)), note: `${model.files.length} file${model.files.length === 1 ? '' : 's'}` },
    { label: 'Licence', value: model.license ?? '—', note: model.license ? undefined : 'not stated' },
  ];
  return (
    <section className="float ai-sheet">
      <header className="ai-head">
        <TaskTile task={model.task} large />
        <div className="ai-head-text">
          <Saved className="ai-name" value={model.name} placeholder="Name" onSave={(name) => name && void tools.set(model.id, { name })} />
          <div className="ai-origin">
            {model.origin.kind === 'hub' ? (
              <a href={`https://huggingface.co/${model.origin.repo}`} target="_blank" rel="noreferrer" title="Open its page on Hugging Face">
                {originText(model.origin)}
              </a>
            ) : (
              originText(model.origin)
            )}
            {model.producer && <span> · written by {model.producer}</span>}
          </div>
        </div>
        <select className="input ai-task" value={model.task} title={AI_TASK_INFO[model.task].what} onChange={(e) => void tools.set(model.id, { task: e.target.value as AiTask })}>
          {AI_TASKS.map((task) => (
            <option key={task} value={task}>
              {AI_TASK_INFO[task].label}
            </option>
          ))}
        </select>
      </header>

      <nav className="ai-stages" aria-label="Its way into the robot">
        {stages.map((stage, i) => (
          <button key={stage.id} className={`ai-stage ${stage.state}`} onClick={() => scrollTo(stage.id === 'source' ? 'files' : stage.id)}>
            <span className="ai-stage-mark">{stage.state === 'done' ? <Check size={13} /> : stage.state === 'wrong' ? <CircleAlert size={13} /> : <CircleDashed size={13} />}</span>
            <span className="ai-stage-text">
              <b>{stage.label}</b>
              <small>{stage.says}</small>
            </span>
            {i < stages.length - 1 && <ArrowRight size={14} className="ai-stage-arrow" />}
          </button>
        ))}
      </nav>

      <div className="ai-body">
        {findings.map((finding, i) => (
          <p key={i} className={`ai-finding ${finding.severity}`}>
            <AlertTriangle size={14} /> {finding.message}
          </p>
        ))}

        <div className="ai-facts">
          {facts.map((fact) => (
            <div key={fact.label} className="ai-fact">
              <small>{fact.label}</small>
              <b>{fact.value}</b>
              {fact.note && <span>{fact.note}</span>}
            </div>
          ))}
        </div>
        <Saved area className="input ai-description" value={model.description ?? ''} placeholder="What this model does, and what it was trained on" onSave={(description) => void tools.set(model.id, { description: description || null })} />

        <ModelSignature model={model} />
        <TryIt model={model} tools={tools} />
        <PlayIt model={model} tools={tools} />
        <RunsOn model={model} tools={tools} />
        <InCode model={model} />
        <ModelFiles model={model} tools={tools} />
      </div>
    </section>
  );
}
