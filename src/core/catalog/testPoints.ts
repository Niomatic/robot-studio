import type { ModuleDef, Vec2 } from '../types';
import { COLOR, SEAT, builtin, cyl } from './helpers';

/**
 * Test points (brief 159): a land of the board's own copper for a probe — no part to buy, made with the board — so a
 * bare board can be tested (IPC-D-356 lists them) and a built one measured. The lands are KiCad's own footprints.
 */
const kicad = (name: string, sha256: string) => ({ manufacturer: 'KiCad Library Team', mpn: `TestPoint:${name}`, revision: `KiCad footprint library 10.0.8 (sha256 ${sha256.slice(0, 16)}…); CC-BY-SA-4.0 WITH KiCad-libraries-exception`, url: `https://gitlab.com/kicad/libraries/kicad-footprints/-/blob/master/TestPoint.pretty/${name}.kicad_mod` });
/** KiCad draws a silkscreen circle; a closed ring of 24 sides here. */
const closed = (points: Vec2[]): Vec2[] => [...points, points[0]];
const ring = (radius: number): Vec2[] => Array.from({ length: 24 }, (_, i) => [+(radius * Math.cos(i * Math.PI / 12)).toFixed(4), +(radius * Math.sin(i * Math.PI / 12)).toFixed(4)]);

export const TEST_POINT_SMD = 'testpoint.pad-d1.5';
export const TEST_POINT_THT = 'testpoint.thtpad-d2.0-drill1.0';

export const TEST_POINTS: ModuleDef[] = [
  builtin({
    id: TEST_POINT_SMD, name: 'Test pad · Ø1.5 mm',
    domain: 'electronic', category: 'connector', subcategory: 'Test point', refPrefix: 'TP', boardLand: true,
    description: 'A round surface-mount land of the board\'s own copper, Ø1.5 mm with its mask opened and no paste, for a probe or a pogo pin. Nothing to buy: it is made with the board. KiCad\'s TestPoint_Pad_D1.5mm.',
    tags: ['test point', 'test pad', 'probe', 'smd', 'tp'],
    specs: { pad_diameter_mm: 1.5, mounting: 'surface' },
    pins: [{ id: '1', name: 'TP', kind: 'passive', side: 'left', pos: [0, 0] }],
    footprint: { width: 2.5, height: 2.5, name: 'TestPoint_Pad_D1_5mm', pads: [{ number: '1', pinId: '1', at: [0, 0], size: [1.5, 1.5], drill: 0, shape: 'circle', paste: false }], courtyard: ring(1.25), silk: [closed(ring(.95))], provenance: kicad('TestPoint_Pad_D1.5mm', '501dd0ac7ff91f9b1b6f7906a9ac2404c862f91dcfc9bbc9533f769f1a36b984') },
    geometry: { primitives: [cyl(.75, .04, [0, 0, .02], COLOR.gold, 'metal')] },
    ports: [SEAT],
    schematicSymbol: { kind: 'test-point', value: 'Test pad Ø1.5' },
  }),
  builtin({
    id: TEST_POINT_THT, name: 'Test point · plated hole Ø1.0 mm, pad Ø2.0 mm',
    domain: 'electronic', category: 'connector', subcategory: 'Test point', refPrefix: 'TP', boardLand: true,
    description: 'A plated hole Ø1.0 mm in a Ø2.0 mm pad, for a probe hook, a test wire or a pin pressed in. Made with the board. KiCad\'s TestPoint_THTPad_D2.0mm_Drill1.0mm.',
    tags: ['test point', 'probe', 'through-hole', 'tp'],
    specs: { pad_diameter_mm: 2, drill_mm: 1, mounting: 'through-hole' },
    pins: [{ id: '1', name: 'TP', kind: 'passive', side: 'left', pos: [0, 0] }],
    footprint: { width: 3, height: 3, name: 'TestPoint_THTPad_D2_0mm_Drill1_0mm', pads: [{ number: '1', pinId: '1', at: [0, 0], size: [2, 2], drill: 1, shape: 'circle' }], courtyard: ring(1.5), silk: [closed(ring(1.2))], provenance: kicad('TestPoint_THTPad_D2.0mm_Drill1.0mm', 'f8383676add1f861160ed7eda486d1a583ecce463dd082c911c03bd1f0ff6aba') },
    geometry: { primitives: [cyl(1, .04, [0, 0, .02], COLOR.gold, 'metal')] },
    ports: [SEAT],
    schematicSymbol: { kind: 'test-point', value: 'Test point Ø1.0' },
  }),
];
