import { Cloud, File, FolderOpen, HardDrive, Info, Search, Sparkles } from 'lucide-react';
import { AI_FORMATS, AI_FORMAT_INFO } from '@core/ai/models';
import type { AiTask } from '@core/ai/types';
import '@/ui/tabs.css';
import { TaskTile } from '../TaskIcon';
import { CAPABILITIES, pipelineLabel, type ModelChoice, type ModelSource } from './capabilities';

const SOURCES = [
  { id: 'recommended', label: 'Recommended', icon: Sparkles },
  { id: 'hub', label: 'Search Hugging Face', icon: Cloud },
  { id: 'local', label: 'Local files', icon: HardDrive },
] as const;

const FORMATS = AI_FORMATS.filter((format) => format !== 'other').map((format) => AI_FORMAT_INFO[format].label).join(', ');

export interface LocalModelSource {
  folder: boolean;
  path: string;
  name: string;
}

interface CatalogProps {
  task: AiTask;
  source: ModelSource;
  query: string;
  pipeline: string;
  choices: readonly ModelChoice[];
  choice?: ModelChoice;
  busy: boolean;
  searching: boolean;
  searched: boolean;
  desktop: boolean;
  local: LocalModelSource;
  onSource(source: ModelSource): void;
  onQuery(query: string): void;
  onPipeline(pipeline: string): void;
  onSearch(): void;
  onChoice(choice: ModelChoice): void;
  onLocal(local: LocalModelSource): void;
  onBrowse(folder: boolean): void;
}

export function ModelCatalog(props: CatalogProps) {
  const { task, source, query, pipeline, choices, choice, busy, searching, searched, desktop, local } = props;
  const capability = CAPABILITIES[task];
  return (
    <div className="ai-wizard-columns">
      <section className="ai-wizard-panel">
        <div className="tabs ai-wizard-sources" role="group" aria-label="Model source">
          {SOURCES.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`tab${source === id ? ' on' : ''}`} aria-pressed={source === id} disabled={busy} onClick={() => props.onSource(id)}>
              <Icon size={15} aria-hidden /> {label}
            </button>
          ))}
        </div>
        {source === 'local' ? (
          <div className="ai-wizard-fields">
            {desktop ? (
              <div className="ai-wizard-inline">
                <button className="btn" type="button" disabled={busy} onClick={() => props.onBrowse(false)}><File size={15} /> Choose file…</button>
                <button className="btn" type="button" disabled={busy} onClick={() => props.onBrowse(true)}><FolderOpen size={15} /> Choose folder…</button>
              </div>
            ) : null}
            <div className="ai-wizard-path">
              <label className="ai-wizard-field">
                Source type
                <select className="input" value={local.folder ? 'folder' : 'file'} disabled={busy} onChange={(event) => props.onLocal({ ...local, folder: event.target.value === 'folder', path: '' })}>
                  <option value="file">Model file</option>
                  <option value="folder">Model folder</option>
                </select>
              </label>
              <label className="ai-wizard-field">
                {local.folder ? 'Folder path' : 'File path'}
                <input className="input" value={local.path} disabled={busy} placeholder={local.folder ? 'Full path to the model folder' : 'Full path to the model file'} onChange={(event) => props.onLocal({ ...local, path: event.target.value })} />
              </label>
            </div>
            <label className="ai-wizard-field">
              Model name
              <input className="input" value={local.name} disabled={busy} placeholder="Taken from the model file" dir="auto" onChange={(event) => props.onLocal({ ...local, name: event.target.value })} />
            </label>
          </div>
        ) : (
          <>
            <form className="ai-wizard-fields" onSubmit={(event) => { event.preventDefault(); if (source === 'hub' && !busy) props.onSearch(); }}>
              <div className="ai-wizard-search">
                <label className="search">
                  <Search size={16} aria-hidden />
                  <input type="search" aria-label="Search models" value={query} placeholder={source === 'hub' ? 'Search model names or repository IDs' : 'Search recommended models'} disabled={busy} onChange={(event) => props.onQuery(event.target.value)} />
                </label>
                {source === 'hub' ? (
                  <button className="btn" type="submit" disabled={busy || (!query.trim() && !pipeline)}>{searching ? 'Searching…' : 'Search'}</button>
                ) : null}
              </div>
              {capability.pipelines.length > 0 ? (
                <label className="ai-wizard-field">
                  Task
                  <select className="input" value={pipeline} disabled={busy} onChange={(event) => props.onPipeline(event.target.value)}>
                    <option value="">{source === 'recommended' ? `All ${capability.title.toLowerCase()} models` : 'Any task'}</option>
                    {capability.pipelines.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
              ) : null}
            </form>
            <div className="ai-wizard-choices" aria-live="polite">
              {choices.map((option) => (
                <button type="button" className="ai-wizard-choice" key={option.key} aria-pressed={choice?.key === option.key} disabled={busy} onClick={() => props.onChoice(option)}>
                  <TaskTile task={option.task} />
                  <span><strong>{option.title}</strong><small>{pipelineLabel(option.task, option.pipeline)} · {option.source}</small></span>
                  {option.badge ? <span className={`ai-wizard-badge ${option.kind === 'example' ? 'ready' : option.kind === 'training' ? 'active' : 'attention'}`}>{option.badge}</span> : null}
                </button>
              ))}
              {choices.length === 0 ? (
                <p className="ai-wizard-muted">
                  {source === 'hub' && !searched ? 'Search public models by name or repository ID. You can use the task filter on its own.'
                    : source === 'recommended' && !query.trim() && !pipeline ? 'Find more models on Hugging Face or import files from this computer.'
                    : 'No matching models. Try a shorter name or a broader task filter.'}
                </p>
              ) : null}
            </div>
          </>
        )}
      </section>
      <aside className="ai-wizard-panel">
        {source === 'local' ? (
          <>
            <h2>Files for this project</h2>
            <p className="ai-wizard-muted">Choose a folder if the model needs companion files such as a tokenizer, configuration or external weights.</p>
            <p className="ai-wizard-muted">Supported model files include {FORMATS}.</p>
          </>
        ) : choice ? (
          <>
            <div className="ai-wizard-inline"><TaskTile task={choice.task} /><h2>{choice.title}</h2></div>
            <p className="ai-wizard-muted">{choice.note}</p>
            {choice.requirement ? <p className="ai-wizard-notice"><Info size={16} aria-hidden /> {choice.requirement}</p> : null}
          </>
        ) : (
          <>
            <h2>How to choose</h2>
            <p className="ai-wizard-muted">Select a model to see what it does and what you need to run it.</p>
          </>
        )}
      </aside>
    </div>
  );
}
