import { z } from 'zod';
import { isPythonEnvironmentId, PYTHON_ENVIRONMENT_SETTING } from '@core/pythonEnvironment';
import type { McpContext, ToolRegistrar } from '../mcp';
import type { EnvironmentService } from '../python/EnvironmentService';
import type { RunService } from '../python/RunService';
import { environmentBase } from '../python/environmentBase';
import { settleWithin } from './settle';

const name = z.string().trim().min(1).max(80);
const path = z.string().min(1).max(1024).describe('An executable path from list_python_environments → system.list');
const id = z.string().refine(isPythonEnvironmentId, 'Expected a Python environment ID from list_python_environments.');

export function registerEnvironmentTools(tool: ToolRegistrar, ctx: McpContext, environments: EnvironmentService, runs: RunService): void {
  tool('list_python_environments', {
    description: 'List shared Python environments on this computer, the open project’s selection, and the available base interpreters. An unset selection uses System Python. Use set_settings with scope project and code.environment set to an environment ID or null. Isaac Lab uses its own add-on runtime.',
    input: { refresh: z.boolean().optional() },
  }, async ({ refresh }) => {
    const { list, chosen } = await runs.systemInterpreters(!!refresh);
    return {
      ...environments.list(),
      projectEnvironmentId: ctx.store.project.preferences?.[PYTHON_ENVIRONMENT_SETTING] || null,
      system: { list: list.filter((interpreter) => interpreter.source !== 'added'), chosen },
    };
  });

  tool('create_python_environment', {
    description: 'Create a reusable virtual environment on this computer from an installed Python. Projects can select the returned ID independently.',
    input: { name, path },
    write: true,
  }, async (a) => settleWithin(environments.create(a.name, await environmentBase(runs, a.path)), 'Creating the Python environment', 'list_python_environments or list_background_jobs'));

  tool('register_python_environment', {
    description: 'Register a detected Python interpreter as a named shared environment. A person can also register a local executable path in Settings → Environments. Manage packages for the registered interpreter with its existing package manager.',
    input: { name, path },
    write: true,
  }, async (a) => environments.register(a.name, await environmentBase(runs, a.path)));

  tool('rename_python_environment', {
    description: 'Rename a shared Python environment on this computer. Projects continue to select it by the same ID.',
    input: { id, name },
    write: true,
  }, (a) => environments.rename(a.id, a.name));

  tool('remove_python_environment', {
    description: 'Unregister a shared Python environment when the person asks. Its files stay on disk. Projects that selected it must pick an available environment or System Python before running.',
    input: { id },
    write: true,
  }, (a) => environments.remove(a.id));

  tool('install_python_package', {
    description: 'Install a wheel and its dependencies from PyPI into a managed shared Python environment. The person approves each installation. The change applies to all projects using the destination environment.',
    input: { id, packageSpec: z.string().trim().min(1).max(240).describe('Package name or exact version, for example numpy or numpy==2.2.6') },
    write: true,
  }, (a) => {
    const prepared = environments.prepareInstall(a.id, a.packageSpec);
    const work = ctx.approvals.require(
      'python-package',
      `Install ${prepared.packageSpec} in ${prepared.environment.name}`,
      `An agent wants to install ${prepared.packageSpec} and its dependencies from PyPI in "${prepared.environment.name}" (${prepared.environment.interpreter}). This changes the shared environment for every project using it.`,
    ).then(() => environments.install(prepared));
    return settleWithin(work, 'Approval or package installation', 'list_background_jobs');
  });
}
