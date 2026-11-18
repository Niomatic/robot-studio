import { kicadErcSection, type SchematicErcSettings } from '@core/schematicErcSettings';

/** Native CLI loads project-local symbol tables only when the companion project exists. */
export function schematicProject(erc?: SchematicErcSettings): string {
  return JSON.stringify({
    meta: { filename: 'robot.kicad_pro', version: 1 },
    // How strict the rule check is (brief 166, S3): only what differs from KiCad's defaults, which KiCad keeps for the rest.
    erc: { meta: { version: 0 }, erc_exclusions: [], ...kicadErcSection(erc) },
    // Wires of two nets that cross hop, as on Robot Studio's sheet (KiCad 10 draws none by default).
    // Choice 2 is a 0.61 mm radius in KiCad 10.0.8, the sheet's own hop (HOP, 5 units = 0.64 mm).
    schematic: { meta: { version: 1 }, drawing: { hop_over_size_choice: 2 } },
  }, null, 2) + '\n';
}
