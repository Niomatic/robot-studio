import { Bot, Box, Library, Puzzle, SlidersHorizontal, Warehouse, Wrench, type LucideIcon } from 'lucide-react';
import { SETTINGS, type SettingDef, type SettingSection } from '@core/settings';
import { workspaceInfo } from '@/app/workspaces';
import type { SettingsPage } from '@/state/store';

export interface PageInfo {
  id: SettingsPage;
  title: string;
  icon: LucideIcon;
  /** One line under its title: what is set there. */
  about: string;
}

const place = (id: Parameters<typeof workspaceInfo>[0]) => workspaceInfo(id).icon;

/**
 * The pages of the Settings place (brief 180). Above the line: General, then the places that have settings, in the order
 * of the top bar. Below it: what the studio connects to and works with — the machines of the workshop (printers, lasers,
 * mills, lathes, each with its own settings), agents, the programs on this computer, the libraries, the add-ons.
 * Something new the studio connects to or drives is a page here.
 */
export const PLACE_PAGES: PageInfo[] = [
  { id: 'general', title: 'General', icon: SlidersHorizontal, about: 'How the studio looks, what it opens on, how the mouse wheel zooms.' },
  { id: 'robot', title: 'Robot', icon: place('assembly'), about: 'The 3D design: how far parts snap, how the robot is drawn, control mode.' },
  { id: 'schematic', title: 'Schematic', icon: place('schematic'), about: 'How a sheet opens and how the wires you draw turn.' },
  { id: 'pcb', title: 'PCB', icon: place('pcb'), about: 'What a new board starts with, and what the board shows as you zoom in.' },
  { id: 'code', title: 'Code', icon: place('code'), about: 'The code editor: its font, long lines, the minimap, parameter names.' },
  { id: 'build', title: 'Build', icon: place('build'), about: 'Where the files to build the robot are written.' },
];

export const CONNECTED_PAGES: PageInfo[] = [
  { id: 'workshop', title: 'Workshop', icon: Warehouse, about: 'The machines you make parts on — 3D printers, lasers, mills, lathes — each with its own settings; a printer’s calibration, its slicer profiles and how files reach it.' },
  { id: 'agents', title: 'Agents', icon: Bot, about: 'How an AI agent connects to the studio, and what it can do once it has.' },
  { id: 'environments', title: 'Environments', icon: Box, about: 'Python runtimes and packages you can reuse across projects on this computer.' },
  { id: 'tools', title: 'Programs', icon: Wrench, about: 'Programs on this computer that the studio works with, including KiCad, the board compiler and clangd.' },
  { id: 'libraries', title: 'Libraries', icon: Library, about: 'The libraries of standard parts, and the addresses more come from.' },
  { id: 'addons', title: 'Add-ons', icon: Puzzle, about: 'What is one maker’s alone or not for everybody — another slicer, a printer reached its maker’s own way — part of Robot Studio’s code, added when you need it, never by default.' },
];

export const pageInfo = (id: SettingsPage): PageInfo => [...PLACE_PAGES, ...CONNECTED_PAGES].find((page) => page.id === id) ?? PLACE_PAGES[0];

export type SettingRowDef = Exclude<SettingDef, { kind: 'environment' }>;
export const rowSettings = SETTINGS.filter((def): def is SettingRowDef => def.kind !== 'environment');

/** The settings of the table on a page, by the heading they stand under, in order. */
export function pageGroups(section: SettingSection): { group: string; defs: SettingRowDef[] }[] {
  const groups: { group: string; defs: SettingRowDef[] }[] = [];
  for (const def of rowSettings.filter((d) => d.section === section)) {
    const last = groups.at(-1);
    if (last?.group === def.group) last.defs.push(def);
    else groups.push({ group: def.group, defs: [def] });
  }
  return groups;
}

export const isSection = (page: SettingsPage): page is SettingSection => PLACE_PAGES.some((p) => p.id === page);
/** A page with settings a project may set for itself: it offers All projects / This project. */
export const pageHasProjectSettings = (page: SettingsPage): boolean => rowSettings.some((def) => def.section === page && def.project);
