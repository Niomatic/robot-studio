import { describe, expect, it } from 'vitest';
import { kicadProjectFromTexts } from './kicadSchematic';
import { boardSheets } from './schematicSheets';

// A resistor's symbol as a KiCad schematic keeps its own copy: pin 1 at the top, the units named without the library.
const RESISTOR = '(lib_symbols (symbol "Device:R" (property "Reference" "R") (property "Value" "R") (symbol "R_1_1" (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1")) (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2")))))';
const placed = (uuid: string, x: number, y: number, angle = 0) => `(symbol (lib_id "Device:R") (at ${x} ${y} ${angle}) (unit 1) (uuid "${uuid}"))`;
const comp = (ref: string, value: string, file: string, sheet: string, uuid: string) =>
  `(comp (ref "${ref}") (value "${value}") (footprint "") (libsource (lib "Device") (part "R")) (property (name "Sheetfile") (value "${file}")) (sheetpath (names "${sheet}") (tstamps "/")) (tstamps "${uuid}"))`;
const node = (ref: string, pin: string, type = 'passive') => `(node (ref "${ref}") (pin "${pin}") (pintype "${type}"))`;

const NETLIST = `(export (version "E")
  (design
    (sheet (number "1") (name "/") (tstamps "/") (title_block (title "Divider") (source "root.kicad_sch")))
    (sheet (number "2") (name "/Left/") (tstamps "/a/") (title_block (source "half.kicad_sch")))
    (sheet (number "3") (name "/Right/") (tstamps "/b/") (title_block (source "half.kicad_sch"))))
  (components
    ${comp('R1', '10k', 'root.kicad_sch', '/', 'u1')}
    ${comp('R2', '10k', 'half.kicad_sch', '/Left/', 'u2')}
    ${comp('R3', '4k7', 'half.kicad_sch', '/Right/', 'u2')})
  (nets
    (net (code "1") (name "/Left/MID") ${node('R1', '1')} ${node('R2', '1')} ${node('R2', '1')})
    (net (code "2") (name "/Right/MID") ${node('R1', '2')} ${node('R3', '1')})
    (net (code "3") (name "Net-(R2-Pad2)") ${node('R2', '2')} ${node('R3', '2')})
    (net (code "4") (name "unconnected-(R9-Pad1)") ${node('R9', '1', 'passive+no_connect')})))`;

describe('a schematic drawn in KiCad, opened as a project (brief 166, S3d)', () => {
  const { project, warnings } = kicadProjectFromTexts({
    name: 'divider', netlist: NETLIST, footprints: [],
    sheets: [{ names: ['root.kicad_sch'], text: `(kicad_sch ${RESISTOR} ${placed('u1', 50.8, 50.8, 90)})` }, { names: ['half.kicad_sch'], text: `(kicad_sch ${RESISTOR} ${placed('u2', 101.6, 25.4)})` }],
  });
  const part = (id: string) => project.parts.find((item) => item.id === id)!;

  it('makes a page of each page of the hierarchy — one file drawn twice is two — and keeps KiCad\'s references', () => {
    expect(boardSheets(project).map((sheet) => sheet.name)).toEqual(['Divider', 'Left', 'Right']);
    expect(project.parts.map((item) => `${item.id}:${item.schematicSheetId}`)).toEqual(['R1:SCH1', 'R2:SCH2', 'R3:SCH3']);
    expect(warnings).toEqual([]);
  });

  it('draws a resistor as the studio\'s own with its value, where KiCad has it, turned as KiCad turned it', () => {
    const def = project.customModules.find((item) => item.id === part('R3').moduleId)!;
    expect(def.schematicSymbol).toEqual({ kind: 'resistor', value: '4k7' });
    // KiCad turns counter-clockwise by 90°: a clockwise quarter turn of three here.
    expect(part('R1').schematic?.rotation).toBe(270);
    // 101.6 mm across is 800 sheet units: the symbol's middle stands there.
    expect(Math.abs(part('R2').schematic!.x + 0 - 800)).toBeLessThan(80);
    expect(new Set(project.customModules.map((item) => item.id)).size).toBe(project.customModules.length);
  });

  it('keeps every connection: a name two pages share gets its page, an unnamed net a name of the studio\'s, a pin listed twice once', () => {
    expect(project.nets.map((net) => `${net.name}=${net.nodes.map((n) => `${n.partId}.${n.pinId}`).join(',')}`)).toEqual([
      'Left_MID=R1.1,R2.1', 'Right_MID=R1.2,R3.1', 'N$1=R2.2,R3.2',
    ]);
  });
});
