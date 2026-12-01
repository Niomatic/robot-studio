/**
 * The engineering areas a robot package's files belong to (brief 271): what Source Control groups changes by,
 * so a reviewer sees the mechanics, the electronics and the code of one revision apart. Read from the package path
 * alone (docs/project-format.md, section 1), so the UI and MCP agree without opening a file.
 */
export const VERSION_AREAS = [
  { id: 'mechanical', label: 'Mechanical', detail: 'Assembly, mates, motions, made parts, guides and imported models' },
  { id: 'electronics', label: 'Schematic & PCB', detail: 'Nets, schematic pages, boards and their copper' },
  { id: 'code', label: 'Code', detail: 'Firmware, controls and extensions' },
  { id: 'ai', label: 'AI', detail: 'Models and their files' },
  { id: 'library', label: 'Library', detail: 'Copies of the standard parts the robot uses' },
  { id: 'project', label: 'Project', detail: 'Manifest, settings, notes for the agent and the cover' },
] as const;

export type VersionArea = (typeof VERSION_AREAS)[number]['id'];

/** The area a package path belongs to. A circuit board's module in custom/ is written from its PCB, so it is electronics. */
export function versionArea(path: string): VersionArea {
  const [top, ...rest] = path.split('/');
  const name = rest.at(-1) ?? '';
  switch (top) {
    case 'mechanical':
    case 'guides':
      return 'mechanical';
    case 'custom':
      return name.startsWith('board.') ? 'electronics' : 'mechanical';
    case 'electrical':
      return 'electronics';
    case 'code':
    case 'controls':
    case 'extensions':
      return 'code';
    case 'ai':
      return 'ai';
    case 'library':
      return 'library';
    case 'assets':
      return rest[0] === 'models' ? 'mechanical' : 'project';
    default:
      return 'project';
  }
}

export interface AreaTotal {
  area: VersionArea;
  files: number;
  added: number;
  deleted: number;
}

/** Files and changed lines per area, in the order of VERSION_AREAS, leaving out areas with no change. */
export function areaTotals(changes: readonly { path: string; added?: number; deleted?: number }[]): AreaTotal[] {
  const totals = new Map<VersionArea, AreaTotal>(VERSION_AREAS.map(({ id }) => [id, { area: id, files: 0, added: 0, deleted: 0 }]));
  for (const change of changes) {
    const total = totals.get(versionArea(change.path))!;
    total.files++;
    total.added += change.added ?? 0;
    total.deleted += change.deleted ?? 0;
  }
  return [...totals.values()].filter((total) => total.files > 0);
}
