# The Schematic place: what a schematic needs, from basic to advanced

Made for brief 166 on 2026-11-18, at the owner's request: check the whole Schematic place, find what it needs so that
a schematic from the very basic to the very advanced can be designed in it, add what is missing, and see that the
right-click menus carry what matters — Add above all. The measure is what a professional editor has (Altium
Designer, KiCad 10's Eeschema), read against this repository's code on the day; the earlier audits are
`docs/schematic-core-audit.md` (brief 114) and the "Schematic: editing" row of AGENTS.md (brief 150).

How the model shapes the answers. A net is the connectivity — pins joined — and the sheet is drawn from it: a wire
is how a net is drawn, never a thing of its own. So a power port or a net label is not an object placed on the
sheet: a pin is **connected to a supply net or to a net by its name**, and the sheet draws the power symbol or the
label at that pin. Part ids are reference designators that never change (AGENTS.md section 7), so annotation
(renumbering) is not built. What follows keeps both.

Legend: **✓** built · **◐** partly · **✗** missing · **S1**, **S2** built for brief 166 (S2 on the owner's "Start S2" the same day) · **S3** the step
the owner started the same day ("Start S3"), built in batches — **S3a**, **S3b**, **S3c** (the symbol editor, turned connectors), **S3d** (KiCad's
symbol libraries, several units of a chip, opening a `.kicad_sch`) **S3e** (a component defined from nothing, on the
owner's "continue" of 2026-11-19) and **S3f** (design blocks, the owner's next choice the same day) and **S3g** (a chip's sub-components in a bundle, brief 179) built.

## 1. Placing

| What | State | Notes |
| --- | --- | --- |
| A standard resistor, capacitor, inductor (value, package, rating) | ✓ | brief 134, the Add dialog |
| A catalogue component, a module mounted on a board, an actuator, a battery | ✓ | the Add dialog's kinds |
| **Placed where the person points** | S1 | right-click "Add … here": the part goes to that point, or the nearest place there where none of its pins touches anything (brief 136) |
| Copy, paste at the pointer, duplicate, with the connections among the copies | ✓ | brief 150 |
| Power ports (GND, +3V3 …) | S1 | as the pin's "Connect to GND / +3V3 …" (see the model above): the power symbol is drawn at the pin |
| Net labels | S1 | as the pin's "Connect to a net…": a dialog of the nets, searched, grouped as supplies and signals |
| Several units of one chip (an op-amp's A / B) | S3d, S3g | KiCad's units come with the symbol; each is a box of its own, all in one bundle on the part's page — a dashed frame with the part's name: one part, one footprint (brief 179). Any box can be split — Sub-components… at a click (supplies apart, ports by name) and pin by pin; each box dragged alone. In KiCad one symbol with several boxes. `set_schematic_units`, `move_schematic_unit` |
| A part's alternate symbol (KiCad's De Morgan drawing) | — | does not apply: the studio draws a chip as a box of its pins, never KiCad's graphics, so a gate's alternate drawing has nothing to change here; its pins are the same |
| **A part of KiCad's libraries** | S3d | Add → Board component → From KiCad, and "Add a part from KiCad's libraries…" on the sheet's right-click: some 20,000 symbols searched by name, description and keywords; the footprint chosen among those KiCad gives it, likeliest first; the symbol drawn and the footprint to scale before it is added; it becomes a module of the project |

## 2. Connecting

| What | State | Notes |
| --- | --- | --- |
| Pin to pin, pin onto a wire or a label, by touch when a symbol is let go | ✓ | briefs 114, 136 |
| **A wire with its corners where the person clicks** | S1 | while a connection is drawn from a pin, a click on the empty sheet fixes a corner; Backspace takes the last back; the run is stored as drawn |
| Disconnect one pin from its net | S1 | in the pin's menu (it was only in the Details panel) |
| Rename a connection, delete it | S1 | in the wire's menu (it was only in the Details panel / Del) |
| No-connect flags, a net drawn with labels by choice | ✓ | brief 150 |
| A segment dragged across itself | ✓ | brief 114 |
| A bend dragged by itself, a wire broken in two | S2 | a selected net's bends are handles; Shift+drag on a segment breaks it into a bend there. Next to a pin the pin holds the bend's height |
| 45° wires | S3b | while a wire is drawn, Shift+Space switches square and 45° corners: straight, then the slant; into the last pin the slant comes first. A run keeps its 45° when its bends are dragged; a slanted segment has no drag handle. `diagonal` on `draw_schematic_wires` and `connect_pins` |
| Buses and bus entries | S3b | a bus is a page's named group of nets drawn as one line (Draw from here ▸ A bus, its corners clicked, Enter, then its nets chosen): each member reaches it from its pins through a 45° entry with its name, routed round the symbols, each at a place of its own; its pins are not wired to each other on that page. Members, name and line from its right-click. KiCad gets the bus, its entries, a label of the net's name at each entry and a group bus label NAME{A B}; its ERC is clean and its netlist the same. `set_schematic_bus` |
| Net classes on the sheet | S2 | a wire's right-click has Net class ▸, the page's board's classes with the net's own marked; the same record as Board setup (brief 127) |
| Directives on the sheet (a differential pair, a net's length) | S3a | a wire's right-click: Differential pair ▸ (the other half of its name first, then a net joining the same parts), Length target…; a tag on the wire says them ("USB + · 50 ±1 mm"). They are the board's routing rules (`Pcb.routing`), the PCB's router and checks read them; `get_schematic_sheet` gives each net's |
| A connection between boards | ✓ | the System overview; a net's off-page pins are labels with ↗ |

## 3. Editing

| What | State | Notes |
| --- | --- | --- |
| Move, box select, several moved together, turn, mirror | ✓ | briefs 136, 138, 150 |
| **Align and distribute** several symbols | S1 | left, right, top, bottom, centres in a column or a row, spread across or down — one Undo step; `align_schematic_symbols` |
| Delete what is selected | ✓ | Del; **S1** also in the menus |
| **Change a standard part's value or package in place** | S1 | "Change value…" in the menu: the same picker, the part keeps its id, its place on the sheet, on the PCB and in 3D, and its connections — `swap_part_module` |
| A box's pins on all four sides, in an order chosen | S3c | Edit symbol… on a box symbol's right-click: each pin on the left, right, top or bottom, moved up and down, the box drawn as it will be; kept per module in the project, so every symbol of it follows and the module stays the catalogue's. Top and bottom pins stand a grid step apart, their names down the box. KiCad gets them where the sheet has them; `set_schematic_symbol` |
| A connector turned | S3c | a pin header turns in quarter turns like a resistor (R), its column of pins lying as a row |
| **A component defined from nothing** | S3e | Add → Board component → New, and "Define a new component here…" on the sheet's right-click: its name, designator letters, kind and what it is; its pins by number with their names, kinds and sides — typed, or a datasheet's pin table pasted (headings skipped, kinds read or worked out from the names, sides as a DIP is drawn); a footprint of KiCad's searched by words, or none yet; the symbol and the footprint to scale shown first, and what does not fit said (a pin with no pad of its number, a pad with no pin). It becomes a module of the project, drawn as a box. "Edit component…" on its right-click changes it whole, every part of it following; a pin it no longer has is taken off its net, said before saving. `define_component`, `search_kicad_footprints` |
| Draw a symbol's graphics (a gate, a transistor's shape) | ✗ | a component is a box of its pins; a standard part has the studio's own symbol |
| Undo / redo | ✓ | |

## 4. Documentation on the sheet

| What | State | Notes |
| --- | --- | --- |
| **Notes** — text placed on the sheet, with or without a frame | S1 | added from the right-click, dragged, edited by a double-click, deleted; written into the KiCad schematic as text; `set_schematic_note` |
| Lines, rectangles, arrows | S2 | from the right-click (Draw from here ▸), two clicks; dashed or solid, dragged, deleted; into KiCad as polylines and rectangles; `set_schematic_shape` |
| A sheet frame and title block (title, revision, date, page n of m) | S2 | a page's frame of a paper size (A4 … A0, landscape or upright) placed round what it draws, with zones and a title block — the robot and the page, the board and page n of m, revision, company, who drew it, the date; every KiCad page's title block says the same; `set_schematic_frame` |
| Pictures of units | ✓ | briefs 114, 121 |

## 5. Structure

| What | State | Notes |
| --- | --- | --- |
| Boards and their pages, devices, modules, the System overview, list pages | ✓ | briefs 49–68, 106 |
| Add a board or a page | ✓ | the Add dialog; **S1** also from the menus of the navigator and the tabs |
| **Delete a page, remove a board** | S1 | from their menus: the parts stay (a page's parts go to the board's first page; a removed board's parts are left on no board), one Undo step — the window had no way to do it |
| Rename a board or a page | ✓ | Manage…; **S1** from the menus |
| Reorder pages | S2 | Move up / Move down on a page's right-click (the first page stays first); `move_schematic_sheet` |
| A channel repeated N times (multi-channel) | S3a | Repeat as channels… on a selection: N more copies across or down, each with its own nets (PWM_2, PWM_3 …), the supplies shared; `repeat_schematic_parts` |
| **A design block kept and placed again in another project** | S3f | Save as design block… on a selection's right-click: its symbols where they stand to each other, the connections among them with their drawn wires, its supplies by name, a copy of the modules a project may lack — kept on this computer (the data folder's `blocks/`), drawn before it is saved, what it leaves out said. Add → Design block, and "Place a design block here…" on the sheet's right-click: searched, drawn, placed with new designators, its top-left where right-clicked (else right of what the page draws); its supply pins join this project's supplies by name, a named connection taken is named anew, a different module of the same id kept apart. `save_design_block`, `place_design_block`, `list_design_blocks`, `get_design_block`, `remove_design_block` |

## 6. Navigation

| What | State | Notes |
| --- | --- | --- |
| **Find** a part or a net anywhere, and go there | S1 | Ctrl+F: designators, names, values and nets of every board and device; Enter opens its page and frames it |
| Show on the PCB, in 3D; open a unit's code | ✓ | briefs 124, 150 |
| Highlight a net, go from problem to problem | ✓ | |
| Zoom, pan, fit | ✓ | brief 122 |

## 7. Checks

| What | State | Notes |
| --- | --- | --- |
| What the sheet shows that it is not; the electrical rules of parts and nets, marked on the sheet | ✓ | brief 150 |
| **KiCad's ERC in the window**, marked on the sheet | S2 | Check in the dock, ⋮ and the right-click: KiCad checks every page together, its violations are listed by rule and marked at their pins on their pages; `run_schematic_erc` |
| An ERC matrix of pin kinds the person can set, each rule's severity | S3a | the rule check panel's settings: each of KiCad's 43 rules an error, a warning or ignored, and its pin conflicts map, kept with the project (`electrical/schematic/erc.json`) and written into the KiCad project the check runs on; `set_schematic_erc_settings` |

## 8. Output and exchange

| What | State | Notes |
| --- | --- | --- |
| KiCad schematic, PDF, SVG, netlist, parts list | ✓ | brief 120 |
| Notes in the KiCad schematic | S1 | |
| Open a `.kicad_sch` a person brings | S3d | Open project takes a `.kicad_sch` or `.kicad_pro`: kicad-cli's netlist says what is connected, the sheet files how each symbol is drawn and where; a new project of one board, a page per page of the hierarchy, parts under KiCad's references, every net kept (pin for pin, and back through the studio's export); the wires are drawn again |
| KiCad's symbol libraries | S3d | read where KiCad installs them; footprints from KiCad's or the project's own `fp-lib-table` |

## 9. The right-click menus (brief 123), as they are after S1

- **The empty sheet** — *Add here*: Resistor, Capacitor, Inductor, Component from the catalogue, a part from KiCad's libraries, a new component, Module, a design block, Note, Draw from
  here ▸ (a line, an arrow, a rectangle, a bus); Paste here; New page of this board; Frame and title block…; Find…; Electrical rule
  check; Select all; Fit; 100 %; the pins shown.
- **A pin** — Connect from here (a wire with corners), Connect to GND / the board's supplies, Connect to a net…,
  Disconnect from *net*, Mark as not connected — then its unit's items.
- **A unit** — Details, Wiring; Open its code; Turn, Mirror, Copy, Duplicate, Repeat as channels…, Save as design block…, Edit symbol… (a box), Edit component… (one of the project's own, in its place), **Change value…** (a standard part);
  Picture and title, Manage; **Align** (several selected); **Delete**; Show on the PCB, in 3D.
- **A wire or label** — Details; Select and edit its wires; Route automatically; Draw as labels / wires; Net class ▸;
  Differential pair ▸; Length target…;
  **Rename…**; **Delete connection**.
- **A line, an arrow or a rectangle** — Draw it dashed / solid, Turn it into an arrow / take its head away, Delete.
- **A bus** — Members and name…, Draw its line again, Delete the bus.
- **A note** — Edit, Frame on / off, Delete.
- **The navigator** — a group's head: Add …, Show the list, Picture; a board: Open, Add a page, Add a component,
  Manage, Picture, Export, Remove; a page: Open, Add a component, Rename, Move up / down, Delete; a device: Show, Details,
  Manage, Show in 3D.
- **A page tab** — Close, Close the others, Rename, Delete the page, New page.
- **The System overview** — Add a board, an actuator, a battery, a module; Connect…

## 10. Agents

Every S1 feature is a command with its MCP tool: `part.add` takes `schematic` (where the symbol goes),
`net.connect` takes `via` (the corners of the run it draws), `schematic.note.*` (`set_schematic_note`,
`remove_schematic_note`), `schematic.align` (`align_schematic_symbols`), `part.swap` (`swap_part_module`).
`get_schematic_sheet` gives a page's notes. S2 added `run_schematic_erc` / `get_schematic_erc`, `set_schematic_frame`,
`set_schematic_shape` / `remove_schematic_shapes` and `move_schematic_sheet`; a page's frame and shapes are in its sheet.
S3a added `set_schematic_erc_settings` / `get_schematic_erc_settings` and `repeat_schematic_parts`; directives are
`set_pcb_configuration` routing, and `get_schematic_sheet` gives each net's. S3b added `set_schematic_bus` /
`remove_schematic_buses` and `diagonal` on drawn runs; a page's buses are in its sheet, and its drawing says which nets are
drawn on a bus, with their entries. S3c added `set_schematic_symbol`; a header turns through `update_part`'s
`schematic.rotation`. S3d added `search_kicad_symbols`, `get_kicad_symbol` and `add_kicad_symbol`; `open_project` opens a
`.kicad_sch` or `.kicad_pro`. S3e added `define_component` (also with `moduleId`, to change one) and
`search_kicad_footprints`. S3f added `list_design_blocks`, `get_design_block`, `save_design_block`, `place_design_block` and
`remove_design_block`.
