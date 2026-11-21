import { ArrowLeft } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLookup } from '@/state/store';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { AddModelWizard, type AddModelStart } from './add/AddModelWizard';
import { AiNavigation, type AiSection } from './AiNavigation';
import { AiOverview } from './AiOverview';
import { modelFindings } from './aiModel';
import { ModelList } from './ModelList';
import { ModelSheet } from './sheet/ModelSheet';
import { NewTaskDialog } from './train/NewTaskDialog';
import { RunSheet } from './train/RunSheet';
import { TaskSheet } from './train/TaskSheet';
import { TrainingPage, type TrainingStart } from './train/TrainingPage';
import { TrainingWizard } from './train/TrainingWizard';
import { useTasks } from './train/useTasks';
import { useTraining } from './train/useTraining';
import { withLive } from './train/trainingModel';
import { useModels } from './useModels';
import './ai.css';
import './ai-workspace.css';
import './train/training.css';

type Page =
  | { kind: AiSection }
  | { kind: 'model' | 'task' | 'run'; id: string }
  | { kind: 'add'; start: AddModelStart; from: 'overview' | 'models' }
  | { kind: 'train'; initial?: TrainingStart; task?: string };

const statusLightExample = { task: 'vision', example: 'status-light' } satisfies AddModelStart;

/** Reset wizard drafts on project switches, even for copies of the same robot. */
export function AiView() {
  const project = useApp((s) => s.project);
  const path = useApp((s) => s.filePath);
  return project && <AiWorkspace key={path} />;
}

function AiWorkspace() {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const tools = useModels();
  const training = useTraining();
  const tasks = useTasks();
  const [page, setPage] = useState<Page>({ kind: 'overview' });
  const [modelsOpen, setModelsOpen] = useState(true);
  const [creatingTask, setCreatingTask] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const findings = useMemo(() => modelFindings(project, lookup, tools.state?.missing), [project, lookup, tools.state]);
  const openModel = (id: string) => {
    setModelsOpen(true);
    setPage({ kind: 'model', id });
  };
  const openTask = (id: string) => setPage({ kind: 'task', id });
  const openRun = (id: string) => setPage({ kind: 'run', id });
  const add = (start: AddModelStart, from: 'overview' | 'models' = 'overview') => {
    setModelsOpen(true);
    setPage({ kind: 'add', start, from });
  };
  const openSection = (kind: AiSection) => {
    if (kind === 'models') setModelsOpen(true);
    if (content.current?.contains(document.activeElement)) content.current.focus({ preventScroll: true });
    setPage({ kind });
  };
  const train = (initial?: TrainingStart, task?: string) => {
    training.refreshTrainers();
    setPage({ kind: 'train', initial, task });
  };

  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [page]);

  const model = page.kind === 'model' ? tools.models.find((item) => item.id === page.id) : undefined;
  const run = page.kind === 'run' ? training.runs.find((item) => item.id === page.id) : undefined;
  const task = page.kind === 'task' ? tasks.tasks.find((item) => item.id === page.id) : undefined;
  const section = page.kind === 'models' || page.kind === 'model' || page.kind === 'add' ? 'models'
    : page.kind === 'training' || page.kind === 'run' || page.kind === 'task' || page.kind === 'train' ? 'training'
      : 'overview';

  return (
    <div className="ai-place ai-workspace">
      <div className="ai-workspace-layout">
        <AiNavigation section={section} models={tools.models} modelId={model?.id} adding={page.kind === 'add'}
          expanded={modelsOpen} running={training.running.length} onSection={openSection}
          onExpand={() => setModelsOpen((open) => !open)} onModel={(id) => {
            if (id !== model?.id) openModel(id);
          }} onAdd={() => { if (page.kind !== 'add') add({}, 'models'); }} />

        <div className={`ai-workspace-scroll workspace-dock-scroll ${page.kind === 'overview' ? 'ai-overview-sheet' : 'float'}`}
          ref={content} role="region" aria-label="AI content" tabIndex={-1}>
          <div className="ai-workspace-page">
            {page.kind === 'overview' && <AiOverview
              models={tools.models}
              onModel={openModel}
              onCapability={(task) => add({ task })}
              onImport={() => add({ source: 'local' })}
              onTraining={() => openSection('training')}
              onModels={() => openSection('models')}
            />}
            {page.kind === 'add' && <AddModelWizard
              tools={tools}
              start={page.start}
              onClose={() => setPage({ kind: page.from })}
              onDone={openModel}
              onTrain={() => setPage({ kind: 'training' })}
            />}
            {(page.kind === 'models' || (page.kind === 'model' && !model)) && <ModelList
              models={tools.models}
              parts={project.parts}
              findings={findings}
              onPick={openModel}
              onAdd={() => add({}, 'models')}
              onExample={() => add(statusLightExample, 'models')}
            />}
            {model && <>
              <PageBack label="Models" onBack={() => setPage({ kind: 'models' })} />
              <ModelSheet key={model.id} model={model} findings={findings.get(model.id) ?? []} tools={tools} />
            </>}
            {(page.kind === 'training' || (page.kind === 'run' && !run) || (page.kind === 'task' && !task)) && <TrainingPage
              training={training}
              tasks={tasks}
              onStart={train}
              onTask={openTask}
              onRun={openRun}
              onCreateTask={() => setCreatingTask(true)}
            />}
            {page.kind === 'train' && <TrainingWizard
              initial={page.initial}
              training={training}
              tasks={tasks}
              onBack={() => page.task && tasks.tasks.some((item) => item.id === page.task) ? openTask(page.task) : setPage({ kind: 'training' })}
              onStarted={openRun}
              onOpenTask={openTask}
            />}
            {task && <>
              <PageBack label="Training" onBack={() => setPage({ kind: 'training' })} />
              <TaskSheet key={task.id} task={task} tasks={tasks} onTrain={(item) => train({ trainer: item.trainer, task: item.id, name: item.name + ' run' }, item.id)} />
            </>}
            {run && <>
              <PageBack label="Training" onBack={() => setPage({ kind: 'training' })} />
              <RunSheet key={run.id} run={withLive(run, training.running.find((item) => item.id === run.id))} training={training} onOpenModel={openModel} />
            </>}
            {creatingTask && <NewTaskDialog
              trainers={training.trainers}
              tasks={tasks}
              onClose={() => setCreatingTask(false)}
              onMade={(id) => { setCreatingTask(false); openTask(id); }}
            />}
          </div>
        </div>
      </div>
      <WorkspaceDock label="AI tools" />
    </div>
  );
}

function PageBack({ label, onBack }: { label: string; onBack(): void }) {
  return <button className="btn ai-page-back" onClick={onBack}><ArrowLeft size={14} aria-hidden /> {label}</button>;
}
