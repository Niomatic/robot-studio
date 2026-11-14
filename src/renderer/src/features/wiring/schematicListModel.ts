import { assemblyPath } from '@core/assembly';
import { boardOfPart, interBoardNets, projectBoards } from '@core/boards';
import { electricalRole, partsForElectricalRole, type SchematicList, type SchematicSection } from '@core/electricalRole';
import { isSupplyNet } from '@core/pcb';
import { latestEdit } from '@core/schematicEdits';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import type { ModuleLookup, Net, PartInstance, Project } from '@core/types';
import { schematicDocument, schematicDocumentParts } from '@/features/wiring/schematicUi';

/**
 * The list pages of the Schematic place: what a group or a board holds, one row each — a picture,
 * a title, when it was last edited and what it holds in a few words. Pure: worked out from the project.
 */

type DeviceSection = 'actuators' | 'batteries' | 'modules';
export type ListTarget = { kind: 'boards' } | { kind: 'sheets'; boardId: string } | { kind: 'devices'; section: DeviceSection };

/** Where a row leads: the navigator's own navigation, plus the part to select and show. */
export interface ListOpen { section: SchematicSection; boardId?: string; sheetId?: string; list?: SchematicList; partId?: string }
export type ListPicture = { kind: 'sheet'; boardId: string; sheetId: string } | { kind: 'board'; boardId: string } | { kind: 'part'; partId: string };

export interface ListRow {
  key: string;
  /** Its id in the project: a sheet, board or part id. */
  tag: string;
  title: string;
  /** What it holds, in one line. */
  abstract: string;
  facts: string[];
  editedAt: string | null;
  picture: ListPicture;
  open: ListOpen;
}

export interface ListSection { key: string; title: string | null; rows: ListRow[] }

