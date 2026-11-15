import type { ProjectStore } from '../store';
import type { CodeRename, LanguageService } from './LanguageService';

/** Renames a name across a controller's files as one step of the history; nothing is written if the code changed meanwhile. */
export async function applyRename(language: LanguageService, store: ProjectStore, input: CodeRename, origin: string) {
  const renamed = await language.rename(input);
  if (renamed.stale) throw new Error('The code changed while the rename was worked out; nothing was renamed. Try again.');
  store.dispatch({ type: 'firmware.writeMany', partId: input.partId, files: renamed.files }, origin);
  return { edits: renamed.edits, files: renamed.files.map((f) => f.path) };
}
