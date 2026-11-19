import type { Shop } from './shops';

/**
 * What each shop can and cannot make (brief 174): the rules a part is designed by, so that it comes off the
 * machine as drawn. The window shows them beside the parts of a shop, and an agent reads the same text before
 * it designs a part (get_process_guide). They are rules of thumb from the sources named — a workshop's own
 * limits, and the data sheet of what is bought, win over them.
 */

export interface GuideRule {
  /** Stable, for an agent to quote: "threads", "holes". */
  id: string;
  title: string;
  text: string;
}

export interface GuideTable {
  title: string;
  columns: string[];
  rows: string[][];
  note?: string;
}

export interface ProcessGuide {
  shop: Shop;
  /** What the rules come to, in a sentence. */
  summary: string;
  rules: GuideRule[];
  tables?: GuideTable[];
  sources: string[];
}

const PRINT: ProcessGuide = {
  shop: '3d-print',
  summary: 'A print is strong along its layers and weak between them, prints holes small, and takes no small thread: design the part for the bed it lies on, and put metal where a screw goes in.',
  rules: [
    { id: 'threads', title: 'No small threads in the plastic', text: 'Do not tap a thread into a printed part: below M6 it strips. Put the thread in metal — a brass heat-set insert melted in with a soldering iron (an "insert" step; model the hole at the insert\'s own diameter, table below, as deep as the insert plus 1 mm, with the wall the table gives around it), a nut held in a hexagonal pocket or a slot, or a screw that passes through into a nut on the far side. A screw for plastics may cut its own thread where a cover is opened rarely.' },
    { id: 'orientation', title: 'Say which face lies on the bed', text: 'A part breaks between its layers first: lay it so that the load runs along the layers, never peeling them apart — a lever arm flat, a boss upright. Say the face on the bed, the layer height, the walls and the infill in the print step.' },
    { id: 'overhangs', title: 'Nothing hangs in the air', text: 'A wall may lean out up to 45° from the vertical without support; a gap is bridged up to about 10 mm (it sags from 5 mm on). Chamfer the edges that face the bed instead of rounding them, and give a hole that lies sideways a flat or pointed top. Design so that the part needs no support at all.' },
    { id: 'walls', title: 'Walls of at least two passes', text: 'No wall thinner than 0.8 mm (two passes of a 0.4 mm nozzle); 1.2–2 mm where it carries load. Pins thinner than 3 mm snap: use a steel dowel pin instead. The strength is in the walls — three or four perimeters do more than dense infill.' },
    { id: 'holes', title: 'Holes come out small', text: 'A hole prints 0.1–0.3 mm smaller than drawn, and none under 2 mm prints reliably. Model a clearance hole at its ISO 273 size and it still passes its screw; a hole that has to fit — a bearing seat, a dowel pin — is printed small and drilled or reamed to size (a "drill" or "ream" step), never left as printed.' },
    { id: 'tolerance', title: 'Class c, not finer', text: 'A desktop printer holds about ±0.5 % of a size and never better than ±0.5 mm overall: give a printed part the general tolerance c (ISO 2768-1), and no fit finer than a step of its route makes. Leave 0.5 mm between printed parts that move against each other, 0.2–0.3 mm where one slides into the other and stays.' },
    { id: 'first-layer', title: 'The first layer spreads', text: 'The layer on the bed is squashed 0.1–0.3 mm wider than the part: chamfer the bottom edges 0.4 mm, and never put a fit on the face that lies on the bed.' },
    { id: 'size', title: 'It has to fit the bed', text: 'Ask which printer it is made on and keep the part inside its build volume (220 × 220 × 250 mm is common, 180 mm or 256 mm cubes too). Cut a larger part in two and join the halves with dowel pins and screws.' },
    { id: 'material', title: 'A material for the place it works in', text: 'PLA is stiff and prints easily but creeps under load and softens near 55 °C — not beside a motor or in the sun. PETG is tougher and holds to about 75 °C: the default for a robot. ABS and ASA hold to about 95 °C and outdoors, and need an enclosure. Nylon, with or without carbon fibre, for gears and loaded brackets. TPU where it has to flex.' },
  ],
  tables: [
    {
      title: 'Heat-set inserts (brass, for plastic)',
      columns: ['Thread', 'Hole in the part', 'Insert length', 'Wall around it'],
      rows: [
        ['M2', 'Ø3.2', '3.0', '1.3'],
        ['M2.5', 'Ø4.0', '4.0', '1.6'],
        ['M3', 'Ø4.0', '5.7 (short 3.0)', '1.6'],
        ['M4', 'Ø5.7', '8.1 (short 4.0)', '2.1'],
        ['M5', 'Ø6.5', '9.5 (short 5.8)', '2.6'],
        ['M6', 'Ø8.1', '12.7', '3.3'],
        ['M8', 'Ø9.7', '12.7', '4.5'],
      ],
      note: 'Millimetres. CNC Kitchen\'s inserts; other makes differ by a tenth (ruthex: Ø5.6, Ø6.4, Ø8.0) — take the hole from the data sheet of the insert that is bought.',
    },
  ],
  sources: ['Protolabs Network (Hubs), design rules for 3D printing: FDM', 'CNC Kitchen, heat-set insert dimensions and design guidelines'],
};

