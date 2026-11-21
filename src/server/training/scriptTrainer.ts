import { existsSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { SCRIPT_TRAINER, readReport, splitCommand } from '@core/ai/training';
import type { TrainerDriver } from '../addons/host';
import type { PythonRuntime } from '../python/RunService';

/**
 * The app's own trainer (principle 9: universal and light): one command of the person's or an agent's, run in its
 * folder, followed by the JSON lines it prints (SCRIPT_PROTOCOL). It is how a LeRobot, Ultralytics or transformers
 * script — any training Robot Studio has no add-on for — is connected. Nothing is run through a shell.
 */
export function createScriptTrainer(selectedPython?: () => PythonRuntime | null): TrainerDriver {
  return {
    id: SCRIPT_TRAINER.id,
    ready: async () => ({ ready: true }),
    open(job) {
      const folder = String(job.recipe.folder ?? '');
      if (!isAbsolute(folder) || !existsSync(folder) || !statSync(folder).isDirectory()) throw new Error(`The folder to run in is not a folder of this computer: ${folder || '(none)'}. Give its full path.`);
      const [command, ...args] = splitCommand(String(job.recipe.command ?? ''));
      if (!command) throw new Error('Give the command to run: the program and its arguments, "python train.py --epochs 3".');
      const left = typeof job.recipe.model === 'string' ? resolve(folder, job.recipe.model) : undefined;
      // What it is to leave stays inside its folder: an agent's recipe does not reach the rest of the computer through it.
      if (left && (relative(folder, left).startsWith('..') || isAbsolute(relative(folder, left)))) throw new Error(`The model it leaves is inside its folder: "${job.recipe.model}" is not.`);
      const runtime = /^python3?(?:\.exe)?$/i.test(command) ? selectedPython?.() : null;
      const program = runtime?.interpreter.path ?? command;
      let given = false;
      return {
        next: () => {
          if (given) return undefined;
          given = true;
          return { label: 'Training', program, args, cwd: folder, env: { ...runtime?.env, PYTHONUNBUFFERED: '1', PYTHONUTF8: '1' } };
        },
        read: (line) => readReport(line),
        result: () => (left ? { model: { [existsSync(left) && statSync(left).isDirectory() ? 'folder' : 'file']: left, task: String(job.recipe.task ?? 'other') } } : {}),
      };
    },
  };
}
