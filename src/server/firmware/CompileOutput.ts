import type { BuildDiagnostic, BuildResult } from '@core/protocol';
import { parseCompilerOutput } from '@core/sketch';
import type { RunResult } from './process';

export interface CompileOutcome {
  ok: boolean;
  diagnostics: BuildDiagnostic[];
  size?: BuildResult['size'];
  log: string;
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function readSize(sections: unknown): BuildResult['size'] | undefined {
  if (!Array.isArray(sections)) return undefined;
  const of = (name: string) => sections.find((s) => s?.name === name);
  const flash = of('text');
  const ram = of('data');
  if (typeof flash?.size !== 'number') return undefined;
  return {
    flash: flash.size,
    ...(typeof flash.max_size === 'number' ? { flashMax: flash.max_size } : {}),
    ...(typeof ram?.size === 'number' ? { ram: ram.size } : {}),
    ...(typeof ram?.max_size === 'number' ? { ramMax: ram.max_size } : {}),
  };
}

/** Turns what `arduino-cli compile --json` printed into diagnostics, sizes and a readable log. */
export function readCompileOutput(run: RunResult, sketchDir: string): CompileOutcome {
  let json: any = null;
  try {
    json = JSON.parse(run.stdout);
  } catch {
    /* not JSON: the CLI failed before compiling; fall back to the raw text */
  }
  const compilerText = [text(json?.compiler_out), text(json?.compiler_err)].filter(Boolean).join('\n');
  const failure = text(json?.error) || (json ? '' : run.stdout);
  const log = [compilerText, failure, run.stderr, run.timedOut ? 'The compiler was stopped: it ran too long.' : ''].map((s) => s.trim()).filter(Boolean).join('\n');
  return {
    ok: run.code === 0 && json?.success !== false,
    diagnostics: parseCompilerOutput(`${compilerText}\n${run.stderr}`, sketchDir),
    size: readSize(json?.builder_result?.executable_sections_size),
    log,
  };
}
