import { Activity, BrainCircuit, Cloud, HardDrive } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { trainerSpecs } from '@core/ai/training';
import { useApp, useLookup } from '@/state/store';
import { AddModelDialog } from './add/AddModelDialog';
import { modelFindings } from './aiModel';
import { ModelList } from './ModelList';
import { ModelSheet } from './sheet/ModelSheet';
import { NewRunDialog } from './train/NewRunDialog';
import { NewTaskDialog } from './train/NewTaskDialog';
import { TaskSheet } from './train/TaskSheet';
import { useTasks } from './train/useTasks';
import type { LearningTask } from '@core/ai/tasks';
import { RunSheet } from './train/RunSheet';
import { withLive } from './train/trainingModel';
import { useTraining } from './train/useTraining';
import { useModels } from './useModels';
import './ai.css';
import './train/training.css';

type Picked = { kind: 'model' | 'run' | 'task'; id: string } | null;

/** What is shown, kept while the person visits other places. */
let lastPicked: Picked = null;

/**
 * The AI place (brief 220): the robot's AI models — every trained network it runs — made and managed in one place of
 * their own. On the left the models by what they are for, and the training runs; on the right the one that is picked:
 * a model — what it reads and gives, the computer it runs on, what that computer's code is given, its files — or a
 * run — how far it is, its curves, its log, the model it made. The Code place only uses a model.
 */
export function AiView() {
  const project = useApp((s) => s.project);
  const lookup = useLookup();
  const tools = useModels();
  const training = useTraining();
  const tasks = useTasks();
  const [newTask, setNewTask] = useState(false);
  const [runOf, setRunOf] = useState<LearningTask | null>(null);
  const [picked, setPicked] = useState<Picked>(lastPicked);
  const [adding, setAdding] = useState<'computer' | 'hub' | null>(null);
  const [newRun, setTraining] = useState(false);
  const pick = (next: Picked) => {
    lastPicked = next;
    setPicked(next);
  };
  const run = picked?.kind === 'run' ? training.runs.find((r) => r.id === picked.id) : undefined;
  const task = picked?.kind === 'task' ? tasks.tasks.find((t) => t.id === picked.id) : undefined;
  const model = run || task ? undefined : (tools.models.find((m) => picked?.kind === 'model' && m.id === picked.id) ?? tools.models[0]);
  const findings = useMemo(() => (project ? modelFindings(project, lookup, tools.state?.missing) : new Map()), [project, lookup, tools.state]);
  const live = useMemo(() => new Set(training.running.map((r) => r.id)), [training.running]);
  const runs = useMemo(() => [...training.runs].reverse().map((r) => withLive(r, training.running.find((l) => l.id === r.id))), [training.runs, training.running]);
  const trainerName = (id: string) => trainerSpecs().find((t) => t.id === id)?.name ?? id;

  // What went (removed, another project) is no longer what is shown.
  useEffect(() => {
    if (picked?.kind === 'model' && !tools.models.some((m) => m.id === picked.id)) pick(null);
    if (picked?.kind === 'run' && !training.runs.some((r) => r.id === picked.id)) pick(null);
    if (picked?.kind === 'task' && !tasks.tasks.some((t) => t.id === picked.id)) pick(null);
  }, [picked, tools.models, training.runs, tasks.tasks]);
  const staleTasks = useMemo(() => new Set([...tasks.standing.values()].filter((s) => s.fresh === 'names').map((s) => s.id)), [tasks.standing]);
  const canWriteTasks = !!training.trainers?.some((t) => t.kinds?.length);

  if (!project) return null;
  return (
    <div className="ai-place">
      <ModelList
        models={tools.models}
        parts={project.parts}
        findings={findings}
        selected={model?.id ?? null}
        onPick={(id) => pick({ kind: 'model', id })}
        onAdd={() => setAdding('computer')}
        runs={runs}
        live={live}
        trainerName={trainerName}
        selectedRun={run?.id ?? null}
        onPickRun={(id) => pick({ kind: 'run', id })}
        onTrain={() => {
          training.refreshTrainers();
          setRunOf(null);
          setTraining(true);
        }}
        tasks={tasks.tasks}
        staleTasks={staleTasks}
        canWriteTasks={canWriteTasks}
        selectedTask={task?.id ?? null}
        onPickTask={(id) => pick({ kind: 'task', id })}
        onNewTask={() => {
          training.refreshTrainers();
          setNewTask(true);
        }}
      />
      {task ? (
        <TaskSheet
          key={task.id}
          task={task}
          tasks={tasks}
          onTrain={(t) => {
            training.refreshTrainers();
            setRunOf(t);
            setTraining(true);
          }}
        />
      ) : run ? (
        <RunSheet key={run.id} run={run} training={training} onOpenModel={(id) => pick({ kind: 'model', id })} />
      ) : model ? (
        <ModelSheet key={model.id} model={model} findings={findings.get(model.id) ?? []} tools={tools} />
      ) : (
        <section className="float ai-sheet ai-none">
          <div className="ai-none-box">
            <span className="ai-none-icon">
              <BrainCircuit size={26} />
            </span>
            <h2>The robot has no AI model yet</h2>
            <p>
              A model is the robot's trained brain: a policy that walks or grasps, a network that sees, one that understands speech or language. It is made and managed here — its weights, where it came from, which computer of the robot runs it — and the robot's code only uses it.
            </p>
            <div className="ai-none-ways">
              <button className="btn primary" onClick={() => setAdding('computer')}>
                <HardDrive size={14} /> Bring one in from this computer
              </button>
              <button className="btn" onClick={() => setAdding('hub')}>
                <Cloud size={14} /> Find one on Hugging Face
              </button>
              <button className="btn" onClick={() => setTraining(true)}>
                <Activity size={14} /> Train one
              </button>
            </div>
          </div>
        </section>
      )}
      {adding && (
        <AddModelDialog
          tools={tools}
          start={adding}
          onClose={() => setAdding(null)}
          onDone={(id) => {
            setAdding(null);
            pick({ kind: 'model', id });
          }}
        />
      )}
      {newTask && (
        <NewTaskDialog
          trainers={training.trainers}
          tasks={tasks}
          onClose={() => setNewTask(false)}
          onMade={(id) => {
            setNewTask(false);
            pick({ kind: 'task', id });
          }}
        />
      )}
      {newRun && (
        <NewRunDialog
          training={training}
          initial={runOf ? { trainer: runOf.trainer, task: runOf.id, name: `${runOf.name} run` } : undefined}
          onClose={() => setTraining(false)}
          onStarted={(id) => {
            setTraining(false);
            pick({ kind: 'run', id });
          }}
        />
      )}
    </div>
  );
}
