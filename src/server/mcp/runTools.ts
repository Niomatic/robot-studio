import { z } from 'zod';
import type { Command } from '@core/commands';
import { describeTarget } from '@core/deploy';
import type { McpContext, ToolRegistrar } from '../mcp';
import type { RunService } from '../python/RunService';

/**
 * MCP tools for the Code place's Run console (brief 126): Python on this computer, and a Linux
 * controller's files deployed to its device. Running code and sending files to a device wait
 * for the person's yes in the window.
 */
export function registerRunTools(tool: ToolRegistrar, ctx: McpContext, runs: RunService, run: (cmd: Command) => Record<string, unknown>): void {
  const { approvals, store } = ctx;

  tool(
    'list_python_interpreters',
    { description: "The Python interpreters installed on the person's computer (the py launcher, the PATH), each with its version, and the one runs use. refresh looks again.", write: false, input: { refresh: z.boolean().optional() } },
    (a) => runs.interpreters(!!a.refresh),
  );

  tool(
    'choose_python_interpreter',
    { description: 'Make runs use this Python interpreter on this computer (a path from list_python_interpreters, or another python.exe that answers with its version). A setting of the computer, not of the project.', input: { path: z.string().min(1) } },
    (a) => runs.choose(a.path),
  );

  tool(
    'run_python',
    {
      description:
        "Run a controller's Python file on the person's computer with the chosen interpreter, in a folder holding that controller's files and its generated pins.py; its output goes to the Run console (Code place, Alt+4). Waits for the person's approval: the program runs as them. One job at a time; read_run_output for what it printed; stop_run to stop it. A Raspberry Pi's program that needs the Pi's camera or GPIO will not run here — deploy_controller copies it to the Pi.",
      input: { partId: z.string().min(1), path: z.string().min(1).describe('A .py file of that controller, e.g. main.py') },
    },
    async (a) => {
      const { chosen } = await runs.interpreters();
      await approvals.require('run', `Run ${a.path} of ${a.partId}`, `An agent wants to run ${a.path} of ${a.partId} on this computer with Python ${chosen?.version ?? '(none found)'}. The program runs as you, with your files and network.`);
      return runs.run(a.partId, a.path);
    },
  );

  tool('stop_run', { description: 'Stop the job of the Run console (a Python run or a deploy).', write: false }, () => {
    runs.stop();
    return runs.state;
  });

  tool(
    'read_run_output',
    { description: 'The Run console: which job (run / deploy), whether it is still running, its exit code, and the last characters it printed.', write: false, input: { chars: z.number().int().min(1).max(300_000).optional() } },
    (a) => ({ ...runs.state, text: runs.read(a.chars ?? 20_000) }),
  );

  tool(
    'set_deploy_target',
    {
      description: "Where a Linux controller's (a Raspberry Pi's) files are deployed: host as user@host (pi@hexapod.local), the folder on it (~/hexapod), the SSH port if not 22. Robot Studio signs in with the person's SSH key and never asks for a password. null host forgets the target.",
      input: { partId: z.string().min(1), host: z.string().nullable(), path: z.string().optional(), port: z.number().int().optional() },
    },
    (a) => run({ type: 'firmware.config', partId: a.partId, deploy: a.host === null ? null : { host: a.host, path: a.path ?? '', ...(a.port ? { port: a.port } : {}) } }),
  );

  tool(
    'deploy_controller',
    {
      description: "Copy a Linux controller's files (with its generated pins.py) to its device over SSH (set_deploy_target first). Waits for the person's approval. The output goes to the Run console; read_run_output says how it went. It copies only — nothing is started on the device.",
      input: { partId: z.string().min(1) },
    },
    async (a) => {
      const target = store.project.parts.find((p) => p.id === a.partId)?.build?.deploy;
      await approvals.require('deploy', `Deploy ${a.partId}`, `An agent wants to copy ${a.partId}'s files to ${target ? describeTarget(target) : 'its device'} over SSH, with your SSH key.`);
      return runs.deploy(a.partId);
    },
  );
}
