import { z } from 'zod';
import { MAX_TASK_FILE_BYTES, taskFolder, taskWords } from '@core/ai/tasks';
import type { McpContext, ToolRegistrar } from '../mcp';
import type { TaskService } from '../training/TaskService';
import { settleWithin } from './settle';

/**
 * MCP tools of learning tasks (brief 220, package AI5). A task is what a trainer trains on, written from the robot by the
 * trainer's add-on — for Isaac Lab, a task of an Isaac Lab project — and kept as code files of the project, which an
 * agent reads and edits. Training it is start_training with the task named in its recipe.
 */
export function registerTaskTools(tool: ToolRegistrar, _ctx: McpContext, tasks: TaskService): void {
  /** Tasks being written, by trainer, kind and name: a call after a pending answer waits for its own. */
  const writing = new Map<string, Promise<unknown>>();
  const once = (key: string, make: () => Promise<unknown>, what: string, again: string) => {
    let work = writing.get(key);
    if (!work) {
      work = make();
      writing.set(key, work);
      // A finished one answers a call that comes back after "pending" for a minute; a failed one is forgotten at once.
      work.then(() => setTimeout(() => writing.delete(key), 60_000).unref(), () => writing.delete(key));
    }
    return settleWithin(work, what, again);
  };

  tool(
    'generate_learning_task',
    {
      description: `Write a learning task from the robot as it is designed now, for a trainer that writes them (list_trainers: each trainer's "kinds", with the fields of each kind's options). The trainer's add-on writes the task's code — for Isaac Lab, a task of an Isaac Lab project (the robot as an articulation with its actuators, the environment, PPO's settings, the registration) — from a neutral brief of the robot: its links and joints by the names of the URDF Robot Studio writes beside it, its base and feet, its actuators with the studio's assumed servo model, how high it stands, its footprint. The files go into the project's ${taskFolder('<id>')}/ and the robot (URDF and meshes) into its robot/ folder. The generated task is a starting point: its rewards and ranges are a template's, not tuned for this robot — read it (read_task_file) and judge them before a long run. Then start_training with the task named in the recipe. Building the parts' shapes for the URDF can take a while the first time: if it answers pending, call it again with the same arguments.`,
      write: true,
      input: {
        trainer: z.string().describe('The trainer, by id: "isaac-lab"'),
        kind: z.string().describe('A kind of task the trainer writes (list_trainers → kinds): "walk"'),
        name: z.string().optional().describe('What the task is called; it names its folder too'),
        options: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe("The kind's options (list_trainers → kinds → fields); left out, their defaults"),
      },
    },
    (a) => once(`${a.trainer}|${a.kind}|${a.name ?? ''}`, () => tasks.generate(a, 'mcp'), 'Writing the learning task', 'generate_learning_task again with the same arguments, or list_learning_tasks'),
  );

  tool(
    'list_learning_tasks',
    { description: 'The learning tasks of the project: each with its trainer and kind, the trainer\'s own name for it (Isaac Lab\'s task id), its options, its files, whether the design is still what it was written from, and the files changed since the trainer wrote them.' },
    () => ({ tasks: tasks.states().map(({ task, fresh, edited, missing }) => ({ ...taskWords(task, { fresh, edited }), ...(missing.length ? { missing } : {}) })) }),
  );

  tool(
    'read_task_file',
    { description: 'The text of one file of a learning task, by its path in the task\'s folder ("rs_walk/env_cfg.py"), and whether it was changed since the trainer wrote it.', input: { task: z.string().describe('The task, by id or name'), path: z.string() } },
    (a) => tasks.read(a.task, a.path),
  );

  tool(
    'write_task_file',
    {
      description: `Write one file of a learning task, whole (an agent edits a task as code): its path in the task's folder, text only (.py, .toml, .yaml, .json, .md, .txt, .cfg, .ini), at most ${MAX_TASK_FILE_BYTES / 1024} KiB; a new path adds a file to the task. Never in robot/: Robot Studio writes the robot there from the design. A file written here is kept when the task is written again from the robot (regenerate_learning_task), unless force.`,
      write: true,
      input: { task: z.string().describe('The task, by id or name'), path: z.string(), text: z.string() },
    },
    (a) => tasks.write(a.task, a.path, a.text, 'mcp'),
  );

  tool(
    'regenerate_learning_task',
    {
      description: 'Write a learning task again from the current robot, with its options or new ones. A change to links, joints or actuator models requires rewriting the task before training it. A file changed since the trainer wrote it is kept unless force. If it answers pending, call it again.',
      write: true,
      input: { task: z.string().describe('The task, by id or name'), options: z.record(z.string(), z.union([z.string(), z.number()])).optional(), force: z.boolean().optional().describe('Write over files that were changed since') },
    },
    (a) => once(`again|${a.task}`, () => tasks.regenerate(a.task, { options: a.options, force: a.force }, 'mcp'), 'Writing the learning task again', 'regenerate_learning_task again, or list_learning_tasks'),
  );

  tool(
    'remove_learning_task',
    {
      description: 'Take a learning task out of the project. Its folder stays on this computer unless deleteFiles, which cannot be undone. The runs trained on it and the models they made stay.',
      write: true,
      input: { task: z.string(), deleteFiles: z.boolean().optional() },
    },
    (a) => tasks.remove(a.task, 'mcp', !!a.deleteFiles),
  );

}
