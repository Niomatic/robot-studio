import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronRight, ListChecks, Loader2, Play, Plus, Puzzle } from 'lucide-react';
import { useRef, useState } from 'react';
import { normalizeRecipe, SCRIPT_TRAINER, splitCommand, type Recipe, type TrainerField } from '@core/ai/training';
import { FRESHNESS_WORDS } from '@core/ai/tasks';
import { useProjectEnvironmentId, usePythonEnvironments } from '@/state/pythonEnvironments';
import { useApp } from '@/state/store';
import { TaskSetup } from './NewTaskDialog';
import { TrainingField } from './TrainingField';
import { ISAAC_TRAINER, type TrainingStart } from './TrainingPage';
import type { Tasks } from './useTasks';
import type { Training } from './useTraining';

type Step = 'starting' | 'task' | 'configure' | 'review';
type Preset = 'standard' | 'quick' | 'custom';
type Draft = { name?: string; task?: string; values?: Record<string, string>; preset?: Preset };
const STEPS = ['Starting point', 'Configure', 'Review and start'];
const ISAAC_EXTERNAL = ['project', 'task'];
const ISAAC_SIZE = ['iterations', 'environments'];

export function TrainingWizard({ training, tasks, initial, onBack, onStarted, onOpenTask }: {
  training: Training;
  tasks: Tasks;
  initial?: TrainingStart;
  onBack(): void;
  onStarted(id: string): void;
  onOpenTask?(id: string): void;
}) {
  const initialId = initial?.trainer ?? ISAAC_TRAINER;
  const [step, setStep] = useState<Step>(initialId === SCRIPT_TRAINER.id ? 'configure' : 'starting');
  const [id, setId] = useState(initialId);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(initial ? { [initialId]: { name: initial.name, task: initial.task } } : {});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const robot = useApp((s) => s.project?.name ?? 'this robot');
  const openSettings = useApp((s) => s.openSettings);
  const trainer = training.trainers?.find((item) => item.id === id);
  const fields = trainer?.fields ?? [];
  const taskField = fields.find((field) => field.kind === 'task');
  const isaac = id === ISAAC_TRAINER;
  const script = id === SCRIPT_TRAINER.id;
  const availableTasks = tasks.tasks.filter((task) => task.trainer === id);
  const draft = drafts[id] ?? {};
  const taskId = draft.task ?? (availableTasks.length === 1 ? availableTasks[0]!.id : '');
  const task = availableTasks.find((task) => task.id === taskId);
  const standing = task && tasks.standing.get(task.id);
  const taskProblem = standing?.fresh === 'names' ? FRESHNESS_WORDS.names : standing?.missing.length ? 'Some task files are missing. Open the task to regenerate them.' : '';
  const external = isaac && taskId === 'external';
  const preset = draft.preset ?? 'standard';
  const name = draft.name ?? (task ? task.name + ' run' : (trainer?.name ?? 'Training') + ' run');
  const values = Object.fromEntries(fields.map((field) => [field.key, String(field.default ?? '')]));
  Object.assign(values, draft.values);
  if (taskField) values[taskField.key] = task?.id ?? '';
  if (isaac && preset !== 'custom') {
    for (const key of ISAAC_SIZE) values[key] = preset === 'quick' ? (key === 'iterations' ? '3' : '64') : String(fields.find((field) => field.key === key)?.default ?? '');
  }
  const environmentId = useProjectEnvironmentId();
  const { state: environments } = usePythonEnvironments(script);
  const environment = environments?.environments.find((item) => item.id === environmentId);
  const validation = trainer && checkRecipe(trainer, values, {isTask: !!task, isaac, external, script});
  const reason = taskProblem || (!trainer?.ready ? trainer?.problem ?? 'The trainer is not available.' : '') || validation?.problem || '';
  const canConfigure = !!trainer?.ready && !taskProblem && ((!isaac && !taskField?.required) || !!task || external);
  const move = (next: Step) => {
    setFailure('');
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const update = (next: Partial<Draft>) => {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...next } }));
    setFailure('');
  };
  const change = (key: string, value: string) => update({ values: { ...draft.values, [key]: value } });
  const fieldInput = (field: TrainerField) => <TrainingField key={field.key} field={field} value={values[field.key] ?? ''} tasks={availableTasks} onChange={(value) => change(field.key, value)} />;
  const begin = async () => {
    if (!trainer?.ready || !validation?.recipe || reason || busy) return;
    setBusy(true);
    setFailure('');
    const output = await training.start({ name: name.trim() || trainer.name + ' run', trainer: trainer.id, recipe: validation.recipe });
    if ('failed' in output) {
      setFailure(output.failed);
      setBusy(false);
    } else onStarted(output.id);
  };
  const chooseAnother = (next: string) => {
    setId(next);
    move(next === SCRIPT_TRAINER.id ? 'configure' : 'starting');
  };
  const back = () => {
    if (step === 'review') return move('configure');
    if (step === 'task' || (step === 'configure' && !script)) return move('starting');
    onBack();
  };
  const backText = step === 'review' ? 'Edit settings' : step === 'task' || (step === 'configure' && !script) ? 'Change task' : 'Training';
  const activeStep = step === 'review' ? 2 : step === 'configure' ? 1 : 0;
  const title = step === 'task' ? 'Create a learning task' : step === 'review' ? 'Review training run' : step === 'configure' ? (script ? 'Configure a training script' : 'Configure training') : taskField || isaac ? 'Choose a robot task' : 'Choose a trainer';

  const configurationFields = fields.filter((field) => field !== taskField && (!isaac || !ISAAC_EXTERNAL.includes(field.key) || external));
  const basic = configurationFields.filter((field) => script ? ['folder', 'command', 'model'].includes(field.key) : isaac && (ISAAC_EXTERNAL.includes(field.key) || (preset === 'custom' && ISAAC_SIZE.includes(field.key))));
  const advanced = configurationFields.filter((field) => !basic.includes(field) && (!isaac || !ISAAC_SIZE.includes(field.key)));
  const runtime = isaac ? 'Isaac Lab add-on' : script && validation?.barePython ? (environmentId ? environment?.name ?? 'Project Python environment' : 'Python on PATH') : script ? 'Command executable' : 'Local trainer';
  const context = (
    <aside className="tr-panel">
      <h2>{step === 'review' ? 'Execution' : 'What you’ll get'}</h2>
      {step !== 'review' && <p>{script ? 'Console logs, reported metrics, and the output model if you provide its path.' : trainer?.makes}</p>}
      <dl className="tr-summary"><div><dt>Machine</dt><dd>This computer</dd></div><div><dt>Runtime</dt><dd>{runtime}</dd></div></dl>
    </aside>
  );

  return (
    <section className="tr-surface" aria-label="Training wizard">
      <button className="btn tr-back" disabled={busy} onClick={back}><ArrowLeft size={14} /> {backText}</button>
      <ol className="tr-steps" aria-label="Training steps">
        {STEPS.map((label, index) => (
          <li key={label} className={index < activeStep ? 'done' : undefined} aria-current={activeStep === index ? 'step' : undefined}>
            {index > 0 && <ChevronRight size={13} aria-hidden="true" />}
            <span>{index < activeStep ? <Check size={12} /> : index + 1}</span>{label}
          </li>
        ))}
      </ol>
      <header className="tr-flow-head">
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <p>{step === 'starting' ? 'Choose what the trainer will learn from.' : step === 'task' ? 'Generate a task from ' + robot + '.' : step === 'configure' ? 'Review the prefilled values and complete the training setup.' : 'Check what will run on this computer before you start.'}</p>
      </header>

      {step === 'task' ? (
        <TaskSetup trainers={training.trainers} tasks={tasks} trainerId={id} onBusy={setBusy} onMade={(newId) => { update({ task: newId, name: undefined }); move('starting'); }} />
      ) : step === 'starting' ? (
        <>
          <div className="tr-layout">
            <section className="tr-panel">
              <h2>{isaac || taskField ? 'Learning task' : 'Starting point'}</h2>
              {availableTasks.length > 0 && (
                <div className="tr-rows">
                  {availableTasks.map((item) => <button className="tr-row" key={item.id} aria-pressed={taskId === item.id} onClick={() => { if (taskId !== item.id) update({ task: item.id, name: initial?.task === item.id ? initial.name : undefined }); }}>
                    <ListChecks size={16} /><span><b>{item.name}</b><small>{item.madeFrom.robot}</small></span>{taskId === item.id && <Check size={16} />}
                  </button>)}
                  {!isaac && !taskField?.required && <button className="tr-row" aria-pressed={!taskId} onClick={() => update({ task:'', name:undefined })}>Use the trainer without a generated task</button>}
                </div>
              )}
              {taskProblem && (
                <div className="tr-alert" role="alert"><AlertTriangle size={16} /><span>{taskProblem}</span>{task && onOpenTask && <button className="btn" onClick={() => onOpenTask(task.id)}>Open task</button>}</div>
              )}
              {(isaac || taskField) && !availableTasks.length && <p>Generate a task from this robot to train here.</p>}
              {trainer?.kinds?.length ? <div><button className="btn" onClick={() => move('task')}><Plus size={14} /> Create a task from the robot</button></div> : null}
              {isaac && trainer && <details open={external || undefined} className="tr-disclosure"><summary>Use an existing Isaac Lab project</summary><p>Train a task registered by your own Isaac Lab project.</p><button className="btn" aria-pressed={external} onClick={() => update({ task: 'external', name: undefined })}>{external ? <Check size={14} /> : null} Choose existing project</button></details>}
              {!trainer?.ready && <div><button className="btn" onClick={() => chooseAnother(SCRIPT_TRAINER.id)}>Use a training script <ArrowRight size={14} /></button></div>}
            </section>
            <aside className="tr-panel">
              <h2>Trainer</h2>
              <dl className="tr-summary"><div><dt>Trainer</dt><dd>{trainer?.name ?? (isaac ? 'Isaac Lab' : 'Training add-on')}</dd></div><div><dt>Machine</dt><dd>This computer</dd></div></dl>
              <TrainerReadiness trainer={trainer} checking={training.trainers === null} onSettings={() => openSettings('addons')} />
            </aside>
          </div>
          <footer className="tr-footer"><button className="btn primary" disabled={!canConfigure} onClick={() => move('configure')}>Configure training <ArrowRight size={14} /></button></footer>
        </>
      ) : step === 'configure' ? (
        <>
          <div className="tr-layout">
            <section className="tr-panel">
              <label className="tr-field"><span>Run name</span><input className="input" value={name} maxLength={80} onChange={(e) => update({ name: e.target.value })} /></label>
              {task && <div className="tr-selection"><ListChecks size={17} /><div><b>{task.name}</b><small>{trainer?.name}</small></div></div>}
              {isaac && trainer && (
                <label className="tr-field">
                  <span>Run preset</span>
                  <select className="input" value={preset} onChange={(e) => update({ preset: e.target.value as Preset })}>
                    <option value="standard">Trainer defaults</option>
                    <option value="quick">Quick setup check · 3 iterations, 64 environments</option>
                    <option value="custom">Custom</option>
                  </select>
                  {preset === 'standard' && <small>{values.iterations} iterations · {values.environments} environments</small>}
                </label>
              )}
              {basic.map(fieldInput)}
              {advanced.length > 0 && <details className="tr-disclosure" open={!script && !isaac || undefined}><summary>Advanced settings</summary><div className="tr-fields">{advanced.map(fieldInput)}</div></details>}
              {!trainer?.ready && <TrainerReadiness trainer={trainer} checking={training.trainers === null} onSettings={() => openSettings('addons')} />}
              {script && <p className="tr-field-note">A bare <code>python</code> command uses your project’s selected Python environment when one is set.</p>}
              {trainer?.ready && reason && <p className="tr-field-note" role="status">{reason}</p>}
            </section>
            {context}
          </div>
          <footer className="tr-footer"><button className="btn primary" disabled={!validation?.recipe || !!reason} onClick={() => move('review')}>Review run <ArrowRight size={14} /></button></footer>
        </>
      ) : (
        <>
          <div className="tr-layout">
            <section className="tr-panel">
              <h2>{name.trim() || (trainer?.name ?? 'Training') + ' run'}</h2>
              <dl className="tr-summary">
                {fields.filter((field) => validation?.recipe?.[field.key] !== undefined).map((field) => {
                  const value = validation?.recipe?.[field.key];
                  const label = field.kind === 'task' ? availableTasks.find((item) => item.id === value)?.name ?? value : field.choices?.find((choice) => choice.value === value)?.label ?? value;
                  return <div key={field.key}><dt>{field.label}</dt><dd>{label}{field.unit ? ' ' + field.unit : ''}</dd></div>;
                })}
                {script && !values.model && <div><dt>Model it leaves</dt><dd>None selected</dd></div>}
              </dl>
              {(failure || reason) && <p className="tr-alert" role="alert"><AlertTriangle size={16} />{failure || reason}</p>}
            </section>
            {context}
          </div>
          <footer className="tr-footer">
            <button className="btn primary" disabled={busy || !validation?.recipe || !!reason} onClick={() => void begin()}>
              {busy ? <Loader2 className="spin" size={14} /> : <Play size={14} />} {busy ? 'Starting training…' : 'Start training'}
            </button>
          </footer>
        </>
      )}
    </section>
  );
}

