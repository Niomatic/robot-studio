import { ArrowRight, CircleAlert, Cloud, File, FolderOpen, HardDrive, Info, LoaderCircle, Search, Sparkles } from 'lucide-react';
import { AI_FORMATS, AI_FORMAT_INFO } from '@core/ai/models';
import type { AiTask } from '@core/ai/types';
import '@/ui/tabs.css';
import { CAPABILITIES, pipelineLabel, type ModelChoice, type ModelSource } from './capabilities';
import { ExampleFlow, ModelChoiceRow, ModelPurpose } from './ModelPurpose';
import { TaskPicker } from './TaskPicker';
import { pipelineHelp } from './taskInfo';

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
  searchProblem?: string;
  topModels?: boolean;
  desktop: boolean;
  local: LocalModelSource;
  onSource(source: ModelSource): void;
  onQuery(query: string): void;
  onPipeline(pipeline: string): void;
  onSearch(): void;
  onRetry(): void;
  onChoice(choice: ModelChoice): void;
  onLocal(local: LocalModelSource): void;
  onBrowse(folder: boolean): void;
}

export function ModelCatalog(props: CatalogProps) {
  const { task, source, query, pipeline, choices, choice, busy, searching, searchProblem, topModels, desktop, local } = props;
  const capability = CAPABILITIES[task];
  const help = pipelineHelp(pipeline);
  const showingHub = source === 'hub';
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
            <form className="ai-wizard-fields" onSubmit={(event) => { event.preventDefault(); if (showingHub && !busy) props.onSearch(); }}>
              <div className="ai-wizard-search">
                <label className="search">
                  <Search size={16} aria-hidden />
                  <input type="search" aria-label="Search models" value={query} placeholder={source === 'hub' ? 'Search model names or repository IDs' : 'Search recommended models'} disabled={busy} onChange={(event) => props.onQuery(event.target.value)} />
                </label>
                {showingHub ? (
                  <button className="btn" type="submit" disabled={busy}>Search</button>
                ) : null}
              </div>
              {capability.pipelines.length > 0 ? (
                <TaskPicker task={task} pipeline={pipeline} allLabel={showingHub ? 'Any task' : `All ${capability.title.toLowerCase()} tasks`}
                  disabled={busy} onChange={props.onPipeline} />
              ) : null}
            </form>
            <div className="ai-wizard-choices" aria-busy={searching}>
              <div className="ai-model-results-heading">
                <h2>{showingHub ? topModels ? 'Popular on Hugging Face' : 'Search results' : 'Studio suggestions'}</h2>
                {showingHub && topModels ? <small>Most downloaded{pipeline ? ` · ${pipelineLabel(task, pipeline)}` : ''}</small> : null}
              </div>
              {searching ? (
                <p className="ai-model-result-message" role="status"><LoaderCircle size={16} className="spin" aria-hidden /> Loading models from Hugging Face…</p>
              ) : searchProblem ? (
                <div className="ai-model-result-state">
                  <p className="ai-wizard-notice attention" role="alert"><CircleAlert size={16} aria-hidden /> {searchProblem}</p>
                  <button type="button" className="btn" onClick={props.onRetry}>Try again</button>
                </div>
              ) : choices.length ? (
                choices.map((option) => <ModelChoiceRow key={option.key} choice={option} selected={choice?.key === option.key}
                  disabled={busy} onClick={() => props.onChoice(option)} />)
              ) : (
                <div className="ai-model-result-state">
                  <p className="ai-wizard-muted" role="status">{showingHub ? 'No models found. Try another name or choose a different task.'
                    : 'No Studio suggestions match these filters.'}</p>
                  {!showingHub ? <button className="btn" type="button" onClick={() => props.onSource('hub')}>Browse Hugging Face <ArrowRight size={14} aria-hidden /></button> : null}
                </div>
              )}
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
            <ModelPurpose choice={choice} />
            {choice.requirement ? <p className="ai-wizard-notice"><Info size={16} aria-hidden /> {choice.requirement}</p> : null}
          </>
        ) : help ? (
          <>
            <h2>{pipelineLabel(task, pipeline)}</h2>
            <p className="ai-wizard-muted">{help.outcome}</p>
            <ExampleFlow example={help.example} label="Typical input and output" />
          </>
        ) : (
          <>
            <h2>Choose a model</h2>
            <p className="ai-wizard-muted">Select a model to see an example input and output and check what it needs to run.</p>
          </>
        )}
      </aside>
    </div>
  );
}
