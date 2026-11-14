import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import type { Sketch } from '@core/sketch';
import { locateCli } from '../firmware/CliLocator';
import { runProcess } from '../firmware/process';
import { indexArgs } from '../firmware/releases';

export interface CompilationCommand {
  directory: string;
  file: string;
  arguments: string[];
}

export interface CompilationContext {
  mode: 'board' | 'generic';
  entries: CompilationCommand[];
  warning?: string;
}

const sourceFile = /\.(ino|c|cc|cpp|cxx|h|hh|hpp|hxx|inc|tpp)$/i;
const normalized = (file: string, directory: string) => resolve(directory, file).replace(/\\/g, '/').toLowerCase();
const TOOL_CHECK_MS = 10_000;
const CONTEXT_MAX_AGE_MS = 60_000;

function generic(sketch: Sketch, root: string, warning: string): CompilationContext {
  return {
    mode: 'generic', warning,
    entries: sketch.files.filter((item) => sourceFile.test(item.path)).map((item) => {
      const file = resolve(root, item.path);
      return { directory: root, file, arguments: ['clang++', '-x', item.path.endsWith('.c') ? 'c' : 'c++', '-I', root, '-c', file] };
    }),
  };
}

/** Accept compiler argument arrays from our trusted CLI, never shell command strings from a project. */
export function mapCompilationDatabase(raw: unknown, sketch: Sketch, root: string): CompilationCommand[] {
  if (!Array.isArray(raw)) throw new Error('The Arduino compilation database is not a list.');
  const commands: CompilationCommand[] = raw.map((entry: unknown) => {
    const value = entry as Partial<CompilationCommand> | null;
    if (!value || typeof value.directory !== 'string' || !isAbsolute(value.directory) || typeof value.file !== 'string' || !Array.isArray(value.arguments)
      || value.arguments.length < 2 || !value.arguments.every((arg) => typeof arg === 'string' && !arg.includes('\0'))) {
      throw new Error('The Arduino compilation database must contain directory, file and arguments arrays.');
    }
    if (value.arguments.some((arg) => /^(?:-fplugin(?:=|$)|-load$|-plugin$|-Xclang$)/.test(arg))) throw new Error('Plugin-loading compiler flags are not supported by language intelligence.');
    return value as CompilationCommand;
  });
  const main = commands.find((entry) => normalized(entry.file, entry.directory).endsWith(`/sketch/${sketch.main.toLowerCase()}.cpp`))
    ?? commands.find((entry) => normalized(entry.file, entry.directory) === normalized(sketch.main, root));
  if (!main) throw new Error('Arduino did not produce a compilation command for the main sketch.');
  return sketch.files.filter((item) => sourceFile.test(item.path)).map((item) => {
    const file = resolve(root, item.path);
    const command = commands.find((entry) => normalized(entry.file, entry.directory) === normalized(file, root)
      || normalized(entry.file, entry.directory).endsWith(`/sketch/${item.path.toLowerCase()}`)) ?? main;
    const original = normalized(command.file, command.directory);
    const args = [command.arguments[0]];
    for (let i = 1; i < command.arguments.length; ++i) {
      const argument = command.arguments[i];
      if (['-o', '-MF', '-MT', '-MQ', '-x'].includes(argument)) { ++i; continue; }
      if (normalized(argument, command.directory) === original) continue;
      args.push(argument);
    }
    args.push('-I', root, '-x', item.path.endsWith('.c') ? 'c' : 'c++');
    if (item.path.toLowerCase().endsWith('.ino')) args.push('-include', 'Arduino.h');
    args.push(file);
    return { directory: command.directory, file, arguments: args };
  });
}

/** Produces target-specific flags without executing the compiler named by a compilation database. */
export class CompilationDatabase {
  private cache = new Map<string, { key: string; tool: string | null; checkedAt: number; generatedAt: number; context: CompilationContext }>();

  constructor(private toolsDir: string) {}

  async prepare(sketch: Sketch, root: string): Promise<CompilationContext> {
    // Body edits need fresh text, while dependency/directive changes require fresh board flags.
    const inputs = sketch.files.map((item) => [item.path, item.content.replace(/\\\r?\n/g, '').match(/^\s*#.*$/gm) ?? []]);
    const key = createHash('sha256').update(JSON.stringify([process.env.ROBOT_STUDIO_ARDUINO_CLI, sketch.fqbn, inputs])).digest('hex');
    const previous = this.cache.get(root);
    // Installed cores/libraries can change without changing the FQBN or the CLI binary.
    if (previous?.key === key && Date.now() - previous.checkedAt < TOOL_CHECK_MS && Date.now() - previous.generatedAt < CONTEXT_MAX_AGE_MS) return previous.context;
    const located = await locateCli(this.toolsDir);
    if (!located) {
      const context = generic(sketch, root, 'Generic C/C++ only: Arduino CLI is unavailable. Install the toolchain and this board package in the Code Program flow for board-aware completion.');
      this.cache.set(root, { key, tool: null, checkedAt: Date.now(), generatedAt: Date.now(), context });
      return context;
    }
    const tool = `${located.cli.path}\n${located.version}`;
    if (previous?.key === key && previous.tool === tool && previous.context.mode === 'board' && Date.now() - previous.generatedAt < CONTEXT_MAX_AGE_MS) {
      previous.checkedAt = Date.now();
      return previous.context;
    }
    const build = join(root, '.arduino', key.slice(0, 16));
    mkdirSync(build, { recursive: true });
    let context: CompilationContext;
    try {
      const result = await runProcess(located.cli.path, [
        'compile', '--only-compilation-database', '--fqbn', sketch.fqbn,
        '--build-path', build, '--json', '--no-color', ...indexArgs(sketch.core), root,
      ], { timeoutMs: 60_000 });
      if (result.code !== 0) throw new Error(result.timedOut ? 'Arduino compilation-database generation timed out.' : (result.stderr || result.stdout || 'Arduino compilation-database generation failed.').trim().slice(-1200));
      context = { mode: 'board', entries: mapCompilationDatabase(JSON.parse(readFileSync(join(build, 'compile_commands.json'), 'utf8')), sketch, root) };
    } catch (error) {
      context = generic(sketch, root, `Generic C/C++ only: ${error instanceof Error ? error.message : String(error)} Check this controller's target and install its board package in the Code Program flow.`);
    }
    this.cache.set(root, { key, tool, checkedAt: Date.now(), generatedAt: Date.now(), context });
    return context;
  }
}
