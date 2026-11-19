# Any board, designed by an AI: the PCB place against Altium Designer (brief 156)

The owner's goal for the PCB place: an AI agent, working through MCP, can design practically any printed circuit
board — from a single-sided hobby board to a dense multilayer controller — at Altium Designer's level or better, and a
person can see, follow and change every step in the window. This file is the audit and the executable plan. It is kept
beside `docs/pcb-feature-coverage.md` (what the native KiCad core offers and what is wired) and
`docs/pcb-kicad-plan.md` (KiCad as the core).

What "better than Altium" means here, concretely: the same engineering depth on the same native checks, plus what Altium
cannot do — one model shared with the robot's mechanics, schematic and firmware; every operation available to an agent
with the same guards as a person; and an honest state (no feature presented that the core cannot back).

## 1. The audit

Status: **Done** (built and tested), **Partial**, **Missing**. "Core" says what does the engineering: KiCad 10.0.8
(pcbnew, kicad-cli, its PNS router), Freerouting, or ours.

### 1.1 Board and stack

| Altium capability | Core | Status | Gap and plan |
| --- | --- | --- | --- |
| Layer Stack Manager: any copper count, per-layer thickness, materials, dielectric constants | KiCad stackup (2–32 even copper layers) | **Done (P1)** | Was 2/4/6 with equal gaps and one mask colour. P1: an explicit stack — 1, 2, 4, 6, 8 or 10 copper layers (circuit-json carries inner1–inner8), each with its weight, use (signal / plane / mixed) and display colour; every dielectric with its material, core or prepreg, thickness, εr and loss tangent; mask and silkscreen per side with their colours; total thickness worked out. 12–32 layers need our own native writer for the deeper copper (P3). |
| Single-sided boards | KiCad (a 2-layer board with one side empty) | **Done (P1)** | One copper layer on the top or the bottom; vias refused; routers kept off the other side by a full-board keepout; only that copper and mask plotted. |
| Board outline: arbitrary shape, arcs, cutouts, slots | Edge.Cuts | **Done (P2)** | Brief 159: rounded corners, an outline of its own inside the board's box, slots, round windows and outline cutouts — through circuit-json to KiCad's Edge.Cuts, the fill, DRC, plots, 2D and 3D. Brief 161: the outline is a layer of its own (Edge.Cuts), edited on the board — corners dragged, added from a side, each rounded by its own radius, a new outline or cutout drawn corner by corner, the contents keeping their place. Arcs are written as short lines; a curve of a person's own is many corners. |
| Blind, buried and micro vias; back-drill | KiCad via types | Missing → P3 | Typed via spans, native PNS adapter, drill pairs in the outputs, an HDI fixture. |
| Controlled impedance profiles | KiCad calculator (no field solver in the CLI) | Missing → P3 | Needs the P1 stack (εr, thickness); a closed-form microstrip / stripline calculator with its formula named, and width targets per net class. Never presented as a field solver. |
| Rigid-flex | — | Missing → P4 | KiCad has no rigid-flex model; not promised. |

### 1.2 Placement

| Altium capability | Core | Status | Gap and plan |
| --- | --- | --- | --- |
| Place, rotate, flip, lock | ours + KiCad | **Done** | Placement locks (brief 112/125). |
| Align, distribute, grid snap of several parts | ours | **Done (P2)** | Brief 159: Shift/Ctrl+click and a Shift-drawn box select components; a selection is dragged together; align edges or centres and distribute across or down by courtyards, each one guarded step; `move_pcb_components`, `align_pcb_components`. |
| Rooms, component classes, placement regions | KiCad rule areas | Missing → P3 | Typed rooms as rule areas with membership; placement inside checked. |
| Multichannel reuse (repeat layout) | KiCad 9+ multichannel tool | Missing → P3 | Topology-matched copy of a placed and routed channel to its sister channels. |
| Cross-probing with the schematic | ours | **Partial** | "Show on the PCB" (brief 150); P2: selecting on the PCB selects on the schematic too. |

### 1.3 Routing and copper

