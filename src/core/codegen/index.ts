import { generatePinMap } from '../pinmap';
import { aiFile } from './aiFile';
import type { ModuleDef, ModuleLookup, PartInstance, Project } from '../types';
import { codeModel } from './model';
import { motionsFile } from './motionsFile';
import { generatedKind, generatedNames, languageOf, type CodeLanguage, type GeneratedId, type GeneratedName } from './names';
import { robotFile } from './robotFile';

/**
 * Code generated from the model (package C4 of docs/robot-building-plan.md): the files Robot Studio writes
 * for every controller from the design, so that a program never carries a copy of a number the design owns.
 * Each kind is one generator behind one interface, listed in GENERATORS: a new generated file is a name in
 * names.ts, a generator here and nothing else — the editor, the build, the language server and MCP read the list.
 */

export * from './names';
export { codeModel, type CodeCommand, type CodeDevice, type CodeJoint, type CodeLimb, type CodeModel } from './model';
export type { Drive } from './drive';

interface Context {
  project: Project;
  lookup: ModuleLookup;
  part: PartInstance;
  def: ModuleDef;
  language: CodeLanguage;
}

const controllerName = (c: Context): string => `${c.part.id} (${c.def.name})`;

const GENERATORS: Record<GeneratedId, (c: Context) => string> = {
  pins: (c) => generatePinMap(c.project, c.lookup, c.part.id),
  robot: (c) => robotFile(codeModel(c.project, c.lookup, c.part.id), controllerName(c), c.language),
  motions: (c) => motionsFile(c.project, controllerName(c), c.language),
  ai: (c) => aiFile(c.project, c.part.id, controllerName(c), c.language),
};

export interface GeneratedFile extends GeneratedName {
  content: string;
}

// A generated file is asked for again and again for the same design (an open tab, a build, a search): keep it for
// the same project object read through the same lookup — a changed library gives another lookup, so nothing stale is kept.
const cache = new WeakMap<Project, WeakMap<ModuleLookup, Map<string, string>>>();

function contextOf(project: Project, lookup: ModuleLookup, partId: string): Context | null {
  const part = project.parts.find((p) => p.id === partId);
  const def = part && lookup(part.moduleId);
  return part && def?.programmable ? { project, lookup, part, def, language: languageOf(def) } : null;
}

/** The text of one generated file of a controller; null when the path names none. */
export function generatedSource(project: Project, lookup: ModuleLookup, partId: string, path: string): string | null {
  const c = contextOf(project, lookup, partId);
  const kind = c && generatedKind(c.def, path);
  if (!c || !kind) return null;
  let byLookup = cache.get(project);
  if (!byLookup) cache.set(project, (byLookup = new WeakMap()));
  let kept = byLookup.get(lookup);
  if (!kept) byLookup.set(lookup, (kept = new Map()));
  const key = `${partId}\n${path}`;
  let text = kept.get(key);
  if (text === undefined) kept.set(key, (text = GENERATORS[kind.id](c)));
  return text;
}

/** Every generated file of a controller, with its text. */
export function generatedFiles(project: Project, lookup: ModuleLookup, partId: string): GeneratedFile[] {
  const c = contextOf(project, lookup, partId);
  return c ? generatedNames(c.def).map((k) => ({ ...k, content: generatedSource(project, lookup, partId, k.path)! })) : [];
}

/** Whether a path is one of the controller's generated files. */
export const isGeneratedPath = (def: ModuleDef | undefined, path: string): boolean => !!def?.programmable && !!generatedKind(def, path);

/**
 * A controller's files as they are built and run: its own, then every generated file. A file of its own that
 * carries a generated file's name (from a project older than that generator) is the one that is used.
 */
export function withGenerated(project: Project, lookup: ModuleLookup, partId: string, own: { path: string; content: string }[]): { path: string; content: string }[] {
  const mine = new Set(own.map((f) => f.path));
  return [...own, ...generatedFiles(project, lookup, partId).filter((f) => !mine.has(f.path)).map((f) => ({ path: f.path, content: f.content }))];
}
