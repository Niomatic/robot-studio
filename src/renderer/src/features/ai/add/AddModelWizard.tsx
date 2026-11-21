import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleAlert, Download, LoaderCircle, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AiTask } from '@core/ai/types';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import type { Models } from '../useModels';
import { CapabilityCards } from './CapabilityCards';
import { CAPABILITIES, RECOMMENDED_MODELS, repositoryQuery, STATUS_LIGHT, type ModelChoice, type ModelSource } from './capabilities';
import { ModelCatalog, type LocalModelSource } from './ModelCatalog';
import { ModelReview, reviewedHubFiles, type HubHit, type HubRepo, type LocalModelPreview, type Review } from './ModelReview';
import { pipelineHelp } from './taskInfo';
import { useHubSearch, type HubSearch } from './useHubSearch';

export interface AddModelStart {
  task?: AiTask;
  source?: ModelSource;
  example?: 'status-light';
}

interface AddModelProps {
  tools: Models;
  start: AddModelStart;
  onClose(): void;
  onDone(id: string): void;
  onTrain(): void;
}

const STEP = { capability: 0, catalog: 1, review: 2 };
const EMPTY_LOCAL: LocalModelSource = { folder: false, path: '', name: '' };
type Operation = 'browse' | 'review' | 'add';

function hubChoice(hit: HubHit): ModelChoice {
  const known = RECOMMENDED_MODELS.find((entry) => 'repo' in entry && entry.repo === hit.repo);
  const [publisher, name] = hit.repo.split('/');
  const help = pipelineHelp(hit.pipeline);
  const datasets = hit.tags?.filter((tag) => tag.startsWith('dataset:')).slice(0, 3).map((tag) => tag.slice(8));
  const details = datasets?.length ? ` Dataset tags: ${datasets.join(', ')}.` : '';
  const note = known?.note ?? (help
    ? help.outcome + details
    : hit.pipeline ? `The publisher lists this model for ${hit.pipeline.replaceAll('-', ' ')}.`
      : 'Open the publisher’s model card for intended uses and supported inputs.');
  return {
    kind: 'hub', key: hit.repo, repo: hit.repo, title: known?.title ?? name ?? publisher, task: known?.task ?? hit.task,
    pipeline: known?.pipeline ?? hit.pipeline, source: publisher, note, example: known?.example,
    requirement: known?.requirement ?? 'Review the repository files and check its runtime before downloading.',
    library: hit.library, downloads: hit.downloads, datasets,
    badge: hit.gated ? 'Account required' : known?.badge,
  };
}

function defaultPipeline(task: AiTask, source: ModelSource): string {
  return source === 'hub' ? CAPABILITIES[task].pipelines[0]?.id ?? '' : '';
}