| Altium capability | Core | Status | Gap and plan |
| --- | --- | --- | --- |
| Interactive routing: shove, walk around, hug | KiCad PNS | **Done** | Brief 108. |
| Differential pairs, length and skew tuning | KiCad PNS | **Done** | Brief 111. |
| Drag / slide existing copper | KiCad PNS | **Done** | Briefs 130, 152. |
| Autorouter | Freerouting | **Done** | Brief 105. |
| Polygon pours, priorities, thermals, islands | KiCad filler | **Done** | Brief 117. Brief 157: pad connection thermal / solid / relief on through-hole pads only / none, chamfered or rounded corners; every property set on a double-click on the pour. Hatched pours are not built (a hatch is thousands of holes, past the polygon model's 256). |
| Repour on demand ("polygons need repouring") | KiCad filler | **Done (P2)** | Brief 157: by default an edit of copper does not refill the regions; their last fill stays the board's copper, hatched as out of date, and "Rebuild regions" (B) fills them — or "Auto rebuild" after every change. |
| Keepouts | KiCad rule areas | **Done** | Brief 117. |
| Teardrops, via stitching | KiCad | **Done** | Brief 151. |
| Via shielding (fence along a net) | ours on KiCad's fill | Missing → P2 | Same machinery as stitching, along a net instead of over a pour. |
| Multi-net (bus) routing | KiCad PNS (no bus router) | Missing → P3 | Not in the core; a guided sequence of single routes at a spacing. |
| Arc tracks and curved corners | KiCad PCB_ARC | Missing → P3 | Lossless arcs in the model, both renderers, routers and outputs. |
| BGA / dense-pin fanout | — | Missing → P3 | No native fanout tool; ours on the PNS, checked by DRC. |
| Net ties | KiCad net-tie footprints | Missing → P3 | Typed net-tie parts; DRC exemption only where KiCad grants it. |

### 1.4 Rules and checks

| Altium capability | Core | Status | Gap and plan |
| --- | --- | --- | --- |
| Global clearance, widths, via sizes | KiCad | **Done** | |
| Net classes | KiCad | **Done** | Brief 127. |
| Scoped / query rules (per net, class, area, layer; priority) | KiCad custom rules (`.kicad_dru`, condition expressions) | **Done (P2)** | Brief 159: nets, two net classes, layers and areas (named KiCad rule areas); clearance and track width; they only tighten; written after the net classes' rules so they win; enforced by KiCad's check, filler and the gate of every routed edit. Via, hole and length rules in a scope are next. |
| High-speed rules: parallel length, stub length, max vias, daisy chain | KiCad custom rules (partly) | Missing → P3 | Only what KiCad's DRC evaluates. |
| Online / batch DRC with marks | KiCad DRC | **Done (P2)** | Brief 157: KiCad's check run when asked (regions rebuilt first, as KiCad does), kept per board; a Rule check panel by rule, errors first; every violating track, via and pad marked on the board in Altium's green, a mark where the items come closest, an unconnected pair joined by a broken line; the board's own checks listed while the result is out of date; MCP `run_pcb_drc`, `get_pcb_drc`. |
| Solder mask / paste expansion per pad | KiCad pad overrides | **Done (P2)** | Brief 159: a pad's own mask expansion or covered, its paste margin or none, by part and pad number; written as KiCad's local margins and layers; test pads have no paste. Paste ratio and window-pane stencils are next. |

### 1.5 Silkscreen, mechanical and documentation

| Altium capability | Core | Status | Gap and plan |
| --- | --- | --- | --- |
| Silkscreen and mask graphics | KiCad graphics | **Done** | Brief 155. |
| Dimensions, fabrication notes, drill table, mechanical layers | KiCad dimensions, User layers | **Partial (P2)** | Brief 159: a drawing layer (Dwgs.User) with aligned dimensions and notes; the outline dimensioned and the board's notes written in one step; plotted to fabrication/drawing.pdf. Angular, radial and ordinate dimensions and a drill table on the drawing are next. |
| Fabrication and assembly drawings (Draftsman) | kicad-cli `pcb export pdf`, `export drill --generate-map` | **Partial (P2)** | Brief 157: the drill map (outline, a symbol per hole size and their table) and drill report, assembly drawings of each side (fab layers, courtyards, silkscreen; the bottom mirrored) and every copper layer as PDF are in the fabrication package. Not there: a fabrication drawing with dimensions, notes and the stack, as Draftsman draws it. |
| Test points and their report | footprints + IPC-D-356 | **Done (P2)** | Brief 159: two KiCad test-point lands, added on a net in one step, in the IPC-D-356 netlist. |

### 1.6 Outputs

| Altium capability | Core | Status | Gap and plan |
| --- | --- | --- | --- |
| Gerber, Excellon, pick-and-place, BOM, STEP, GLB | kicad-cli | **Done** | |
| ODB++ | `kicad-cli pcb export odb` | **Done (P2)** | Brief 157: `odb/robot-odb.zip` in the fabrication package. |
| IPC-2581 | `kicad-cli pcb export ipc2581` | **Done (P2)** | Brief 157: `ipc2581/robot.xml`, revision C, mm. |
| IPC-D-356 netlist | `kicad-cli pcb export ipcd356` | **Done (P2)** | Brief 157: `netlist/robot.d356`, for the bare-board electrical test. |
| Board statistics for a quote | `kicad-cli pcb export stats` | **Done (P2)** | Brief 157: `stats.json` — size, layers, holes, pads, components. |
| Panelization | KiKit (MIT, Python on pcbnew) | Missing → P3 | Evaluate KiKit from its primary source first (section 2b of AGENTS.md). |
| Variants, DNP | KiCad 9+ variants | Missing → P3 | Fitted / not fitted per variant, carried to BOM and positions. |

### 1.7 The window and the agent

| Altium capability | Status | Gap and plan |
| --- | --- | --- |
| Panels: projects, nets, components, layers, properties | **Done (P1)** | P1: the navigator's three tabs become grouped trees — nets by use (supplies, ground, by net class), components by kind and side, layers by copper / mask / silkscreen — drawn as a hierarchy with timeline lines, each group with its count, folding open and closed. |
| Selection filter, find similar, multi-select | **Partial (P2)** | Brief 159: several components selected (Shift/Ctrl+click, a Shift-drawn box), dragged and aligned together; the selection filter (2026-11-19): seven kinds, each left out lets a click through to what lies under it, shared window state agents set. Copper in one selection (Area select, brief 187) and Select similar (2026-11-19: by net, width, layer, size, module, side) are built; graphics in one selection is next. |
| Measure tool | **Done (P2)** | Brief 159: point to point in the board's units, caught on pad, via and hole centres; edge to edge is next. |
| Undo of every edit, agent parity | **Done** | Every edit is a guarded command (principle 2). |

## 2. Phases

**P1 — the stack, every layer count, and the navigator as a tree (brief 156). Built 2026-11-17** (AGENTS.md section 6,
"Layer stack" and "PCB navigator"; what of it is not there is under "Not built yet"). Adding a single inner layer (not a
pair) is allowed while drafting; the board takes only even counts, and Apply says so.
1. Stack model: an explicit, validated stack (copper, dielectrics, masks, silkscreens) kept beside the old fields; an old
   board's stack is worked out as before, so its fills and routes stay current.
2. Layer counts 1, 2, 4, 6, 8, 10 through every path: KiCad's board and stackup, the fill and stitching bridge, Freerouting
   (a full-board keepout on a single-sided board's empty side), the native router (rebuilt without its 2/4/6 limit),
   Gerbers (only the copper and mask a board has), the 3D board (each layer at its depth, each mask its colour).
3. Board setup's Stackup page as a stack editor: a row per layer from the top silkscreen to the bottom silkscreen; add an
   inner layer pair, remove an inner layer pair, top and bottom never removed; single-sided as a choice; each row edited
   in place (weight, use, display colour; dielectric material, thickness, εr; mask colour and thickness; silkscreen
   colour); the total worked out; a picture of the stack to scale.
4. The navigator as a grouped tree with timeline lines (nets, components, layers).
5. MCP: the stack read and written whole (`set_pcb_configuration stackup`), the agents' instructions.

**P2 — what a fabricator and a checker ask for next.** ODB++, IPC-2581 and IPC-D-356 in the fabrication package;
fabrication and assembly PDFs; scoped rules compiled to KiCad's custom rules; arbitrary outlines and cutouts;
dimensions and notes; multi-select, align / distribute, measure; via shielding; per-pad mask and paste.

**P2, what brief 158 built (2026-11-18)** — the audit asked "what does a board still need to be made from these files, and to
work?". Built: ODB++, IPC-2581, IPC-D-356, the drill map and report, assembly and copper-layer PDFs and board statistics in
the fabrication package; KiCad's rule check as a panel and as marks on the board; regions rebuilt on demand (Altium's
default) with all of a pour's properties on a double-click. What a buildable board still waits for, in order:
1. ~~Arbitrary outline, cutouts and milled slots~~ — **built with brief 159**: rounded corners, an outline of its own (agents),
   slots and round windows (people too), through KiCad's Edge.Cuts, the pours, its DRC, 2D and 3D. An editor for the
   outline's points by hand is next — built with brief 161: the outline's layer and its editor.
2. ~~Per-pad mask and paste~~ — **built with brief 159**: a pad's own expansion or covered, its paste margin or none.
3. ~~Dimensions and fabrication notes~~ — **built with brief 159**: a drawing layer, dimensions, the board's notes in one step, fabrication/drawing.pdf.
4. ~~Scoped rules~~ — **built with brief 159**: nets, two net classes, layers and areas, tightening, as KiCad custom rules.
5. ~~Test points~~ — **built with brief 159**: a Ø1.5 mm pad and a Ø1.0 mm plated hole (KiCad's footprints), added on a net
   at a point in one step, never on the buy list, in the IPC-D-356 netlist.
6. ~~Multi-select, align~~ — **built with brief 159**: Shift/Ctrl+click and a box select components, dragged, aligned and distributed together. (Measure was built with brief 159; so were picking a region by its
   area and adding a pour, keepout, via, mounting hole, text or mask opening from the board's right-click.)

**P3 — dense and fast boards.** Blind / buried / micro vias; 12–32 copper layers through our own native writer;
impedance profiles; arcs; rooms and multichannel reuse; fanout; net ties; variants; panelization.

**P4 — not promised.** Rigid-flex; signal- and power-integrity field solvers.

Every phase ends as the others did: the sample uses what is meaningful for it (brief 118), KiCad checks it, the
status in AGENTS.md section 6 says what was tried and what was not.