export interface ListPage {
  eyebrow: string;
  title: string;
  description: string;
  facts: string[];
  editedAt: string | null;
  /** What the rows are called in the column head. */
  noun: string;
  sections: ListSection[];
  empty: string;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The first few names, and how many more. */
export const nameList = (names: string[], shown = 4) => names.length <= shown ? names.join(' · ') : `${names.slice(0, shown).join(' · ')} · +${names.length - shown} more`;

/** The list a navigation state asks for; null when it asks for none. */
export function listTarget(project: Project, section: SchematicSection, boardId: string | null, list: SchematicList | null): ListTarget | null {
  if (!list || section === 'overview') return null;
  if (section !== 'boards') return list === 'group' ? { kind: 'devices', section } : null;
  if (list === 'group') return { kind: 'boards' };
  const board = projectBoards(project).find((item) => item.id === boardId);
  return board ? { kind: 'sheets', boardId: board.id } : null;
}

const netsOf = (project: Project, ids: Set<string>): Net[] => project.nets.filter((net) => net.nodes.some((node) => ids.has(node.partId)));
const sheetParts = (project: Project, lookup: ModuleLookup, boardId: string, sheetId: string) => schematicDocumentParts(project, lookup, schematicDocument(project, 'boards', boardId, sheetId, null)!);
const boardParts = (project: Project, lookup: ModuleLookup, boardId: string) => boardSheets(project, boardId).flatMap((sheet) => sheetParts(project, lookup, boardId, sheet.id));

function sheetRows(project: Project, lookup: ModuleLookup, boardId: string): ListRow[] {
  return boardSheets(project, boardId).map((sheet) => {
    const parts = sheetParts(project, lookup, boardId, sheet.id);
    const ids = new Set(parts.map((part) => part.id));
    const nets = netsOf(project, ids);
    const leaving = nets.filter((net) => net.nodes.some((node) => !ids.has(node.partId))).length;
    return {
      key: `${boardId}/${sheet.id}`, tag: sheet.id, title: sheet.name,
      abstract: sheet.description?.trim() || (parts.length ? nameList(parts.map((part) => `${part.id} ${part.name}`)) : 'An empty page, ready for its first component.'),
      facts: [count(parts.length, 'component'), count(nets.length, 'net'), ...(leaving ? [`${leaving} to other sheets`] : [])],
      editedAt: sheet.editedAt ?? null, picture: { kind: 'sheet', boardId, sheetId: sheet.id }, open: { section: 'boards', boardId, sheetId: sheet.id },
    };
  });
}

function boardRows(project: Project, lookup: ModuleLookup): ListRow[] {
  const between = interBoardNets(project);
  return projectBoards(project).map((board) => {
    const sheets = boardSheets(project, board.id);
    const parts = boardParts(project, lookup, board.id);
    const cables = between.filter((net) => net.endpoints.some((end) => end.boardId === board.id)).length;
    return {
      key: board.id, tag: board.id, title: board.name,
      abstract: board.description?.trim() || nameList(sheets.map((sheet) => sheet.name)),
      facts: [count(sheets.length, 'sheet'), count(parts.length, 'component'), count(netsOf(project, new Set(parts.map((part) => part.id))).length, 'net'), ...(cables ? [`${cables} to other boards`] : [])],
      editedAt: latestEdit(sheets.map((sheet) => sheet.editedAt)), picture: { kind: 'board', boardId: board.id }, open: { section: 'boards', boardId: board.id, list: 'board' },
    };
  });
}

function deviceRow(project: Project, lookup: ModuleLookup, part: PartInstance, section: DeviceSection): ListRow {
  const def = lookup(part.moduleId);
  const pins = def?.pins?.length ?? 0;
  const nets = netsOf(project, new Set([part.id]));
  const wired = new Set(nets.flatMap((net) => net.nodes.filter((node) => node.partId === part.id).map((node) => node.pinId))).size;
  // What it is wired to, by its signals: a supply or ground net reaches half the robot and says nothing.
  const peers = [...new Set(nets.filter((net) => !isSupplyNet(project, lookup, net)).flatMap((net) => net.nodes.map((node) => node.partId)).filter((id) => id !== part.id))];
  const mounted = schematicSheetOfPart(project, part.id);
  const board = mounted && projectBoards(project).find((item) => item.id === mounted.boardId);
  return {
    key: part.id, tag: part.id, title: part.name,
    abstract: [def?.name ?? part.moduleId, ...(board ? [`on ${board.name}`] : [])].join(' · '),
    facts: [count(pins, 'pin'), `${wired} connected`, ...(peers.length ? [`to ${nameList(peers, 3)}`] : [])],
    editedAt: part.schematicEditedAt ?? null, picture: { kind: 'part', partId: part.id }, open: { section, partId: part.id },
  };
}

/** Devices by the robot's own top-level sub-assemblies (a leg, the body), in the order they first appear. */
function deviceSections(project: Project, lookup: ModuleLookup, section: DeviceSection): ListSection[] {
  const role = section === 'actuators' ? 'actuator' : section === 'batteries' ? 'battery' : 'module';
  const groups = new Map<string, ListRow[]>();
  for (const part of partsForElectricalRole(project, lookup, role)) {
    const place = assemblyPath(project, part.assemblyId)[0]?.name ?? 'Robot';
    groups.set(place, [...groups.get(place) ?? [], deviceRow(project, lookup, part, section)]);
  }
  return [...groups].map(([place, rows]) => ({ key: place, title: groups.size > 1 || place !== 'Robot' ? place : null, rows }));
}

const DEVICES: Record<DeviceSection, { title: string; one: string; description: string; empty: string }> = {
  actuators: { title: 'Actuators', one: 'actuator', description: 'The motors and servos of the robot, listed by where they sit. They share one canvas: open one to see it there.', empty: 'No actuators yet. Add a motor or a servo to begin.' },
  batteries: { title: 'Batteries', one: 'battery', description: 'The power packs, each with its real connection pins.', empty: 'No batteries yet. Add a battery to begin.' },
  modules: { title: 'Modules', one: 'module', description: 'Bought devices with a predefined pinout: their external pins are wired here, their insides are not edited.', empty: 'No modules yet. Add a purchased module to begin.' },
};

export function listPage(project: Project, lookup: ModuleLookup, target: ListTarget): ListPage {
  if (target.kind === 'sheets') {
    const board = projectBoards(project).find((item) => item.id === target.boardId)!;
    const rows = sheetRows(project, lookup, board.id);
    const parts = boardParts(project, lookup, board.id);
    return {
      eyebrow: `Control board · ${board.id}`, title: board.name,
      description: board.description?.trim() || 'Every sheet is one drawing page of this board. They share its components, its nets and its PCB.',
      facts: [count(rows.length, 'sheet'), count(parts.length, 'component'), count(netsOf(project, new Set(parts.map((part) => part.id))).length, 'net')],
      editedAt: latestEdit(rows.map((row) => row.editedAt ?? undefined)), noun: 'Sheet', sections: [{ key: 'sheets', title: null, rows }], empty: 'This board has no sheets.',
    };
  }
  if (target.kind === 'boards') {
    const rows = boardRows(project, lookup);
    const loose = project.parts.filter((part) => electricalRole(lookup(part.moduleId)) === 'component' && boardOfPart(project, part.id) === null).length;
    return {
      eyebrow: 'Group', title: 'Control boards',
      description: 'Every control board is a PCB of its own, drawn on one or more schematic sheets.',
      facts: [count(rows.length, 'board'), count(rows.reduce((n, row) => n + boardSheets(project, row.tag).length, 0), 'sheet'), ...(loose ? [`${count(loose, 'component')} on no board`] : [])],
      editedAt: latestEdit(rows.map((row) => row.editedAt ?? undefined)), noun: 'Board', sections: [{ key: 'boards', title: null, rows }], empty: 'No control boards yet.',
    };
  }
  const info = DEVICES[target.section];
  const sections = deviceSections(project, lookup, target.section);
  const rows = sections.flatMap((section) => section.rows);
  return {
    eyebrow: 'Group', title: info.title, description: info.description,
    facts: [count(rows.length, info.one, info.one === 'battery' ? 'batteries' : undefined), ...(sections.length > 1 ? [count(sections.length, 'place')] : [])],
    editedAt: latestEdit(rows.map((row) => row.editedAt ?? undefined)), noun: info.one[0].toUpperCase() + info.one.slice(1), sections, empty: info.empty,
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');

/** An edit time as a person reads it, in local time: "Today, 22:41", "12 Nov, 14:03", "3 Mar 2025". */
export function editedLabel(iso: string | null, now = new Date()): { text: string; title: string } {
  if (!iso) return { text: 'Not recorded', title: 'No edit has been recorded since edit dates began to be kept.' };
  const at = new Date(iso);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  const date = `${at.getDate()} ${MONTHS[at.getMonth()]}`;
  const text = days === 0 ? `Today, ${time}` : days === 1 ? `Yesterday, ${time}` : at.getFullYear() === now.getFullYear() ? `${date}, ${time}` : `${date} ${at.getFullYear()}`;
  return { text, title: `Last edited ${date} ${at.getFullYear()}, ${time}:${two(at.getSeconds())}` };
}
