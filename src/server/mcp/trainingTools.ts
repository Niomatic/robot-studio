import { z } from 'zod';
import { MAX_POINTS, SCRIPT_PROTOCOL, headline, runFolder, runWords, thinned, trainerOf } from '@core/ai/training';
import type { TrainingService } from '../training/TrainingService';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

/** At most this many points of each curve go to an agent: enough to see its shape. */
const AGENT_POINTS = 40;

/**
 * MCP tools of training (brief 220, package AI4). Robot Studio trains nothing itself: a trainer — the app's own
 * script trainer, or one an add-on brings, Isaac Lab first — names the programs of a run; the studio runs, logs,
 * follows and stops them, and brings the model a finished run made into the AI place.
 */
export function registerTrainingTools(tool: ToolRegistrar, ctx: McpContext, training: TrainingService): void {
  const { approvals } = ctx;

  tool(
    'list_trainers',
    {
      description:
        `The trainers this computer can train AI models with, each with what it trains, what a finished run gives the project, the fields of its recipe (key, kind, whether required, default, range, choices) and whether it is ready here — or what is missing and what to do. "script" is the app's own: any training program run in its folder (LeRobot, Ultralytics, transformers, one's own); its progress protocol: ${SCRIPT_PROTOCOL} Others come with add-ons (Settings → Add-ons; list_addons): Isaac Lab trains a reinforcement-learning policy on NVIDIA's stack — of a learning task made from the robot, or of an Isaac Lab project of one's own. A trainer that writes learning tasks from the robot lists them as "kinds" (each with what it teaches and the fields of its options): generate_learning_task writes one, and a recipe field of kind "task" names it.`,
    },
    async () => ({ trainers: await training.trainers() }),
  );

  tool(
    'start_training',
    {
      description:
        'Start a training run: trainer (an id of list_trainers), recipe (its fields), name. It runs in the background on this computer — the programs its trainer names, logged in the project\'s ai/runs/<id>/log.txt — and, when it finishes with a model, that model is brought into the AI place by itself (list_ai_models; a policy with its wiring can then be played with simulate_policy). Make a first run small — a few iterations, few environments, a few minutes at most — to prove the chain before a long one. Waits for the person\'s approval: it runs programs of a folder of this computer for as long as it takes. Answers as soon as it is under way; follow it with get_training_run.',
      write: true,
      input: {
        trainer: z.string().describe('The trainer, by id: "script", "isaac-lab" …'),
        recipe: z.record(z.string(), z.union([z.string(), z.number()])).describe('The fields of the trainer\'s recipe (list_trainers). A field of kind "task" takes a learning task of the project by id (list_learning_tasks): its robot is written again first when the design changed'),
        name: z.string().optional().describe('What the run is called; it names the run\'s folder too'),
      },
    },
    async (a) => {
      const spec = trainerOf(a.trainer);
      const what = spec.id === 'script' ? `the command "${a.recipe.command ?? ''}", in ${a.recipe.folder ?? '(no folder)'}` : `${spec.name} (${Object.entries(a.recipe).map(([k, v]) => `${k} ${v}`).join(', ')})`;
      // A run of a learning task runs Python of the project, which an agent can write: whoever allows it is told so, and which files were changed.
      const named = spec.fields.filter((f) => f.kind === 'task' && a.recipe[f.key] !== undefined).map((f) => String(a.recipe[f.key]));
      const code = ctx.tasks ? named.map((id) => ` ${ctx.tasks!.runs(id)}`).join('') : '';
      const work = approvals
        .require('run', `Train ${a.name ?? 'a model'} with ${spec.name}`, `An agent wants to start a training run on this computer: ${what}.${code} It runs until it ends or is stopped (the AI place, or stop_training), and may use the graphics card and the processor fully meanwhile.`)
        .then(() => training.start(a, 'mcp'));
      return settleWithin(work.then((run) => ({ started: runWords(run, true), follow: 'get_training_run' })), 'Starting the training run', 'list_training_runs');
    },
  );

  tool(
    'get_training_run',
    {
      description: `One training run: where it stands (running, finished, failed, stopped, or interrupted — Robot Studio closed while it ran), what it is doing now, how far it is, the last value of each metric, each curve thinned to ${AGENT_POINTS} points, the model it made, and the end of its log.`,
      input: { id: z.string().describe('The run, by id or name'), lines: z.number().int().min(0).max(400).optional().describe('How many of the last lines of its log (40)') },
    },
    (a) => {
      const { run, live, doing, log } = training.of(a.id, a.lines ?? 40);
      return {
        ...runWords(run, live),
        ...(doing ? { doing } : {}),
        ...(run.curves ? { headline: headline(run.curves), curves: Object.fromEntries(Object.entries(run.curves).map(([name, curve]) => [name, thinned(curve, Math.min(AGENT_POINTS, MAX_POINTS))])) } : {}),
        log,
      };
    },
  );

  tool(
    'list_training_runs',
    { description: 'The training runs of the project, newest first: each with its trainer, where it stands, how far it got, its metrics\' last values and the model it made.' },
    () => {
      const live = new Set(training.running.map((r) => r.id));
      const runs = [...(ctx.store.project.aiRuns ?? [])].reverse().map((run) => {
        try {
          const { run: now } = training.of(run.id, 0);
          return runWords(now, live.has(run.id));
        } catch {
          return runWords(run, false);
        }
      });
      return { runs, folder: runFolder('<id>') };
    },
  );

  tool('stop_training', { description: 'Stop a running training run with everything it started. What it wrote so far stays in its folder; it is recorded as stopped.', write: true, input: { id: z.string() } }, (a) => training.stop(a.id));

  tool(
    'remove_training_run',
    {
      description: 'Take a training run\'s record out of the project (not a running one: stop it first). Its folder — log, checkpoints — stays on this computer unless deleteFiles, which cannot be undone. The model it made stays in the AI place.',
      write: true,
      input: { id: z.string(), deleteFiles: z.boolean().optional() },
    },
    (a) => training.remove(a.id, 'mcp', !!a.deleteFiles),
  );
}
