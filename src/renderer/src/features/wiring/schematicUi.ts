import { assemblyPath, isInside } from '@core/assembly';
import { partsForBoard, projectBoards } from '@core/boards';
import { electricalRole, partsForElectricalRole, type SchematicSection } from '@core/electricalRole';
import { boardSheets, partsForSchematicSheet } from '@core/schematicSheets';
import type { ModuleLookup, PartInstance, Project } from '@core/types';

export type SchematicAddKind = 'board' | 'sheet' | 'component' | 'actuator' | 'battery' | 'module' | 'block';
export const SCHEMATIC_ADD_KINDS: { kind: SchematicAddKind; name: string; description: string }[] = [
  { kind: 'board', name: 'Control board', description: 'An independent PCB with its own schematic sheets.' },
  { kind: 'sheet', name: 'Sheet', description: 'A schematic page inside a control board.' },
  { kind: 'component', name: 'Board component', description: 'A resistor, capacitor, connector or chip on a board sheet.' },
  { kind: 'actuator', name: 'Actuator', description: 'A motor or servo with one device workspace.' },
  { kind: 'battery', name: 'Battery', description: 'A power pack in its own dedicated group.' },
  { kind: 'module', name: 'Module', description: 'A bought assembly with a predefined external pinout.' },
  { kind: 'block', name: 'Design block', description: 'A piece of circuit saved before, placed with its connections.' },
];

export interface SchematicDocument {
  key: string;
  section: Exclude<SchematicSection, 'overview'>;
  name: string;
  parent: string;
  boardId?: string;
  sheetId?: string;
  assemblyId?: string | null;
}

export type SchematicManageTarget = { kind: 'board'; boardId: string } | { kind: 'sheet'; boardId: string; sheetId: string } | { kind: 'part'; partId: string };

/** A document is navigation state, never another editable electrical model. */
export function schematicDocument(project: Project, section: SchematicSection, boardId: string | null, sheetId: string | null, assemblyId: string | null): SchematicDocument | null {
  if (section === 'overview') return null;
  if (section === 'boards') {
    const board = projectBoards(project).find((item) => item.id === boardId) ?? projectBoards(project)[0];
    const sheet = boardSheets(project, board.id).find((item) => item.id === sheetId) ?? boardSheets(project, board.id)[0];
    return { key: `board:${board.id}:${sheet.id}`, section, name: sheet.name, parent: board.name, boardId: board.id, sheetId: sheet.id };
  }
  const group = { actuators: 'Actuators', batteries: 'Batteries', modules: 'Modules' }[section];
  const assembly = section === 'actuators' ? undefined : project.assemblies.find((item) => item.id === assemblyId);
  return { key: `${section}:${assembly?.id ?? 'all'}`, section, name: assembly?.name ?? group, parent: group, assemblyId: assembly?.id ?? null };
}

export function schematicDocumentParts(project: Project, lookup: ModuleLookup, document: SchematicDocument): PartInstance[] {
  if (document.section === 'boards') return partsForSchematicSheet(project, document.boardId!, document.sheetId).filter((part) => ['component', 'module'].includes(electricalRole(lookup(part.moduleId)) ?? ''));
  const role = { actuators: 'actuator', batteries: 'battery', modules: 'module' }[document.section] as 'actuator' | 'battery' | 'module';
  return partsForElectricalRole(project, lookup, role).filter((part) => document.section === 'actuators' || isInside(project, part, document.assemblyId ?? null));
}

export interface SchematicEndpoint { section: 'boards' | 'actuators' | 'batteries' | 'modules'; boardId: string; partId: string; pinId: string }
export function endpointParts(project: Project, lookup: ModuleLookup, endpoint: SchematicEndpoint): PartInstance[] {
  if (endpoint.section === 'boards') {
    const board = projectBoards(project).find((item) => item.id === endpoint.boardId);
    return board ? partsForBoard(project, board.id).filter((part) => ['component', 'module'].includes(electricalRole(lookup(part.moduleId)) ?? '')) : [];
  }
  const role = { actuators: 'actuator', batteries: 'battery', modules: 'module' }[endpoint.section] as 'actuator' | 'battery' | 'module';
  return partsForElectricalRole(project, lookup, role);
}

export function currentSchematicEndpoint(project: Project, lookup: ModuleLookup, value: SchematicEndpoint): SchematicEndpoint {
  const boardId = projectBoards(project).some((board) => board.id === value.boardId) ? value.boardId : projectBoards(project)[0].id;
  const normalized = { ...value, boardId };
  const parts = endpointParts(project, lookup, normalized);
  const part = boardId === value.boardId || value.section !== 'boards' ? parts.find((item) => item.id === value.partId) : undefined;
  const pin = part && lookup(part.moduleId)?.pins?.find((item) => item.id === value.pinId);
  return { ...normalized, partId: part?.id ?? '', pinId: pin?.id ?? '' };
}

export const electricalAssemblyName = (project: Project, part: PartInstance): string => assemblyPath(project, part.assemblyId).map((item) => item.name).join(' / ') || 'Robot';
