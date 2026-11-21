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
type Operation = 'browse' | 'search' | 'review' | 'add';

const hubChoice = (hit: HubHit): ModelChoice => ({
  kind: 'hub', key: hit.repo, repo: hit.repo, title: hit.repo, task: hit.task, pipeline: hit.pipeline,
  source: 'Hugging Face', note: 'Review the model files and how they can run before downloading.',
  requirement: 'Robot Studio reads the repository details when you review this selection.',
  ...(hit.gated ? { gated: true, badge: 'Account required' } : {}),
});

function defaultPipeline(task: AiTask, source: ModelSource): string {
  return source === 'hub' ? CAPABILITIES[task].pipelines[0]?.id ?? '' : '';
}

export function AddModelWizard({ tools, start, onClose, onDone, onTrain }: AddModelProps) {
  const initialTask = start.example ? 'vision' : start.task ?? null;
  const project = useApp((state) => state.project?.id);
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const [step, setStep] = useState<keyof typeof STEP>(start.example ? 'review' : initialTask ? 'catalog' : 'capability');
  const [task, setTask] = useState<AiTask | null>(initialTask);
  const [source, setSource] = useState<ModelSource>(start.source ?? 'recommended');
  const [pipeline, setPipeline] = useState(initialTask ? defaultPipeline(initialTask, start.source ?? 'recommended') : '');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<HubHit[] | null>(null);
  const [choice, setChoice] = useState<ModelChoice | undefined>(start.example ? STATUS_LIGHT : undefined);
  const [local, setLocal] = useState<LocalModelSource>(EMPTY_LOCAL);
  const [review, setReview] = useState<Review | null>(start.example ? { kind: 'catalog', choice: STATUS_LIGHT } : null);
  const [name, setName] = useState('');
  const [reviewTask, setReviewTask] = useState<AiTask>(initialTask ?? 'other');
  const [files, setFiles] = useState<ReadonlySet<string>>(new Set());
  const [operation, setOperation] = useState<Operation | null>(null);
  const [problem, setProblem] = useState('');
  const job = useApp((state) => operation === 'add' && review?.kind === 'hub' ? state.jobs.find((entry) => entry.label === `Downloading ${review.repo.repo}`) : undefined);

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
  const chooseCapability = (next: AiTask) => {
    if (next === task) {
      setStep('catalog');
      return;
    }
    setTask(next);
    setPipeline(defaultPipeline(next, source));
    setQuery('');
    setHits(null);
    resetChoice();
    setStep('catalog');
  };
  const changeSource = (next: ModelSource) => {
    if (!task || next === source) return;
    setSource(next);
    setPipeline(defaultPipeline(task, next));
    setQuery('');
    setHits(null);
    resetChoice();
  };

  const enterHubReview = (repo: HubRepo, selected: ModelChoice) => {
    setReview({ kind: 'hub', repo, choice: selected });
    setFiles(new Set(repo.suggested));
    setName(selected.title === repo.repo ? repo.repo.split('/').at(-1) ?? repo.repo : selected.title);
    setReviewTask(task ?? repo.task);
    setStep('review');
  };
  const search = async () => {
    const words = query.trim();
    if (!words && !pipeline) return;
    resetChoice();
    const direct = repositoryQuery(words);
    if (direct) {
      const repo = await perform('review', () => client.call<HubRepo>('ai.hub.repo', { repo: direct }));
      if (repo) {
        const selected = hubChoice(repo);
        setHits([repo]);
        setChoice(selected);
        enterHubReview(repo, selected);
      }
    } else {
      const result = await perform('search', () => client.call<{ models: HubHit[] }>('ai.hub.search', { query: words, pipeline }));
      if (result) setHits(result.models);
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
    if (!task) return;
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
      setReviewTask(task);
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
    ? hits?.map(hubChoice) ?? []
    : RECOMMENDED_MODELS.filter((model) => model.task === task && (!pipeline || model.pipeline === pipeline)
      && (!words || `${model.title} ${model.note} ${model.source} ${model.pipeline}`.toLowerCase().includes(words)));
  const reviewing = step === 'review' ? review : null;
  const reference = reviewing?.kind === 'catalog' && reviewing.choice.kind !== 'example';
  const gated = reviewing?.kind === 'hub' && reviewing.repo.gated;
  const training = reviewing?.kind === 'catalog' && reviewing.choice.kind === 'training';
  const labels = ['Capability', 'Choose a model', reference || gated ? 'Check requirements' : 'Review and add'];
  const reviewedTitle = reviewing?.kind === 'local' ? reviewing.preview.name : reviewing?.choice.title;
  const busy = operation !== null;
  const readyToAdd = reviewing?.kind === 'catalog'
    ? reviewing.choice.kind === 'example'
    : !!name.trim() && (reviewing?.kind === 'local' || !!(hubSelection?.files.length && !hubSelection.overBytes && !hubSelection.overFiles && !reviewing?.repo.gated));
  const goBack = () => {
    setProblem('');
    if (step === 'review') setStep('catalog');
    else if (step === 'catalog') setStep('capability');
    else onClose();
  };

  return (
    <section className="ai-model-wizard" aria-label="Add Model">
      <div className="ai-wizard-navigation">
        <button className="btn ghost" type="button" disabled={busy} onClick={goBack}>
          <ArrowLeft size={15} aria-hidden /> {step === 'review' ? 'Model choices' : step === 'catalog' ? 'Change capability' : 'Overview'}
        </button>
        {step !== 'capability' ? <button className="btn ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button> : null}
      </div>
      <ol className="ai-wizard-steps" aria-label="Progress">
        {labels.map((label, index) => (
          <li key={index} className={index === STEP[step] ? 'active' : index < STEP[step] ? 'complete' : ''} aria-current={index === STEP[step] ? 'step' : undefined}>
            {index > 0 ? <ChevronRight size={14} className="ai-wizard-step-arrow" aria-hidden /> : null}
            <span className="ai-wizard-step-marker" aria-hidden>{index < STEP[step] ? <Check size={13} /> : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <header className="ai-wizard-heading">
        <h1 ref={heading} tabIndex={-1}>
          {step === 'capability' ? 'Choose a capability' : reviewedTitle ?? `Choose a model for ${CAPABILITIES[task ?? 'other'].title.toLowerCase()}`}
        </h1>
        <p>{step === 'capability' ? 'What should the robot do?'
          : reviewing && reviewing.kind !== 'local' ? reviewing.choice.note
          : reviewing ? 'Review the files that will be copied into the project.'
          : 'Browse suggestions, search the hub, or bring model files you already have.'}</p>
      </header>
      {step === 'capability' ? (
        <>
          <CapabilityCards onChoose={chooseCapability} />
          <button className="btn" type="button" onClick={() => chooseCapability('other')}>Other model <ArrowRight size={15} aria-hidden /></button>
        </>
      ) : reviewing ? (
        <ModelReview review={reviewing} name={name} task={reviewTask} selected={files} models={tools.models} runtimes={tools.runtimes} busy={busy}
          onName={setName} onTask={setReviewTask} onToggleFile={(path) => setFiles((current) => {
            const next = new Set(current);
            if (!next.delete(path)) next.add(path);
            return next;
          })} />
      ) : task ? (
        <ModelCatalog task={task} source={source} query={query} pipeline={pipeline} choices={choices} choice={choice} busy={busy} searching={operation === 'search'}
          searched={hits !== null} desktop={tools.desktop} local={local} onSource={changeSource}
          onQuery={(value) => { setQuery(value); if (source === 'hub') setHits(null); resetChoice(); }}
          onPipeline={(value) => { setPipeline(value); setHits(null); resetChoice(); }}
          onSearch={() => void search()} onChoice={(selected) => { setChoice(selected); setReview(null); setProblem(''); }}
          onLocal={(value) => { setLocal(value); setReview(null); setProblem(''); }} onBrowse={(folder) => void browse(folder)} />
      ) : null}
      {problem ? <p className="ai-wizard-notice attention" role="alert"><CircleAlert size={16} aria-hidden /> {problem}</p> : null}
      {step === 'catalog' ? (
        <footer className="ai-wizard-footer">
          <span className="ai-wizard-muted">Choose a robot controller after adding the model.</span>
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
