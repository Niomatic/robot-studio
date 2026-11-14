/** Native CLI loads project-local symbol tables only when the companion project exists. */
export function schematicProject(): string {
  return JSON.stringify({
    meta: { filename: 'robot.kicad_pro', version: 1 },
    erc: { meta: { version: 0 }, erc_exclusions: [] },
    schematic: { meta: { version: 1 } },
  }, null, 2) + '\n';
}
