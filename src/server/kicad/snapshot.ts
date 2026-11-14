import { mkdirSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { makeLookup } from '@core/project';
import { boardById, projectForBoard } from '@core/boards';
import type { ModuleLookup, Project } from '@core/types';
import { PCB_MODEL_ASSETS } from '@core/pcbModelAssets';
import type { ProjectStore } from '../store';

export interface DesignSnapshot {
  project: Project;
  /** The same immutable revision before board scoping, for electrical release gates. */
  systemProject: Project;
  lookup: ModuleLookup;
  source: { projectId: string; revision: number; catalogHash: string; boardId?: string };
}

/** Library edits do not increment the project revision. Bind every used definition too. */
export function catalogIdentity(store: ProjectStore): string {
  const definitions = [...new Set(store.project.parts.map((part) => part.moduleId))].sort().map((id) => [id, store.lookup(id)]);
  const models = [...new Set(store.project.parts.flatMap((part) => store.lookup(part.moduleId)?.footprint?.models?.map((model) => model.assetId) ?? []))].sort().map((id) => [id, PCB_MODEL_ASSETS[id]]);
  return createHash('sha256').update(JSON.stringify({ definitions, models })).digest('hex');
}

export function designSnapshot(store: ProjectStore, boardId?: string): DesignSnapshot {
  const full = structuredClone(store.project);
  const selected = boardId === undefined ? undefined : boardById(full, boardId);
  const project = selected ? projectForBoard(full, selected.id) : full;
  if (selected) project.name = `${full.name} - ${selected.name}`;
  const catalog = new Map(structuredClone(store.catalog).map((def) => [def.id, def]));
  return { project, systemProject: full, lookup: makeLookup(project, (id) => catalog.get(id)), source: { projectId: project.id, revision: store.rev, catalogHash: catalogIdentity(store), ...(selected ? { boardId: selected.id } : {}) } };
}

/** Each run writes its own directory; a failed or cancelled job cannot replace prior exports. */
export function exportFolder(exportsDir: string, project: Project): string {
  mkdirSync(exportsDir, { recursive: true });
  const name = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'robot';
  return mkdtempSync(join(exportsDir, `${name}-kicad-`));
}
