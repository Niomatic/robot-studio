import { AlertTriangle, Check, CircleAlert, CircleDashed, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AiDestination } from '@core/ai/destinations';
import { AI_FORMAT_INFO, AI_TASKS, AI_TASK_INFO, bytesText, modelBytes, originText, parametersText } from '@core/ai/models';
import { isStatusLightExample } from '@core/ai/statusLight';
import type { AiModel, AiTask } from '@core/ai/types';
import { useApp, useLookup } from '@/state/store';
import { modelStages, type ModelFinding } from '../aiModel';
import { LifecyclePanel } from '../lifecycle/LifecyclePanel';
import { StatusLightWalkthrough } from '../lifecycle/StatusLightWalkthrough';
import { TaskTile } from '../TaskIcon';
import type { Models } from '../useModels';
import { InCode } from './InCode';
import { ModelFiles } from './ModelFiles';
import { ModelSignature } from './ModelSignature';
import { PlayIt } from './PlayIt';
import { RunsOn } from './RunsOn';
import { StatusLightTest } from './StatusLightTest';
import { TryIt } from './TryIt';

const tabs = [
  { id: 'story', label: 'How it works' }, { id: 'lifecycle', label: 'Lifecycle & deployment' },
  { id: 'test', label: 'Test' }, { id: 'robot', label: 'Use on robot' }, { id: 'details', label: 'Details' },
] as const;

function Saved({ value, onSave, area = false }: { value: string; onSave(value: string): void; area?: boolean }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => {
    const next = draft.trim();
    if (!area && !next) setDraft(value);
    else if (next !== value) onSave(next);
  };
  return area
    ? <textarea className="input ai-description" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} rows={2} dir="auto" />
    : <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} dir="auto" />;
}

export function ModelSheet({ model, findings, tools, initialDeployment }: {
  model: AiModel; findings: ModelFinding[]; tools: Models; initialDeployment?: AiDestination['kind'];
}) {
  const sample = isStatusLightExample(model);
  const [selected, setTab] = useState<(typeof tabs)[number]['id']>(initialDeployment ? 'lifecycle' : sample ? 'story' : 'test');
  const [destinationKind, setDestinationKind] = useState(initialDeployment === 'workstation' ? undefined : initialDeployment);
  const tab = selected === 'story' && !sample ? 'test' : selected;
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const stages = modelStages(project, lookup, model, findings, tools.runtimes?.filter((r) => r.installed).flatMap((r) => r.formats));
  const facts = [
    { label: 'Format', value: AI_FORMAT_INFO[model.format].label, note: model.opset !== undefined ? 'opset ' + model.opset : model.architecture },
    { label: 'Parameters', value: model.parameters !== undefined ? parametersText(model.parameters) : '—', note: model.precision },
    { label: 'Size', value: bytesText(modelBytes(model)) },
    { label: 'Licence', value: model.license ?? 'Not stated' },
  ];

  return (
    <section className="ai-model-page">
      <header className="ai-model-header">
        <TaskTile task={model.task} large />
        <div>
          <h1>{model.name}</h1>
          <div className="ai-origin">
            {model.origin.kind === 'hub' ? <a href={'https://huggingface.co/' + model.origin.repo} target="_blank" rel="noreferrer">{originText(model.origin)}</a> : originText(model.origin)}
          </div>
        </div>
      </header>
      <div className="ai-model-tabs" role="group" aria-label="Model sections">
        {tabs.filter(({ id }) => id !== 'story' || sample).map(({ id, label }) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setDestinationKind(undefined); setTab(id); }}>{label}</button>)}
      </div>

      {findings.map((finding, i) => <p key={i} className={'ai-finding ' + finding.severity}><AlertTriangle size={15} aria-hidden />{finding.message}</p>)}

      {tab === 'story' && <StatusLightWalkthrough model={model} tools={tools} onDeployment={() => setTab('lifecycle')} />}
      {tab === 'lifecycle' && <LifecyclePanel model={model} tools={tools} initialDestinationKind={destinationKind} />}

      <div className="ai-model-panel" hidden={tab !== 'test'}>
        {sample ? <StatusLightTest model={model} tools={tools} onAssign={() => setTab('robot')} /> : (
          <section className="ai-panel">
            <h2>{model.wiring ? 'Test movement in simulation' : 'Runtime check'}</h2>
            {!tools.runtimes && <p role="status">Checking local runtimes…</p>}
            {model.wiring && <PlayIt model={model} tools={tools} />}
            {model.wiring ? <details className="ai-detail-group"><summary>Advanced tensor check</summary><TryIt model={model} tools={tools} /></details>
              : <>
                <p className="ai-info"><Info size={15} aria-hidden /> Use numeric inputs to check that the model loads and returns outputs here.</p>
                <TryIt model={model} tools={tools} />
              </>}
          </section>
        )}
      </div>

      {tab === 'robot' && <div className="ai-two-columns ai-model-panel">
        <div className="ai-panel"><RunsOn model={model} tools={tools} /></div>
        <div className="ai-panel"><InCode model={model} /></div>
      </div>}

      {tab === 'details' && <div className="ai-panel ai-model-panel">
        <h2>Model facts</h2>
        <div className="ai-model-edit">
          <label>Model name<Saved value={model.name} onSave={(name) => name && void tools.set(model.id, { name })} /></label>
          <label>Purpose<select className="input" value={model.task} title={AI_TASK_INFO[model.task].what} onChange={(e) => void tools.set(model.id, { task: e.target.value as AiTask })}>
            {AI_TASKS.map((task) => <option key={task} value={task}>{AI_TASK_INFO[task].label}</option>)}
          </select></label>
          <label>Description<Saved area value={model.description ?? ''} onSave={(description) => void tools.set(model.id, { description: description || null })} /></label>
        </div>
        <div className="ai-facts">
          {facts.map((fact) => <div className="ai-fact" key={fact.label}><small>{fact.label}</small><b title={fact.value}>{fact.value}</b>{fact.note && <span>{fact.note}</span>}</div>)}
        </div>
        <details className="ai-detail-group"><summary>Inputs and outputs</summary><ModelSignature model={model} /></details>
        <details className="ai-detail-group"><summary>Files and source</summary><ModelFiles model={model} tools={tools} /></details>
        <details className="ai-detail-group">
          <summary>Project status</summary>
          <ul className="ai-model-readiness">
            {stages.map((stage) => {
              const Icon = stage.state === 'done' ? Check : stage.state === 'wrong' ? CircleAlert : CircleDashed;
              return <li key={stage.id}><Icon size={15} aria-hidden /><b>{stage.label}</b><span>{stage.says}</span></li>;
            })}
          </ul>
        </details>
      </div>}
    </section>
  );
}
