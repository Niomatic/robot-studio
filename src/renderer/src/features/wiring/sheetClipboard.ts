/**
 * What was copied on a schematic sheet (Ctrl+C), for Ctrl+V: the symbols' part ids in one project. Kept by this window
 * only, as the 3D view keeps its own: another window or another program does not get it.
 */
let copied: { projectId: string; ids: string[] } | null = null;

export const copySymbols = (projectId: string, ids: string[]): void => { copied = { projectId, ids: [...ids] }; };

/** The copied ids that are still parts of this project; null when nothing of it was copied. */
export function copiedSymbols(projectId: string, exists: (id: string) => boolean): string[] | null {
  if (!copied || copied.projectId !== projectId) return null;
  return copied.ids.filter(exists);
}
