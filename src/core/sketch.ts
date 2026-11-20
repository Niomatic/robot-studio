import { withGenerated } from './codegen';
import { isPython, pinMapFileName } from './pinmap';
import type { ModuleDef, ModuleLookup, Project } from './types';

/** A controller's firmware laid out the way the Arduino build system expects it. */
export interface Sketch {
  partId: string;
  /** Folder name; Arduino requires it to equal the main .ino file's base name. */
  name: string;
  /** Main sketch file, e.g. "main.ino". */
  main: string;
  /** Fully qualified board name, e.g. "arduino:avr:nano". */
  fqbn: string;
  /** Platform that provides the board, e.g. "arduino:avr". */
  core: string;
  files: { path: string; content: string }[];
}

export const coreOfFqbn = (fqbn: string): string => fqbn.split(':').slice(0, 2).join(':');

/**
 * Collects everything needed to compile a controller: its source files plus the files generated
 * from the design (the pin map, the robot model, the motions). Throws with an actionable message when it cannot be built.
 */
export function buildSketch(project: Project, lookup: ModuleLookup, partId: string): Sketch {
  const part = project.parts.find((p) => p.id === partId);
  if (!part) throw new Error(`Part "${partId}" does not exist. Parts: ${project.parts.map((p) => p.id).join(', ') || 'none'}.`);
  const def = lookup(part.moduleId);
  if (!def?.programmable) throw new Error(`${partId} (${def?.name ?? part.moduleId}) is not a programmable controller.`);
  if (isPython(def)) {
    throw new Error(`${partId} (${def.name}) runs Python on the board itself — there is nothing to compile or flash. Copy its files to the board instead.`);
  }
  const fqbn = part.build?.fqbn ?? def.programmable.fqbn;
  if (!fqbn) throw new Error(`${partId} (${def.name}) has no board name (FQBN). Set one with the board field / set_firmware_target.`);

  const mine = project.firmware.filter((f) => f.partId === partId);
  const sketches = mine.filter((f) => !f.path.includes('/') && f.path.toLowerCase().endsWith('.ino'));
  const main = sketches.find((f) => f.path === 'main.ino') ?? sketches[0];
  if (!main) throw new Error(`${partId} has no .ino sketch file. Create one (for example "main.ino") with setup() and loop().`);
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]*\.ino$/i.test(main.path)) throw new Error(`"${main.path}" is not a usable sketch name. Rename it to something like "main.ino".`);

  return {
    partId,
    name: main.path.slice(0, -4),
    main: main.path,
    fqbn,
    core: coreOfFqbn(fqbn),
    files: withGenerated(project, lookup, partId, mine.map((f) => ({ path: f.path, content: f.content }))),
  };
}

export interface CompilerMessage {
  file: string;
  line: number;
  column?: number;
  severity: 'error' | 'warning';
  message: string;
}

/**
 * Extracts gcc-style diagnostics ("path:line:col: error: text") from compiler output.
 * Paths inside `sketchDir` are reported relative to it, so they match project file paths.
 */
export function parseCompilerOutput(text: string, sketchDir: string): CompilerMessage[] {
  const root = sketchDir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const out: CompilerMessage[] = [];
  const seen = new Set<string>();
  const re = /^(.+?):(\d+):(?:(\d+):)?\s*(fatal error|error|warning):\s*(.+)$/gm;
  for (const m of text.matchAll(re)) {
    let file = m[1].trim().replace(/\\/g, '/');
    if (file.toLowerCase().startsWith(`${root}/`)) file = file.slice(root.length + 1);
    else file = file.split('/').pop() ?? file;
    const entry: CompilerMessage = {
      file,
      line: Number(m[2]),
      ...(m[3] ? { column: Number(m[3]) } : {}),
      severity: m[4] === 'warning' ? 'warning' : 'error',
      message: m[5].trim(),
    };
    const key = `${entry.file}:${entry.line}:${entry.column}:${entry.severity}:${entry.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(entry);
    }
  }
  return out;
}

/**
 * Where a controller's code opens (brief 124): its main file — the sketch's .ino, a main.py — else its
 * first file, else the pin map the wiring generates (there before anyone writes code). `files` is how many
 * source files it has.
 */
export function codeEntry(project: Project, partId: string, def: ModuleDef): { path: string; files: number } {
  const files = project.firmware.filter((file) => file.partId === partId).map((file) => file.path);
  const path = files.find((p) => p.endsWith('.ino')) ?? files.find((p) => /(^|\/)main\.py$/.test(p)) ?? files[0] ?? pinMapFileName(def);
  return { path, files: files.length };
}