export function AddModelWizard({ tools, start, onClose, onDone, onTrain }: AddModelProps) {
  const initialTask = start.example ? 'vision' : start.task ?? null;
  const startsWithFiles = !initialTask && start.source === 'local';
  const project = useApp((state) => state.project?.id);
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const [step, setStep] = useState<keyof typeof STEP>(start.example ? 'review' : initialTask || startsWithFiles ? 'catalog' : 'capability');
  const [task, setTask] = useState<AiTask | null>(initialTask);
  const [source, setSource] = useState<ModelSource>(start.source ?? 'recommended');
  const [selectedPipeline, setSelectedPipeline] = useState<string>();
  const [query, setQuery] = useState('');
  const [hubSearch, setHubSearch] = useState<HubSearch>({ query: '' });
  const [choice, setChoice] = useState<ModelChoice | undefined>(start.example ? STATUS_LIGHT : undefined);
  const [local, setLocal] = useState<LocalModelSource>(EMPTY_LOCAL);
  const [review, setReview] = useState<Review | null>(start.example ? { kind: 'catalog', choice: STATUS_LIGHT } : null);
  const [name, setName] = useState('');
  const [reviewTask, setReviewTask] = useState<AiTask>(initialTask ?? 'other');
  const [files, setFiles] = useState<ReadonlySet<string>>(new Set());
  const [operation, setOperation] = useState<Operation | null>(null);
  const [problem, setProblem] = useState('');
  const job = useApp((state) => operation === 'add' && review?.kind === 'hub' ? state.jobs.find((entry) => entry.label === `Downloading ${review.repo.repo}`) : undefined);
  const pipeline = selectedPipeline ?? (task ? defaultPipeline(task, source) : '');
  const hub = useHubSearch(source === 'hub' && step !== 'capability' ? project : undefined, pipeline, hubSearch);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [step]);

  const sameProject = () => mounted.current && useApp.getState().project?.id === project;
  const perform = async <Result,>(kind: Operation, act: () => Promise<Result>): Promise<Result | undefined> => {
    if (inFlight.current || !sameProject()) return;
    inFlight.current = true;
    setOperation(kind);
    setProblem('');
    try {
      const value = await act();
      return sameProject() ? value : undefined;
    } catch (error) {
      if (sameProject()) setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      inFlight.current = false;
      if (sameProject()) setOperation(null);
    }
  };

  const resetChoice = () => {
    setChoice(undefined);
    setReview(null);
    setProblem('');
  };

  const openFiles = () => {
    setTask(null);
    setSource('local');
    resetChoice();
    setStep('catalog');
  };
  const chooseCapability = (next: AiTask) => {
    if (next === task) {
      setStep('catalog');
      return;
    }
    setTask(next);
    setSelectedPipeline(undefined);
    setQuery('');
    setHubSearch({ query: '' });
    resetChoice();
    setStep('catalog');
  };
  const changeSource = (next: ModelSource) => {
    if (next === source) return;
    setSource(next);
    setQuery('');
    setHubSearch({ query: '' });
    resetChoice();
    if (!task && next !== 'local') setStep('capability');
  };
  const changeQuery = (value: string) => {
    setQuery(value);
    if (source === 'hub' && !value.trim() && hubSearch.query) setHubSearch({ query: '' });
    resetChoice();
  };
  const changePipeline = (value: string) => {
    if (value === pipeline) return;
    setSelectedPipeline(source === 'recommended' && !value ? undefined : value);
    if (source === 'hub' && hubSearch.direct) {
      setQuery('');
      setHubSearch({ query: '' });
    }
    resetChoice();
  };

  const enterHubReview = (repo: HubRepo, selected: ModelChoice) => {
    setReview({ kind: 'hub', repo, choice: repo.description ? { ...selected, note: repo.description } : selected });
    setFiles(new Set(repo.suggested));
    setName(selected.title);
    setReviewTask(repo.task !== 'other' ? repo.task : selected.task !== 'other' ? selected.task : task ?? 'other');
    setStep('review');
  };
  const search = async () => {
    const words = query.trim();
    resetChoice();
    const direct = repositoryQuery(words);
    if (direct) {
      const repo = await perform('review', () => client.call<HubRepo>('ai.hub.repo', { repo: direct }));
      if (repo) {
        const selected = hubChoice(repo);
        setHubSearch({ query: words, direct: repo });
        setChoice(selected);
        enterHubReview(repo, selected);
      }
    } else {
      setHubSearch({ query: words });
    }
  };
  const browse = async (folder: boolean) => {
    const result = await perform('browse', () => client.call<{ path: string | null }>('ai.model.choose', { folder }));
    if (result?.path) {
      setReview(null);
      setLocal({ ...local, folder, path: result.path });
    }
  };

  const enterReview = async () => {
    if (!task && source !== 'local') return;
    setProblem('');
    if (review && review.kind !== 'hub') {
      setStep('review');
      return;
    }
    if (source === 'local') {
      const path = local.path.trim();
      if (!path) return;
      const preview = await perform('review', () => client.call<LocalModelPreview>('ai.model.preview', { path, folder: local.folder }));
      if (!preview) return;
      setReview({ kind: 'local', preview, local: { ...local, path } });
      setName(local.name.trim() || preview.name);
      setReviewTask(task ?? 'other');
      setStep('review');
    } else if (choice?.kind === 'hub') {
      const repo = await perform('review', () => client.call<HubRepo>('ai.hub.repo', { repo: choice.repo }));
      if (!repo) return;
      if (review?.kind === 'hub' && review.repo.revision === repo.revision) {
        setStep('review');
        return;
      }
      enterHubReview(repo, choice);
    } else if (choice) {
      setReview({ kind: 'catalog', choice });
      setStep('review');
    }
  };

  const hubSelection = review?.kind === 'hub' ? reviewedHubFiles(review.repo, files, tools.models) : null;
  const confirm = async () => {
    if (!review) return;
    const id = await perform('add', async () => {
      if (review.kind === 'catalog' && review.choice.kind === 'example') return tools.addExample();
      if (review.kind === 'local') {
        return tools.add({ path: review.local.path, folder: review.local.folder, name: name.trim(), task: reviewTask });
      }
      if (review.kind === 'hub' && hubSelection) {
        const result = await client.call<{ id: string }>('ai.hub.download', {
          repo: review.repo.repo,
          revision: review.repo.revision,
          files: hubSelection.files.map((file) => file.path),
          id: hubSelection.existing?.id,
          name: name.trim(),
          task: reviewTask,
        });
        return result.id;
      }
      return null;
    });
    if (id) onDone(id);
  };

  const words = query.trim().toLowerCase();
  const choices = source === 'hub'
    ? hub.hits?.map(hubChoice) ?? []
    : RECOMMENDED_MODELS.filter((model) => model.task === task && (!pipeline || model.pipeline === pipeline)
      && (!words || `${model.title} ${model.note} ${model.source} ${model.pipeline}`.toLowerCase().includes(words)));
  const reviewing = step === 'review' ? review : null;
  const reference = reviewing?.kind === 'catalog' && reviewing.choice.kind !== 'example';
  const gated = reviewing?.kind === 'hub' && reviewing.repo.gated;
  const training = reviewing?.kind === 'catalog' && reviewing.choice.kind === 'training';
  const choosingFiles = !task && source === 'local';
  const progress = STEP[step] - (choosingFiles ? 1 : 0);
  const labels = choosingFiles ? ['Choose files', 'Review and add']
    : ['Capability', 'Choose a model', reference || gated ? 'Check requirements' : 'Review and add'];
  const reviewedTitle = reviewing?.kind === 'local' ? reviewing.preview.name : reviewing?.choice.title;
  const busy = operation !== null;
  const readyToAdd = reviewing?.kind === 'catalog'
    ? reviewing.choice.kind === 'example'
    : !!name.trim() && (reviewing?.kind === 'local' || !!(hubSelection?.files.length && !hubSelection.overBytes && !hubSelection.overFiles && !reviewing?.repo.gated));
  const goBack = () => {
    setProblem('');
    if (step === 'review') {
      setStep('catalog');
    } else if (step === 'catalog' && !(choosingFiles && startsWithFiles)) {
      if (choosingFiles) setSource(start.source ?? 'recommended');
      setStep('capability');
    } else if (step === 'capability' && startsWithFiles) {
      openFiles();
    } else {
      onClose();
    }
  };
  const backLabel = step === 'review' ? (reviewing?.kind === 'local' ? 'Local files' : 'Model choices')
    : step === 'catalog' ? (choosingFiles ? (startsWithFiles ? 'Back' : 'Choose a capability') : 'Change capability')
      : startsWithFiles ? 'Local files' : 'Back';

  return (
    <section className="ai-model-wizard" aria-label="Add Model">
      <div className="ai-wizard-navigation">
        <button className="btn ghost" type="button" disabled={busy} onClick={goBack}>
          <ArrowLeft size={15} aria-hidden /> {backLabel}
        </button>
        {step !== 'capability' ? <button className="btn ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button> : null}
      </div>
      <ol className="ai-wizard-steps" aria-label="Progress">
        {labels.map((label, index) => (
          <li key={label} className={index === progress ? 'active' : index < progress ? 'complete' : ''} aria-current={index === progress ? 'step' : undefined}>
            {index > 0 ? <ChevronRight size={14} className="ai-wizard-step-arrow" aria-hidden /> : null}
            <span className="ai-wizard-step-marker" aria-hidden>{index < progress ? <Check size={13} /> : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <header className="ai-wizard-heading">
        <h1 ref={heading} tabIndex={-1}>
          {step === 'capability' ? 'Choose a capability' : reviewedTitle
            ?? (choosingFiles ? 'Import model files' : `Choose a model for ${CAPABILITIES[task ?? 'other'].title.toLowerCase()}`)}
        </h1>
        <p>{step === 'capability' ? 'What should the robot do?'
          : reviewing && reviewing.kind !== 'local' ? reviewing.choice.note
          : reviewing ? 'Review the files that will be copied into the project.'
          : choosingFiles ? 'Choose a model file or folder to review before adding it to your project.'
          : 'Browse suggestions, search the hub, or bring model files you already have.'}</p>
      </header>
      {step === 'capability' ? (
        <>
          <CapabilityCards onChoose={chooseCapability} onImport={openFiles} />
          <button className="btn" type="button" onClick={() => chooseCapability('other')}>Other model <ArrowRight size={15} aria-hidden /></button>
        </>
      ) : reviewing ? (
        <ModelReview review={reviewing} name={name} task={reviewTask} selected={files} models={tools.models} runtimes={tools.runtimes} busy={busy}
          onName={setName} onTask={setReviewTask} onToggleFile={(path) => setFiles((current) => {
            const next = new Set(current);
            if (!next.delete(path)) next.add(path);
            return next;
          })} />
      ) : task || choosingFiles ? (
        <ModelCatalog task={task ?? 'other'} source={source} query={query} pipeline={pipeline} choices={choices} choice={choice} busy={busy} searching={hub.searching}
          searchProblem={hub.problem} topModels={!hubSearch.query}
          desktop={tools.desktop} local={local} onSource={changeSource} onQuery={changeQuery} onPipeline={changePipeline}
          onSearch={() => void search()} onRetry={() => setHubSearch({ query: hubSearch.query })}
          onChoice={(selected) => { setChoice(selected); setReview(null); setProblem(''); }}
          onLocal={(value) => { setLocal(value); setReview(null); setProblem(''); }} onBrowse={(folder) => void browse(folder)} />
      ) : null}
      {problem ? <p className="ai-wizard-notice attention" role="alert"><CircleAlert size={16} aria-hidden /> {problem}</p> : null}
      {step === 'catalog' ? (
        <footer className="ai-wizard-footer catalog">
          <button className="btn primary" type="button" disabled={busy || (source === 'local' ? !local.path.trim() : !choice)} onClick={() => void enterReview()}>
            {operation === 'review' ? <><LoaderCircle size={15} className="spin" aria-hidden /> Checking files…</>
              : <><ArrowRight size={15} aria-hidden /> {choice?.kind === 'reference' || choice?.kind === 'training' ? 'View requirements' : 'Review selection'}</>}
          </button>
        </footer>
      ) : gated ? (
        <footer className="ai-wizard-footer">
          <button className="btn primary" type="button" onClick={() => { changeSource('local'); setStep('catalog'); }}>
            Use local files <ArrowRight size={15} aria-hidden />
          </button>
        </footer>
      ) : reviewing && (!reference || training) ? (
        <footer className="ai-wizard-footer">
          <span className="ai-wizard-muted" role="status">
            {job?.detail ?? (reviewing.kind === 'hub' ? 'Download selected files from Hugging Face.' : training ? 'Prepare a learning task from this robot.' : 'Add the model files to this project.')}
          </span>
          {training ? <button className="btn primary" type="button" onClick={onTrain}>Go to training <ArrowRight size={15} aria-hidden /></button> : (
            <button className="btn primary" type="button" disabled={busy || !readyToAdd} onClick={() => void confirm()}>
              {operation === 'add' ? <><LoaderCircle size={15} className="spin" aria-hidden /> {reviewing.kind === 'hub' ? 'Downloading…' : 'Adding…'}</>
                : reviewing.kind === 'hub' ? <><Download size={15} aria-hidden /> Download and add</> : <><Plus size={15} aria-hidden /> Add to project</>}
            </button>
          )}
        </footer>
      ) : null}
    </section>
  );
}
