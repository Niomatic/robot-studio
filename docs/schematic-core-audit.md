# The schematic and its core: an audit

Made for brief 114 on 2026-11-15, at the owner's question: does the Schematic place use the whole of
the open-source core it was meant to stand on, and what does a professional editor (Altium
Designer) have that ours lacks? Measured in the code of this repository and against primary
sources (KiCad 10 manuals and release notes, Altium's documentation); the full survey with a source
for every line is kept beside the sessions' notes and summarised here.

Sources: [KiCad 10 Schematic Editor](https://docs.kicad.org/10.0/en/eeschema/eeschema.html),
[KiCad 10 CLI](https://docs.kicad.org/10.0/en/cli/cli.html),
[KiCad 10.0.0 release](https://www.kicad.org/blog/2026/03/Version-10.0.0-Released/),
[KiCad file format](https://dev-docs.kicad.org/en/file-formats/sexpr-intro/),
[images in symbols, #19078](https://gitlab.com/kicad/code/kicad/-/issues/19078),
[Altium: circuit connectivity](https://www.altium.com/documentation/altium-designer/schematic/creating-circuit-connectivity),
[Altium: placement and editing](https://www.altium.com/documentation/altium-designer/schematic/placement-editing-techniques),
[Altium: schematic preferences](https://www.altium.com/documentation/altium-designer/preferences/schematic),
[Altium: drawing objects](https://www.altium.com/documentation/altium-designer/schematic/drawing-objects).

## 1. What the schematic stands on today

**The interactive sheet is ours.** Symbols, their layout, routing, labels, junctions, the drawn
wires and hops of brief 114, the pictures, the navigator and the list pages are our TypeScript:
`src/core/schematic*.ts`, `src/core/symbols.ts`, `src/renderer/src/features/wiring`. Symbol
graphics for passives and connectors are adapted from KiCad's Device and Connector_Generic
libraries (licence in `third_party/kicad-symbols/`). No open-source library draws or edits the
sheet: none exists that runs in our window — KiCad has no browser build of Eeschema; KiCanvas only
views; ZiroEDA, a TypeScript port of KiCad 10, is unofficial and unfinished by its own account.

**KiCad 10.0.8 is used headless**, behind `src/server/kicad`:

| KiCad capability | Used | How |
| --- | --- | --- |
| Writing `.kicad_sch` | Yes | through `circuit-json-to-kicad` and `kicadts`: board pages as a hierarchy, the symbols. Since 2026-11-15 (step 1 below) a net drawn with wires on its page is written as **wires and junctions** named by one global label, and a part's picture as a sheet **image** in its symbol's band; the other nets are joined by a label at every pin, and so is all of the carrier schematic |
| ERC (`kicad-cli sch erc`) | Yes | carrier and whole-system schematics, as release gates |
| Netlist export | Yes | `sch export netlist` for schematic-to-copper parity |
| BOM export | Yes | `sch export bom` in the fabrication package |
| SVG / PDF / DXF plotting, with `--draw-hop-over` | PDF, since 2026-11-15 | the whole-system schematic as `system-schematic/robot.pdf` in the fabrication package; the project turns hop-overs on at the sheet's size |
| Its symbol libraries (224 libraries) | No | eight passives and connectors adapted by hand |
| Reading a `.kicad_sch` a person brings, and Altium / Eagle / EasyEDA schematics | No | KiCad's CLI has no `sch import`; the GUI does. Our lossless reader (IMP0, `spikes/kicad-import`) reads all 246 sheets of its corpus but is not wired in. |
| Hierarchical, global and directive labels, buses and bus aliases, no-connect flags, net classes, rule areas | Only what the export writes | our model has nets, pages and labels at pins |
| Simulation (ngspice), design variants, design blocks, annotation, forward / back annotation | No | |
| The editor (Eeschema) | No | |

So of the roughly thirty feature areas of KiCad's schematic editor, four are used, all of them
headless, and none of the editing. The answer to "do we use 100 % of the core" is **no**: for the
schematic the core is used as a checker and an exporter, not as the editor's engine.

## 2. What a professional editor does with wires, crossings and pictures

| | Altium Designer | KiCad 10 | Robot Studio after brief 114 |
| --- | --- | --- | --- |
| Selecting a wire | handles at its ends and bends; a segment is dragged, its ends stay | a wire is separate segments; Move (M) leaves connections, Drag (G) keeps them; 90°, 45°, free angle | a selected net shows a handle on every segment and a mark at every bend; a segment is dragged across itself, the run stays on its pins and orthogonal |
| Where it is stored | wires are objects; connectivity comes from them | the same | the net is the connectivity; the drawing is kept by net id (`schematicWires`) |
| Crossings | "Display Cross-Overs" draws small bridges | hop-overs since 10.0, off by default | a hop on the horizontal wire, always |
| Junctions | automatic at a T; "Convert Cross-Junctions" | automatic at a T, none at a crossing | a dot where three or more branches of one net meet |
| Pictures | an image in a symbol or on a sheet, embedded or linked | an image on a sheet (embedded PNG); **not in a symbol** — planned for 11.0 | a part's (or a board's, a group's) picture in the top band of its symbol; a file of the project package |
| Auto-arrange | "Auto Wire" routes point to point | none | not wanted (brief 114): the AI draws; "Tidy" only re-columns symbols |

Still missing against both (section 6 of `AGENTS.md`, "Not built yet"): dragging a bend by itself,
45° and free-angle wires, break / slice, a drag that keeps a symbol's wires tidy, wires that exist
without a net, buses, hierarchical / global label kinds, no-connect flags, net classes, ERC in the
window, annotation, printing.

## 3. What building on the core would really mean

The PCB answered the same question with `docs/pcb-kicad-plan.md` (brief 107): KiCad's file format
as the exchange format, its engines for every job they do, its editor beside our window, and our
model a lossless mirror of its objects. For the schematic the same path is, in order:

1. **Export what is drawn.** *Done 2026-11-15.* Our drawn wires are KiCad `wire` segments, cut at
   every joint, with `junction`s and one global label that keeps the net's name, through the
   converter's own `schematic_trace` support (`src/server/kicad/sheetWires.ts`). Supplies, nets that
   leave a page and nets the sheet labels keep a label at every pin. Each part's picture is an
   `image` on the sheet, in its symbol's band; KiCad cannot hold it inside the symbol until 11.0.
   KiCad 10.0.8 reads PNG, JPEG and WebP data and keeps the bytes; it sizes a picture by the
   resolution the file states, so the export drops that and writes the scale itself
   (`sheetPictures.ts`). KiCad's ERC now checks the drawing a person sees. On H1 the native netlist
   is unchanged and ERC is clean.
2. **Plot with KiCad.** *Done 2026-11-15 for the fabrication package.* `kicad-cli sch export pdf
   --draw-hop-over` writes `system-schematic/robot.pdf`. Hop-overs are on in the project
   (`hop_over_size_choice` 2: 0.61 mm, the sheet's own size).
3. **Its libraries.** KiCad's official symbol libraries as the source of standard symbols (their
   licence read from the shipped files first, as for the footprints).
4. **Open schematics a person brings.** The IMP0 reader already reads every sheet of the corpus
   losslessly; IMP1 of the PCB plan is the place to add `.kicad_sch`. Altium and Eagle schematics
   need KiCad's GUI importer, which the CLI does not expose.
5. **Mirror its objects.** Labels of each kind, no-connect flags, buses, net classes — in our model,
   each with its command and MCP tool, so agents and the window can use them.
6. **Its editor for what ours does not do**: "Open in KiCad", as KRT1 does for the PCB.

Steps 3 to 6 are not started; each is a ticket of its own.
