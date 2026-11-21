import { CircleAlert, Info, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { AI_FORMAT_INFO, AI_TASKS, bytesText, formatOfFile, mainFile, MAX_AI_BYTES, MAX_AI_MODEL_FILES, modelBytes } from '@core/ai/models';
import type { AiFormat, AiModel, AiTask } from '@core/ai/types';
import type { RuntimeState } from '@core/ai/trial';
import { CAPABILITIES, pipelineLabel, type ModelChoice } from './capabilities';
import type { LocalModelSource } from './ModelCatalog';
import { ModelExample } from './ModelPurpose';

export interface HubHit {
  repo: string;
  pipeline?: string;
  task: AiTask;
  gated: boolean;
  library?: string;
  downloads?: number;
  tags?: string[];
}

export interface ModelFile {
  path: string;
  bytes: number;
}

export interface HubRepo extends HubHit {
  revision: string;
  license?: string;
  description?: string;
  files: ModelFile[];
  suggested: string[];
  url: string;
}

export interface LocalModelPreview {
  name: string;
  format: AiFormat;
  main: string;
  files: ModelFile[];
  missing?: string[];
}

export type Review =
  | { kind: 'local'; local: LocalModelSource; preview: LocalModelPreview }
  | { kind: 'hub'; repo: HubRepo; choice: ModelChoice }
  | { kind: 'catalog'; choice: ModelChoice };

export function reviewedHubFiles(repo: HubRepo, selected: ReadonlySet<string>, models: readonly AiModel[]) {
  const files = repo.files.filter((file) => selected.has(file.path));
  const existing = models.find((model) => model.origin.kind === 'hub' && model.origin.repo === repo.repo);
  const kept = existing?.files.filter((file) => !selected.has(file.path)) ?? [];
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const otherBytes = models.reduce((sum, model) => sum + (model.id === existing?.id ? 0 : modelBytes(model)), 0);
  return {
    files,
    existing,
    bytes,
    overBytes: bytes + otherBytes + kept.reduce((sum, file) => sum + file.bytes, 0) > MAX_AI_BYTES,
    overFiles: files.length + kept.length > MAX_AI_MODEL_FILES,
  };
}

const facts = (items: { label: string; value: ReactNode }[]) => (
  <dl className="ai-wizard-facts">{items.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);

function RuntimeNote({ format, runtimes }: { format: AiFormat; runtimes: RuntimeState[] | null }) {
  if (runtimes === null) return <p className="ai-wizard-muted">Checking the runtimes on this computer…</p>;
  const runtime = runtimes.find((entry) => entry.formats.includes(format) && entry.installed);
  return runtime
    ? <p className="ai-wizard-notice"><Info size={16} aria-hidden /> {runtime.name} can check this format locally. Model-specific adapters handle pictures and audio.</p>
    : <p className="ai-wizard-notice attention"><CircleAlert size={16} aria-hidden /> This format needs a separate runtime to run.</p>;
}

interface ReviewProps {
  review: Review;
  name: string;
  task: AiTask;
  selected: ReadonlySet<string>;
  models: readonly AiModel[];
  runtimes: RuntimeState[] | null;
  busy: boolean;
  onName(name: string): void;
  onTask(task: AiTask): void;
  onToggleFile(path: string): void;
}

export function ModelReview(props: ReviewProps) {
  const { review, name, task, selected, models, runtimes, busy } = props;
  if (review.kind === 'catalog') {
    const { choice } = review;
    return (
      <div className="ai-wizard-columns">
        <section className="ai-wizard-panel">
          <h2>{choice.kind === 'example' ? 'Included with the example' : 'What this route needs'}</h2>
          {choice.kind === 'example' ? (
            facts([{ label: 'Source', value: choice.source }, { label: 'Task', value: 'Image classification' }, { label: 'Format', value: 'ONNX' }, { label: 'Network', value: 'Runs offline' }])
          ) : (
            <>
              <p className="ai-wizard-notice attention"><Info size={16} aria-hidden /> {choice.requirement}</p>
              {'repo' in choice ? <a className="link" href={`https://huggingface.co/${choice.repo}`} target="_blank" rel="noreferrer">Open model card on Hugging Face</a> : null}
            </>
          )}
        </section>
        <aside className="ai-wizard-panel">
          <h2>{choice.kind === 'example' ? 'After adding' : 'Model facts'}</h2>
          <ModelExample choice={choice} />
          {choice.kind === 'example' ? (
            <>
              <p className="ai-wizard-muted">Test the included green and amber images on this computer. A robot controller is optional.</p>
              <RuntimeNote format="onnx" runtimes={runtimes} />
            </>
          ) : facts([{ label: 'Task', value: pipelineLabel(choice.task, choice.pipeline) }, { label: 'Source', value: choice.source }])}
        </aside>
      </div>
    );
  }

  const hub = review.kind === 'hub' ? review.repo : null;
  const local = review.kind === 'local' ? review.preview : null;
  const hubSelection = hub ? reviewedHubFiles(hub, selected, models) : null;
  const files = local?.files ?? hub?.files ?? [];
  const format = local?.format ?? (hubSelection ? mainFile(hubSelection.files)?.format : null);
  const size = hubSelection?.bytes ?? files.reduce((sum, file) => sum + file.bytes, 0);
  return (
    <div className="ai-wizard-columns">
      <section className="ai-wizard-panel">
        <h2>Included with the model</h2>
        {facts([
          { label: 'Source', value: review.kind === 'local' ? review.local.path : hub?.repo },
          { label: 'Format', value: format ? AI_FORMAT_INFO[format].label : 'Choose a model file' },
          { label: 'Size', value: bytesText(size) },
          ...(hub ? [
            { label: 'Task', value: review.kind === 'hub' ? pipelineLabel(review.choice.task, review.choice.pipeline) : '' },
            { label: 'Licence', value: hub.license || 'Unspecified' },
            { label: 'Revision', value: <code title={hub.revision}>{hub.revision.slice(0, 12)}</code> },
          ] : []),
        ])}
        {hub?.gated ? (
          <p className="ai-wizard-notice attention"><Lock size={16} aria-hidden /> The publisher requires an account agreement. Get the files on Hugging Face and import them from this computer.</p>
        ) : null}
        {hub ? <a className="link" href={hub.url} target="_blank" rel="noreferrer">Open model card on Hugging Face</a> : null}
        <details className="ai-wizard-file-list">
          <summary>Files and source · {hubSelection?.files.length ?? files.length} selected</summary>
          <ul>
            {files.map((file) => (
              <li key={file.path}>
                {hub ? (
                  <label><input type="checkbox" checked={selected.has(file.path)} disabled={busy || hub.gated} onChange={() => props.onToggleFile(file.path)} /><span title={file.path}>{file.path}</span></label>
                ) : <span title={file.path}>{file.path}</span>}
                {formatOfFile(file.path) ? <span className="ai-wizard-badge active">Model</span> : null}
                <small>{bytesText(file.bytes)}</small>
              </li>
            ))}
          </ul>
        </details>
        {local?.missing?.length ? <p className="ai-wizard-notice attention"><CircleAlert size={16} aria-hidden /> Include the external weights with the graph to run it. Missing {local.missing.join(', ')}.</p> : null}
        {hubSelection?.overBytes || hubSelection?.overFiles ? (
          <p className="ai-wizard-notice attention"><CircleAlert size={16} aria-hidden /> {hubSelection.overBytes ? `Choose fewer files to fit the project limit of ${bytesText(MAX_AI_BYTES)}.` : `A model can contain up to ${MAX_AI_MODEL_FILES} files.`}</p>
        ) : null}
      </section>
      <aside className="ai-wizard-panel">
        <h2>Project details</h2>
        {review.kind === 'hub' ? <ModelExample choice={review.choice} /> : null}
        <label className="ai-wizard-field">
          Model name
          <input className="input" value={name} dir="auto" disabled={busy || hub?.gated} onChange={(event) => props.onName(event.target.value)} />
        </label>
        <label className="ai-wizard-field">
          Capability
          <select className="input" value={task} disabled={busy || hub?.gated} onChange={(event) => props.onTask(event.target.value as AiTask)}>
            {AI_TASKS.map((kind) => <option key={kind} value={kind}>{CAPABILITIES[kind].title}</option>)}
          </select>
        </label>
        {format ? <RuntimeNote format={format} runtimes={runtimes} /> : null}
        <p className="ai-wizard-muted">Choose a robot controller later if you want to use the model in its code.</p>
      </aside>
    </div>
  );
}
