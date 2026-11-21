import { z } from 'zod';
import { AI_FOLDER, AI_FORMATS, AI_FORMAT_INFO, AI_TASKS, AI_TASK_INFO, MAX_AI_BYTES, MAX_AI_MODELS, MAX_AI_MODEL_FILES, aiModelOf, bytesText, modelHosts } from '@core/ai/models';
import { MAX_PLAY_SECONDS, runWords } from '@core/ai/policyRun';
import { MAX_TRIAL_RUNS, MAX_TRIAL_THREADS, TRIAL_FILLS, trialWords } from '@core/ai/trial';
import type { Command } from '@core/commands';
import type { ModelHub } from '../ai/ModelHub';
import type { ModelService } from '../ai/ModelService';
import type { ModelTrials } from '../ai/runtime/ModelTrials';
import type { PolicyPlayer } from '../ai/runtime/PolicyPlayer';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const task = z.enum(AI_TASKS).describe(AI_TASKS.map((t) => `${t}: ${AI_TASK_INFO[t].what}`).join('. '));
const needs = z
  .object({
    memory_GB: z.number().positive().nullable().optional().describe('Memory it takes when it runs'),
    accelerator_memory_GB: z.number().positive().nullable().optional(),
    performance: z.object({ value: z.number().positive(), unit: z.string(), basis: z.string().optional() }).strict().nullable().optional().describe('A rate of work as the computer\'s maker would state it; met only by a figure of the same unit and basis'),
  })
  .strict();

/**
 * MCP tools of the AI place (brief 220): the robot's AI models — brought in from this computer or from a model hub,
 * read, put on a computer of the robot. Making a model's weights is this side's; code only uses the model.
 */