const LASER: ProcessGuide = {
  shop: 'laser-cut',
  summary: 'A laser cuts an outline straight through a sheet and nothing else: the part is exactly as thick as its sheet, and every detail is a cut through it.',
  rules: [
    { id: 'flat', title: 'One outline, one thickness', text: 'The part is its outline cut through a sheet: no pocket, no step, no chamfer, no blind hole. Model it exactly as thick as the sheet it is cut from and name that sheet as its stock — acrylic comes in 2, 3, 4, 5, 6, 8 and 10 mm, plywood in 3, 4, 6, 9 and 12 mm.' },
    { id: 'kerf', title: 'The beam takes about 0.2 mm', text: 'The cut is about 0.2 mm wide in 3 mm acrylic: an outline comes out that much smaller and a hole that much larger. It matters only where parts press together — make a slot for a tab the sheet\'s thickness less the kerf.' },
    { id: 'holes', title: 'No hole smaller than the sheet is thick', text: 'A hole or a slot is at least as wide as the sheet is thick, and the web left between two cuts, or between a cut and the edge, as well. A smaller hole is drilled afterwards (a "drill" step).' },
    { id: 'threads', title: 'Screws go through, into a nut', text: 'A thin sheet holds no thread and acrylic cracks around one: let the screw pass through into a nut, or hold the nut in a T-shaped slot cut into the edge of the mating sheet. Acrylic of 5 mm and more can be tapped by hand, M3 and up, if it is never loaded hard.' },
    { id: 'corners', title: 'Round the inside corners', text: 'A sharp inside corner starts a crack in acrylic: give it a radius of 0.5–1 mm. Outside corners may stay sharp.' },
    { id: 'thickness', title: 'Never fit on the thickness', text: 'Cast acrylic sheet is sold with a wide thickness tolerance — a 3 mm sheet may be 2.3 to 3.7 mm (ISO 7823-1). Design nothing that depends on the exact thickness: a slot for a sheet gets room, or is measured from the sheet that was bought.' },
    { id: 'material', title: 'Not every plastic is cut by laser', text: 'Acrylic, plywood, MDF and POM cut cleanly. PVC must never be lasered — it gives off chlorine. Polycarbonate burns and discolours: mill it. Metal sheet is cut by a fibre laser or a water jet, by the same rules.' },
  ],
  sources: ['Ponoko, how much material the laser burns away', 'Protolabs, sheet metal design guidelines (holes and slots)', 'Lucite Perspex cast sheet tolerances to ISO 7823-1'],
};

