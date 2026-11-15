/**
 * What the schematic can be exported as (brief 120): the formats the Export dialog offers and the
 * export_schematic tool takes, what each is for, and the file it writes in the export's folder.
 * Every format but the KiCad schematic is drawn by KiCad itself from that schematic.
 */
export const SCHEMATIC_EXPORT_FORMATS = [
  { id: 'kicad', extension: '.kicad_sch', name: 'KiCad schematic', what: 'Every page with its symbols, wires and pictures, and the libraries they need: a KiCad project to open and edit.', file: () => 'kicad/', needsKicad: false },
  { id: 'pdf', extension: '.pdf', name: 'PDF', what: 'Every page to print or send, as KiCad draws it, with hops where wires cross.', file: (base: string) => `${base}.pdf`, needsKicad: true },
  { id: 'svg', extension: '.svg', name: 'SVG pictures', what: 'One picture per page, sharp at any size, for documents and the web.', file: () => 'svg/', needsKicad: true },
  { id: 'netlist', extension: '.net', name: 'Netlist', what: 'Which pins each net joins, for a PCB program to read (KiCad netlist).', file: (base: string) => `${base}.net`, needsKicad: true },
  { id: 'bom', extension: '.csv', name: 'Parts list', what: 'The parts on the pages with their values, one row each, as a spreadsheet (CSV).', file: (base: string) => `${base}-bom.csv`, needsKicad: true },
] as const;

export type SchematicExportFormat = (typeof SCHEMATIC_EXPORT_FORMATS)[number]['id'];

export const isSchematicExportFormat = (value: unknown): value is SchematicExportFormat => SCHEMATIC_EXPORT_FORMATS.some((format) => format.id === value);

/** The formats asked for, each once, in the dialog's order; refuses an empty list and anything unknown. */
export function schematicExportFormats(value: unknown): SchematicExportFormat[] {
  if (!Array.isArray(value) || !value.length) throw new Error(`Choose at least one export format: ${SCHEMATIC_EXPORT_FORMATS.map((format) => format.id).join(', ')}.`);
  const unknown = value.filter((format) => !isSchematicExportFormat(format));
  if (unknown.length) throw new Error(`Unknown export format ${unknown.map(String).join(', ')}. Formats: ${SCHEMATIC_EXPORT_FORMATS.map((format) => format.id).join(', ')}.`);
  return SCHEMATIC_EXPORT_FORMATS.map((format) => format.id).filter((id) => value.includes(id));
}

/** The name of the export's folder and the start of its files' names: the robot (and the board), then "schematic". */
export function schematicExportName(projectName: string, boardName?: string): string {
  const slug = [projectName, boardName].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  return `${slug || 'robot'}-schematic`;
}
