import type { ModuleLookup, Project } from './types';

/** The tables a board house or an assembler asks for next to the Gerbers, as CSV text. */

const cell = (value: string | number): string => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csv = (rows: (string | number)[][]): string => `${rows.map((row) => row.map(cell).join(',')).join('\n')}\n`;

/** What sits on the board: one line per kind of part, with the designators that use it. */
export function boardBomCsv(project: Project, lookup: ModuleLookup): string {
  const byModule = new Map<string, string[]>();
  for (const part of project.parts) {
    if (!project.pcb.placements[part.id]) continue;
    byModule.set(part.moduleId, [...(byModule.get(part.moduleId) ?? []), part.id]);
  }
  const rows = [...byModule].map(([moduleId, ids]) => {
    const def = lookup(moduleId);
    return [ids.join(' '), ids.length, def?.name ?? moduleId, def?.description ?? ''];
  });
  return csv([['Designators', 'Quantity', 'Part', 'Description'], ...rows]);
}

/** Where each part sits: centre in mm from the board's top-left corner (+Y down), rotation counter-clockwise, side. */
export function boardPositionsCsv(project: Project): string {
  const rows = Object.entries(project.pcb.placements).map(([id, at]) => [id, project.parts.find((p) => p.id === id)?.name ?? id, at.x, at.y, at.rotation, at.side]);
  return csv([['Designator', 'Name', 'X (mm)', 'Y (mm)', 'Rotation (deg)', 'Side'], ...rows]);
}