const MILL: ProcessGuide = {
  shop: 'cnc-mill',
  summary: 'A cutter is round and comes from above: inside corners carry its radius, pockets are no deeper than it reaches, and every side the part is turned onto costs a setup.',
  rules: [
    { id: 'corners', title: 'Inside corners carry the cutter\'s radius', text: 'A vertical inside corner cannot be sharp: give it a radius of at least a third of the pocket\'s depth — 3 mm and more wherever there is room. Where a square part has to seat in the corner, relieve it with a hole in the corner instead.' },
    { id: 'depth', title: 'Pockets no deeper than four times their width', text: 'A cutter reaches about four times its diameter: keep a pocket or a slot no deeper than four times its width, and deep narrow slots out of the design.' },
    { id: 'walls', title: 'Walls that do not sing', text: 'No wall thinner than 0.8 mm in metal or 1.5 mm in plastic; thicker wherever it is tall.' },
    { id: 'holes', title: 'Holes in drill sizes', text: 'Use standard drill diameters, 2.5 mm and up, no deeper than four times the diameter where it can be helped (ten times is the usual limit). A drilled blind hole ends in a cone; a flat bottom takes an end mill.' },
    { id: 'threads', title: 'Threads are tapped — give them room', text: 'M2 is the smallest thread that is tapped; M6 and up is easy, M3 to M5 is normal for a robot. A thread carries on its first one and a half diameters: make it no longer than three. In a blind hole below M6 leave one and a half diameters unthreaded at the bottom for the tap. Model the hole at the thread\'s nominal diameter and say the thread with set_tolerances; the route needs a "thread" step.' },
    { id: 'tolerance', title: 'Class m as it is cut, fits where they are needed', text: 'A milled part holds ±0.1 mm as it is cut: general tolerance m (ISO 2768-1), f where it costs nothing. Put a fit only on what has to fit — a bearing seat H7, reamed or bored — because every close size is measured and paid for.' },
    { id: 'setups', title: 'Reach everything from as few sides as you can', text: 'Each side the cutter comes from is a setup in which the part is clamped again and loses accuracy. Put the features on one side, or on two opposite sides; nothing may be undercut.' },
    { id: 'stock', title: 'Say what it is cut from', text: 'Name the stock — a plate of a standard thickness, a bar, a block — a little larger than the part where its faces are machined, exactly its thickness where the plate\'s own faces stay. Aluminium 6061 or 6082 is the default; 7075 where it must be strong; POM for sliding parts and gears.' },
    { id: 'edges', title: 'Break the edges', text: 'Ask for the edges to be broken (a "deburr" step), 0.2–0.5 mm: a milled edge cuts fingers and cables.' },
  ],
  sources: ['Protolabs Network (Hubs), how to design parts for CNC machining'],
};

const TURN: ProcessGuide = {
  shop: 'cnc-turn',
  summary: 'A lathe makes what is round about one axis: shafts, bushes, spacers, pulleys. Whatever is off that axis is a second operation on a mill.',
  rules: [
    { id: 'round', title: 'Round about one axis', text: 'Every surface a lathe cuts is round about the part\'s axis. A flat, a cross hole or a keyway is milled afterwards (a "mill" or "drill" step): keep them few.' },
    { id: 'slender', title: 'No longer than four diameters unsupported', text: 'A part that sticks out of the chuck more than about four times its diameter bends away from the tool and chatters. Make a slender shaft from ground rod instead, and turn only its ends.' },
    { id: 'shoulders', title: 'Shoulders have a radius — or an undercut', text: 'The tool\'s tip leaves a radius of about 0.4 mm in every shoulder. Where a bearing or a gear has to seat against the shoulder, ask for an undercut there, or check that the part\'s own chamfer clears the radius.' },
    { id: 'seats', title: 'Fits on the seats, chamfers on the ends', text: 'Give a bearing seat its fit with set_tolerances — k6 or j6 where the inner ring is pressed on, h6 or g6 where it slides — and chamfer every end 0.5 mm so that parts start onto it.' },
    { id: 'grooves', title: 'Grooves from the ring\'s own table', text: 'A retaining ring sits in a groove whose diameter, width and distance from the end are in the ring\'s specifications (find_fastener): cut exactly that groove.' },
    { id: 'threads', title: 'A thread needs a run-out', text: 'An outside thread is cut with a die or the tool\'s point and cannot stop at a shoulder: end it in a groove as deep as the thread, or leave two or three pitches before the shoulder. Inside threads are tapped, by the rules of milling.' },
    { id: 'stock', title: 'From round bar', text: 'Name the bar — the next standard diameter above the part\'s largest — as its stock.' },
  ],
  sources: ['Focused on Machining, DFM tips for CNC turned parts (length to diameter)', 'Protolabs Network (Hubs), how to design parts for CNC machining'],
};

