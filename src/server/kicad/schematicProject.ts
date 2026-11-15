/** Native CLI loads project-local symbol tables only when the companion project exists. */
export function schematicProject(): string {
  return JSON.stringify({
    meta: { filename: 'robot.kicad_pro', version: 1 },
    erc: { meta: { version: 0 }, erc_exclusions: [] },
    // Wires of two nets that cross hop, as on Robot Studio's sheet (KiCad 10 draws none by default).
    // Choice 2 is a 0.61 mm radius in KiCad 10.0.8, the sheet's own hop (HOP, 5 units = 0.64 mm).
    schematic: { meta: { version: 1 }, drawing: { hop_over_size_choice: 2 } },
  }, null, 2) + '\n';
}