export function registerAiTools(tool: ToolRegistrar, ctx: McpContext, models: ModelService, hub: ModelHub | undefined, run: (cmd: Command) => Record<string, unknown>, trials?: ModelTrials, player?: PolicyPlayer): void {
  const { approvals, store } = ctx;

  tool(
    'list_ai_models',
    {
      description:
        "The robot's AI models — the AI place of the window: every neural network the robot runs (a walking policy, a vision model, a language or vision-language-action model, speech), each with where it came from, its files in the project, what its file says it reads and gives (inputs and outputs with their shapes), how large it is, and which computer of the robot it runs on. Models are made and managed here; the code of a board only uses them: read_firmware robot_ai.py (robot_ai.h on a microcontroller) is the generated file that names the models on that board, their files beside the code and their tensors. Also the rules: where files go, which formats are read, what a model may run on.",
    },
    () => ({
      models: models.list(),
      rules: {
        folder: `${store.folderPath.replace(/\\/g, '/')}/${AI_FOLDER}/models/<id>/`,
        tasks: Object.fromEntries(AI_TASKS.map((t) => [t, AI_TASK_INFO[t].what])),
        formats: Object.fromEntries(AI_FORMATS.map((f) => [f, `${AI_FORMAT_INFO[f].what}${AI_FORMAT_INFO[f].read ? ' — read by Robot Studio' : ' — kept as it is, not read'}`])),
        limits: `${MAX_AI_MODELS} models, ${MAX_AI_MODEL_FILES} files a model, ${bytesText(MAX_AI_BYTES)} for all the models of a project together (a project is exported as one file).`,
        runsOn: modelHosts(store.project, store.lookup).map((part) => ({ id: part.id, name: part.name, module: store.lookup(part.moduleId)?.name })),
        deployed: 'When the code of the computer a model runs on is run or deployed, the model\'s files are copied beside it, under models/<id>/ — the paths robot_ai.py names.',
      },
    }),
  );

  tool(
    'import_ai_model',
    {
      description:
        `Bring a model into the project from files on this computer — a model somebody trained or downloaded. Give "files" (each with "from", the absolute path; "as" renames it inside the model) or "folder" (every file in it). Bring the file that is the model (${AI_FORMATS.filter((f) => f !== 'other').join(', ')}) and what is needed to load it (config.json, a tokenizer, a policy's .yaml, the .onnx_data file of an ONNX model whose weights are beside it). Robot Studio copies them into ${AI_FOLDER}/models/<id>/, reads what the model says of itself and records it. With the id of a model that exists, the files are added to it. Waits for the person's approval: the files become part of the project, where they can be read back. Then say what it is (task), and put it on its computer with set_ai_model runsOn.`,
      write: true,
      input: {
        id: z.string().optional().describe('Names the model and its folder: lowercase letters, digits and "-". Left out, it is made from the name'),
        name: z.string().optional(),
        task: task.optional(),
        description: z.string().optional(),
        license: z.string().optional(),
        files: z.array(z.object({ from: z.string().min(1), as: z.string().optional() }).strict()).optional(),
        folder: z.string().optional(),
        runsOn: z.string().optional().describe('The computer of the robot it runs on, by id or name'),
      },
    },
    async (a) => {
      const copied = [...(a.files ?? []).map((f) => f.from), ...(a.folder !== undefined ? [`${a.folder} (the whole folder)`] : [])];
      if (!copied.length) throw new Error('Give the model its files: "files" (each with "from") or "folder".');
      const work = approvals
        .require('files', `Bring in the model ${a.name ?? a.id ?? ''}`.trim(), `An agent wants to copy from this computer into the project's ${AI_FOLDER}/models folder: ${copied.slice(0, 6).join(', ')}${copied.length > 6 ? ` and ${copied.length - 6} more` : ''}. They become part of the project as an AI model, where the agent can read them back.`)
        .then(() => models.add(a as never, 'mcp'));
      return settleWithin(work, 'Bringing the model in', 'list_ai_models');
    },
  );

  tool(
    'set_ai_model',
    {
      description:
        'Change what a model is, or put it on a computer: its name, task, description, licence, notes; runsOn — the part of the robot that runs it, a programmed board or an AI computer (list_ai_models → rules.runsOn; null takes it off); needs — what it takes of that computer when that is known (memory_GB, accelerator_memory_GB, a rate of work), which the compute budget holds the computer to (check_compute_budget, and the design checks). Without stated needs the budget takes the size of its weights as the least memory — say the real figure when you know it, with where it comes from in notes. The model\'s files are not changed here (import_ai_model, download_hub_model).',
      write: true,
      input: {
        id: z.string().describe('The model, by id or name'),
        name: z.string().optional(),
        task: task.optional(),
        description: z.string().nullable().optional(),
        license: z.string().nullable().optional(),
        runsOn: z.string().nullable().optional(),
        needs: needs.nullable().optional(),
        notes: z.string().nullable().optional(),
      },
    },
    (a) => run({ type: 'ai.model.set', ...a, id: aiModelOf(store.project, a.id).id } as Command),
  );

  tool(
    'reread_ai_model',
    { description: 'Read a model\'s files again as they are in the project folder now — after one was replaced on disk: sizes, inputs, outputs and parameters are taken afresh.', write: true, input: { id: z.string() } },
    (a) => models.reread(a.id, 'mcp'),
  );

  tool(
    'remove_ai_model',
    {
      description: 'Take a model out of the project (by id or name). Its files stay in the project folder, so Undo brings it back whole; deleteFiles also deletes them from disk, which cannot be undone.',
      write: true,
      input: { id: z.string(), deleteFiles: z.boolean().optional() },
    },
    (a) => models.remove(a.id, !!a.deleteFiles, 'mcp'),
  );

  if (trials) registerTrialTools(tool, trials, player);
  if (player) registerPlayTools(tool, player);
  if (!hub) return;

  tool(
    'search_model_hub',
    {
      description:
        'Search Hugging Face for a model, the most downloaded first: by words of its name or publisher, and optionally by what the hub says it is for (pipeline: "robotics", "reinforcement-learning", "object-detection", "depth-estimation", "image-segmentation", "automatic-speech-recognition", "image-text-to-text" …). Each hit says its repository, task and whether it is gated (its publisher asks for an account\'s agreement — Robot Studio signs in to no account, so a gated model is brought in by the person as files). Then get_hub_model for its files.',
      input: { query: z.string().describe('Words to look for; may be empty when pipeline is given'), pipeline: z.string().optional(), limit: z.number().int().min(1).max(50).optional() },
    },
    async (a) => ({ models: await hub.search(a.query, a.pipeline, a.limit) }),
  );

  tool(
    'get_hub_model',
    {
      description:
        'One model of Hugging Face ("publisher/name"): its exact revision, licence, tags, every file with its size, and the files usually wanted (suggested: the model itself — ONNX first, since it carries its own inputs and outputs — and the small files that say how to load it). Read its licence before proposing it: a non-commercial licence binds the robot it runs on. Prefer a variant whose size fits the computer it will run on (a quantised file where the repository has one).',
      input: { repo: z.string() },
    },
    async (a) => {
      const info = await hub.repo(a.repo);
      return { ...info, files: info.files.map((f) => ({ path: f.path, size: bytesText(f.bytes), bytes: f.bytes })) };
    },
  );

  tool(
    'download_hub_model',
    {
      description:
        `Download a model of Hugging Face into the project: the files named (get_hub_model lists them; left out, its suggested files), each checked against the size and checksum the hub states, then read and recorded with where it came from and at which revision. Waits for the person's approval every time — it downloads from the Internet. At most ${bytesText(MAX_AI_BYTES)} for all models of the project together: take a smaller or quantised variant of a large model. The download is a background job; when this answers "pending", list_ai_models shows the model once it has arrived (list_background_jobs shows how far it is).`,
      write: true,
      input: {
        repo: z.string(),
        revision: z.string().optional().describe('Exact reviewed revision from get_hub_model, if already known'),
        files: z.array(z.string()).max(MAX_AI_MODEL_FILES).optional(),
        id: z.string().optional(),
        name: z.string().optional(),
        task: task.optional(),
        runsOn: z.string().optional(),
      },
    },
    async (a) => {
      const project = ctx.store.project.id;
      const folder = ctx.store.folderPath;
      const sameProject = () => ctx.store.project.id === project && ctx.store.folderPath === folder;
      const info = await hub.repo(a.repo);
      if (!sameProject()) throw new Error('The open project changed while checking the model. Review the model again.');
      if (a.revision !== undefined && a.revision !== info.revision) throw new Error('The model changed on Hugging Face. Review its files before downloading.');
      const wanted = a.files?.length ? a.files : info.suggested;
      const bytes = wanted.reduce((sum, path) => sum + (info.files.find((f) => f.path === path)?.bytes ?? 0), 0);
      const work = approvals
        .require('model-download', `Download the model ${info.repo}`, `An agent wants to download ${wanted.length} file${wanted.length === 1 ? '' : 's'} (${bytesText(bytes)}) of ${info.repo} from huggingface.co into the project: ${wanted.slice(0, 6).join(', ')}${wanted.length > 6 ? ` and ${wanted.length - 6} more` : ''}.${info.license ? ` Its licence: ${info.license}.` : ' It states no licence.'}`)
        .then(() => {
          if (!sameProject()) throw new Error('The open project changed while approving the download.');
          return hub.download({ ...a, files: wanted, revision: info.revision }, 'mcp');
        });
      return settleWithin(work, 'Downloading the model', 'list_ai_models');
    },
  );
}

