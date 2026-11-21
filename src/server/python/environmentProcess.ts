import { runProcess, type RunResult } from '../firmware/process';

const CREATE_TIMEOUT_MS = 120_000;
const INSTALL_TIMEOUT_MS = 15 * 60_000;

const PIP = [
  'import os, runpy, sys, sysconfig',
  'expected = sys.argv.pop(1)',
  'root = os.path.normcase(expected)',
  'if sys.prefix == sys.base_prefix or os.path.normcase(os.path.realpath(sys.prefix)) != root:',
  '    raise SystemExit("Python did not start in the selected environment.")',
  'os.chdir(expected)',
  // pip reads some PIP_* values directly, even with --isolated.
  'for key in list(os.environ):',
  '    if key.upper().startswith(("PIP_", "_PIP_")):',
  '        del os.environ[key]',
  "os.environ['PIP_CONFIG_FILE'] = os.devnull",
  'paths = sysconfig.get_paths()',
  'for key in ("purelib", "platlib", "scripts", "data"):',
  '    path = os.path.normcase(os.path.realpath(paths[key]))',
  '    if path != root and not path.startswith(root + os.sep):',
  '        raise SystemExit("pip would install files outside the selected environment.")',
  "runpy.run_module('pip', run_name='__main__')",
].join('\n');

export async function makeEnvironment(base: string, directory: string): Promise<void> {
  const result = await runProcess(base, ['-I', '-m', 'venv', directory], { timeoutMs: CREATE_TIMEOUT_MS });
  output(result, 'Creating the Python environment');
}

export async function installPackage(python: string, directory: string, spec: string): Promise<string> {
  const result = await runProcess(python, [
    '-I', '-c', PIP, directory, '--isolated', '--require-virtualenv', 'install',
    '--disable-pip-version-check', '--no-input', '--only-binary=:all:',
    '--index-url', 'https://pypi.org/simple', '--', spec,
  ], { timeoutMs: INSTALL_TIMEOUT_MS });
  return output(result, `Installing ${spec}`);
}

function output(result: RunResult, action: string): string {
  const message = [result.stdout.trim(), result.stderr.trim()].filter(Boolean).join('\n').slice(-8000);
  if (result.code !== 0) {
    const status = result.timedOut ? 'timed out' : result.code === null ? 'could not finish' : `failed (exit ${result.code})`;
    throw new Error(`${action} ${status}.${message ? `\n${message}` : ''}`);
  }
  return message;
}