const SHEET: ProcessGuide = {
  shop: 'sheet-metal',
  summary: 'Sheet metal is one thickness, cut flat and then bent: every bend has a radius, and nothing may sit too close to it.',
  rules: [
    { id: 'thickness', title: 'One thickness throughout', text: 'The part is one sheet: the same thickness everywhere, named as its stock.' },
    { id: 'bends', title: 'Bend radius at least the thickness', text: 'The inside radius of a bend is at least the sheet\'s thickness; aluminium 6061-T6 cracks at that and wants two to three times as much (5052 bends well). Say each bend in a "bend" step: which way, the angle and the inside radius.' },
    { id: 'holes', title: 'Holes stay away from bends', text: 'Keep the edge of a hole at least 2.5 times the thickness plus the bend radius from a bend, a slot four times the thickness plus the radius — nearer, it is pulled oval. No hole smaller than the thickness.' },
    { id: 'flanges', title: 'A flange is at least four thicknesses long', text: 'The brake needs something to hold: a bent-up flange is at least four times the thickness long.' },
    { id: 'relief', title: 'Relieve a bend that ends inside the sheet', text: 'Where a bend stops short of the edge, cut a relief notch beside it, as wide as the sheet is thick and a little deeper than the bend radius, or the corner tears.' },
    { id: 'threads', title: 'Thin sheet holds no thread', text: 'A thread needs about three full turns: M3 in 1.5 mm, M4 in 2 mm, M5 in 2.5 mm at least. In thinner sheet use a press-in (clinch) nut or a rivet nut — an "insert" step.' },
    { id: 'flat', title: 'The flat pattern is the workshop\'s', text: 'Robot Studio does not develop the flat pattern of a bent part: the workshop does, from the STEP and the drawing. A bend holds about ±0.2 mm and ±1°.' },
  ],
  sources: ['Xometry (G. Paulsen), tips for making sheet-metal parts', 'Protolabs, sheet metal design guidelines'],
};

const GUIDES: Partial<Record<Shop, ProcessGuide>> = { '3d-print': PRINT, 'laser-cut': LASER, 'cnc-mill': MILL, 'cnc-turn': TURN, 'sheet-metal': SHEET };

/** The shops that have a guide, in the order they are listed. */
export const GUIDED_SHOPS = Object.keys(GUIDES) as Shop[];

/** The rules of a shop; a machined part that does not say yet whether it is milled or turned is given the mill's. */
export const processGuide = (shop: Shop): ProcessGuide | undefined => GUIDES[shop === 'cnc' ? 'cnc-mill' : shop];

/** The hole a heat-set insert of a thread is melted into, mm, from the table above; undefined for a thread it does not hold. */
export function insertHole(thread: string): number | undefined {
  const row = PRINT.tables![0].rows.find((r) => r[0] === thread);
  return row ? Number(row[1].slice(1)) : undefined;
}