const HERE = "Measured on this computer — one process of ONNX Runtime on its processor — never on the robot's: a check that the model loads, answers and what a call costs here, not the robot's latency or memory.";

/** Trying a model on this computer (package AI3): what can run it, and a run. */
function registerTrialTools(tool: ToolRegistrar, trials: ModelTrials, player?: PolicyPlayer): void {
  tool(
    'get_ai_runtime',
    {
      description:
        "What Robot Studio runs a model with on this computer: each runtime (ONNX Runtime, on the processor), whether it is installed, its version and the formats it runs. With id, also the last result of trying that model in this session (run_ai_model), whether its file is still the one that was run, whether a run is in progress, and the last time it was played in the physics (simulate_policy).",
      input: { id: z.string().optional().describe('A model of the project, by id or name') },
    },
    (a) => {
      const state = trials.state();
      if (a.id === undefined) return state;
      const { result, current, running } = trials.of(a.id);
      const played = player?.of(a.id);
      return {
        ...state,
        running,
        ...(result ? { result: { ...trialWords(result), inputs: result.inputs, outputs: result.outputs, at: result.at, current }, note: HERE } : { result: null }),
        ...(played ? { played: played.result ? { ...runWords(played.result), at: played.result.at } : null, playing: played.running } : {}),
      };
    },
  );

  tool(
    'run_ai_model',
    {
      description:
        "Run a model of the project on this computer, to see that it loads, what comes out and what a call costs: the Try it here block of the AI place. ONNX models (get_ai_runtime says what runs). " +
        "Its inputs are filled by fill — random numbers between -1 and 1 with a fixed seed (the default), zeros or ones; a whole-number input gets zeros unless ones is asked for — or give an input its own numbers in values (by the input's name, row by row, as many as its shape holds: the observation the code will feed a policy, say). A size the model leaves open (batch) is 1 unless sizes names it. " +
        "The answer: each input as it was fed; each output with its shape, its first numbers, its least, greatest and mean and how many are not finite (NaN or infinite — a model that gives those is broken for that input); the time to load, the first call, and the median of the timed calls after it; the memory the runtime's process gained. " +
        "All of it is this computer's, on one thread unless threads says more — never the robot's. The measurement in a line is kept with the model (list_ai_models: triedHere); nothing of the design changes. A model that takes long answers pending: read it with get_ai_runtime.",
      input: {
        id: z.string().describe('The model, by id or name'),
        fill: z.enum(TRIAL_FILLS as [string, ...string[]]).optional(),
        values: z.record(z.string(), z.array(z.number())).optional().describe('The numbers of an input, by its name'),
        sizes: z.record(z.string(), z.number().int().min(1)).optional().describe('A size for each open dimension, by its name; "?" for one without a name'),
        runs: z.number().int().min(1).max(MAX_TRIAL_RUNS).optional().describe('Timed calls after the first (20)'),
        threads: z.number().int().min(1).max(MAX_TRIAL_THREADS).optional(),
        seed: z.number().int().min(0).optional(),
      },
    },
    async (a) => {
      const { id, ...spec } = a;
      const work = trials.run(id, spec, 'mcp').then((result) => ({ model: id, ...trialWords(result), inputs: result.inputs, outputs: result.outputs, note: HERE }));
      return settleWithin(work, 'Running the model', 'get_ai_runtime');
    },
  );
}

