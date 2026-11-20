import { generatedSource, isGeneratedPath } from '@core/codegen';
import { makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';

/**
 * A controller's source file as a Monaco model: one model per file for as long as the window
 * has the project open, so tabs keep their undo history, and definitions and usages in other
 * files can be shown. The one place such models are made.
 */

export interface SourceRef {
  partId: string;
  path: string;
}

export interface Source extends SourceRef {
  projectId: string;
}

export const refKey = (r: SourceRef): string => `${r.partId}/${r.path}`;
export const sameRef = (a: SourceRef | null | undefined, b: SourceRef | null | undefined): boolean => !!a && !!b && a.partId === b.partId && a.path === b.path;
export const languageOfPath = (path: string): 'cpp' | 'python' => (/\.py$/i.test(path) ? 'python' : 'cpp');

const sources = new WeakMap<monaco.editor.ITextModel, Source>();

export const sourceOf = (model: monaco.editor.ITextModel | null | undefined): Source | undefined => (model ? sources.get(model) : undefined);

/** Ties a model to its file, for the language features. */
export function registerSource(model: monaco.editor.ITextModel, source: Source): () => void {
  sources.set(model, source);
  return () => { if (sources.get(model) === source) sources.delete(model); };
}

export const uriOf = (projectId: string, ref: SourceRef): monaco.Uri => monaco.Uri.from({ scheme: 'robot-source', authority: projectId, path: `/${ref.partId}/${ref.path}` });

/** The file a robot-source URI names in the project open now; null for another project or scheme. */
export function refOfUri(uri: monaco.Uri): SourceRef | null {
  if (uri.scheme !== 'robot-source' || uri.authority !== useApp.getState().project?.id) return null;
  const [, partId, ...path] = uri.path.split('/');
  return partId && path.length ? { partId, path: path.join('/') } : null;
}

// One lookup for a project and catalogue: the generated files are kept for it (core/codegen), so a tab that is open costs nothing until the design changes.
let lookedUp: { project: Project; catalog: unknown; lookup: ReturnType<typeof makeLookup> } | null = null;
function lookupOf(project: Project) {
  const { catalog } = useApp.getState();
  if (lookedUp?.project !== project || lookedUp.catalog !== catalog) lookedUp = { project, catalog, lookup: makeLookup(project, (id) => catalog.find((m) => m.id === id)) };
  return lookedUp.lookup;
}

/** Whether the file is one Robot Studio generates for the controller (read only: it follows the design), and not a file of the project's own. */
export function isGenerated(project: Project, ref: SourceRef): boolean {
  if (project.firmware.some((f) => f.partId === ref.partId && f.path === ref.path)) return false;
  const part = project.parts.find((p) => p.id === ref.partId);
  return !!part && isGeneratedPath(lookupOf(project)(part.moduleId), ref.path);
}

/** The text of a file as the project has it now (a generated file as the design gives it now); null when there is no such file. */
export function textOf(project: Project, ref: SourceRef): string | null {
  const file = project.firmware.find((f) => f.partId === ref.partId && f.path === ref.path);
  if (file) return file.content;
  return generatedSource(project, lookupOf(project), ref.partId, ref.path);
}

/** The model of a file of the project open now, made on first use; null when the file does not exist. */
export function ensureModel(ref: SourceRef): monaco.editor.ITextModel | null {
  const project = useApp.getState().project;
  if (!project) return null;
  const uri = uriOf(project.id, ref);
  const existing = monaco.editor.getModel(uri);
  if (existing) return existing;
  const text = textOf(project, ref);
  if (text === null) return null;
  const model = monaco.editor.createModel(text, languageOfPath(ref.path), uri);
  registerSource(model, { projectId: project.id, ...ref });
  return model;
}

/** Every source model of a project that is no longer open, or of a file that is gone, is let go. */
export function pruneModels(project: Project | null): void {
  for (const model of monaco.editor.getModels()) {
    if (model.uri.scheme !== 'robot-source') continue;
    const ref = model.uri.authority === project?.id ? refOfUri(model.uri) : null;
    if (!ref || !project || textOf(project, ref) === null) model.dispose();
  }
}