function TrainerReadiness({ trainer, checking, onSettings }: { trainer?: { ready: boolean; name: string; problem?: string }; checking: boolean; onSettings(): void }) {
  if (checking) return <p role="status"><Loader2 className="spin" size={14} /> Checking trainer…</p>;
  if (trainer?.ready) return <span className="tr-status finished"><Check size={14} /> Ready on this computer</span>;
  return (
    <>
      <p className="tr-alert" role="status"><AlertTriangle size={16} />{trainer?.problem ?? (trainer ? trainer.name + ' is not ready.' : 'The trainer add-on is not available here.')}</p>
      <button className="btn" onClick={onSettings}><Puzzle size={14} /> Open Add-ons settings</button>
    </>
  );
}

function checkRecipe(trainer: Parameters<typeof normalizeRecipe>[0], values: Record<string, string>, { isTask, external, isaac, script }: { isTask: boolean; external: boolean; isaac: boolean; script: boolean }): { recipe?: Recipe; problem?: string; barePython?: boolean } {
  if (isaac && !isTask && !external) return { problem: 'Choose a robot task or an existing Isaac Lab project.' };
  if (external && (!values.project?.trim() || !values.task?.trim())) return { problem: 'Enter the Isaac Lab project folder and its registered task ID.' };
  const applicable = Object.fromEntries(Object.entries(values).flatMap(([key, value]) => {
    const text = value.trim();
    return text && (!isaac || external || !ISAAC_EXTERNAL.includes(key)) ? [[key, text]] : [];
  }));
  try {
    const recipe = normalizeRecipe(trainer, applicable);
    const [command] = script ? splitCommand(String(recipe.command ?? '')) : [];
    if (script && !command) return { problem: 'Enter a training command.' };
    return { recipe, barePython: !!command && /^python3?(?:\.exe)?$/i.test(command) };
  } catch (error) {
    const missing = trainer.fields.find((field) => field.required && !applicable[field.key] && field.default === undefined);
    return { problem: missing ? 'Enter ' + missing.label.toLowerCase() + ' to continue.' : (error as Error).message };
  }
}