const SIMULATED = "Played in Robot Studio's own physics (MuJoCo): simplified collision shapes and an assumed servo model, on the robot as it is designed now. A check before hardware, not a proof that the real robot walks.";

/** A policy played on the robot in the physics engine (package AI3). */
function registerPlayTools(tool: ToolRegistrar, player: PolicyPlayer): void {
  tool(
    'simulate_policy',
    {
      description:
        "Play a policy of the project on the robot in the physics engine (MuJoCo): the robot stands on the ground as it is built, and at the policy's own rate it is fed what a controller on the robot would sense — the body's velocity, turn rate and orientation, every joint's position and speed, the velocity it is told to walk at, its own last action — and its answer is where the servos are sent. " +
        "It needs the policy's wiring: what each input and output is and the joints in their order, read from the description its exporter wrote beside it (the .yaml of Isaac Lab's leapp export — bring the whole folder in; list_ai_models shows a model's wiring), and its joints have to be joints of this robot, by name. " +
        "Give the command — forward_m_s, left_m_s, turn_rad_s; all left out, it is told to stand still — and seconds (5; at most " + MAX_PLAY_SECONDS + "). " +
        "The answer: what it was told and what it did (its average speed along and across its own heading, and its turn rate), how far the body went and turned, the most it leaned, the peak servo load in percent of stall torque, whether it fell, and the body's path seen from above. " +
        "Hold what it did against what it was told at several commands (forward, backward, sideways, turning, standing) before calling a policy good. Nothing is stored in the project. A run that takes long answers pending: get_ai_runtime with the model's id gives the result once it is done.",
      input: {
        id: z.string().describe('The model, by id or name'),
        seconds: z.number().min(0.5).max(MAX_PLAY_SECONDS).optional().describe('Simulated time, default 5 s'),
        forward_m_s: z.number().optional().describe('Forward speed it is told, m/s (negative: backward)'),
        left_m_s: z.number().optional().describe('Sideways speed it is told, m/s, to its left (negative: right)'),
        turn_rad_s: z.number().optional().describe('Turn rate it is told, rad/s, counter-clockwise seen from above'),
      },
    },
    async (a) => {
      const { id, ...spec } = a;
      const work = player.simulate(id, spec).then((result) => ({ model: result.model, ...runWords(result), path_mm: result.path, notes: result.notes, note: SIMULATED }));
      return settleWithin(work, 'Playing the policy', 'get_ai_runtime');
    },
  );
}
