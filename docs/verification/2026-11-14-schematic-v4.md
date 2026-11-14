# Robot-specific schematic organisation — 2026-11-14

## Scope and isolation

Owner briefs 61–65 are implemented on the existing dirty `62211b3` baseline. The
external UI/cable/physics executor's edits are retained. A0 integrates shared
registries/state; A4 owns sheet commands/MCP; A2 owns device geometry and native
KiCad; A1 owns the reviewed mockup and tree/tabs/dialogs. Final narrow handoffs are
recorded in `docs/implementation-plan.md`. Nothing was committed or pushed.

The v4 mockup was created and visually inspected **before** replacing the UI:
`docs/schematic-mockup-v4.html`. This is a code-native mockup with illustrative
data, not imported proprietary application artwork.

All mutation tests use a hidden in-app browser at
`http://localhost:5173/?port=7831`, the normal Vite renderer and a separately compiled
Node backend in `.tools/web-sandbox`. Its data is exclusively
`.tools/verification/schematic-v4-data`; it has no desktop shell hooks or native
mouse/keyboard automation. The owner can keep using the computer. Port 7801 is
used only for read-only health checks. This wave does not modify the owner's saved
robot, board membership, sheets, copper or schematic coordinates.

Production verification uses `.worktrees/verification-build`, with source snapshots
and existing dependency junctions. The live checkout's `out/` is never a build target.

## Delivered behavior

- Four standard groups: Control boards, Actuators, Batteries and Modules. Electrical
  role is typed independently from the robot's mechanical outline groups.
- Each physical board owns multiple named drawing pages, nested in the tree and
  shown as bottom tabs. Pages share the same PCB and project-wide net graph.
  Legacy boards without page metadata retain an implicit SCH1.
- Six sheet MCP tools and four shared commands cover listing, inspection, creation,
  rename/description, deletion and membership. `part.add`, board assignment, tidy,
  duplication and UI/MCP state carry page identity. Deleting a non-first page returns
  its parts to the first page without losing wiring, 3D poses or copper.
- Actuators use the robot's existing assembly hierarchy and recognizable motor
  symbols. Batteries have their own device view and battery symbols. Neither gains
  an artificial editable page tree inside each device.
- Purchased Modules expose predefined pinouts and external connections. A module
  mounted on a board remains the same part in the Modules inventory and board page.
  Device inventories use derived drawing coordinates; they never overwrite the board
  drawing or physical placement.
- Add, Manage, Connect and net rename use proper modal dialogs. Dialogs trap focus,
  keep their footer visible at a 720px viewport, handle Escape and isolate global
  Delete shortcuts. Untouched dialog fields follow concurrent agent changes.
- Net inspection opens the actual destination board/page or device group. Plain net
  labels have invisible mouse targets and keyboard access while retaining EDA notation.
- Fresh generated H1 splits its carrier into Control & vision, Servo interfaces and
  Power input. It retains the original parts, 30 named nets and physical PCB.
  Existing saved projects are not automatically repartitioned.
- Native KiCad export produces a root plus child files for the real board/page
  hierarchy through the pinned converter and its maintained `kicadts` writer. All
  pages are validated before atomic directory publication; missing/duplicated pin,
  reference and UUID identities fail export. Logical module pins retain an exact
  original-pin source map; standard passive pin numbers remain visible.
- Rejected project files cannot become an empty project's autosave destination.
  Recovery edits publish a separate valid file, remember it only after successful
  publication and reopen it after restart; original bytes stay intact.

## Actual UI checks

The disposable fresh H1 has 451 parts. Through the actual dialogs:

1. Created PCB2 **Sensor interface** and its default Main schematic.
2. Added SCH2 **Analog input**, then renamed it **Sensor readings**. Tree and tab
   stayed consistent.
3. Added real catalog C1, a 100nF ceramic capacitor, directly to PCB2/SCH2.
4. Pressed Delete with the Add dialog focused and then Escape: the dialog closed
   and C1 remained. No global part deletion occurred.
5. Opened U1's Manage dialog, moved U1 to PCB1/SCH3 through MCP while the dialog was
   open, then saved only its name. Readback confirms the new page survived; restored
   the disposable sample's original page/name afterward.
6. Followed +5V from the Power input page through NetInspector to U1's Control &
   vision page. Plain-label selection and endpoint navigation both work.
7. Inspected Leg L1's three motors in the dedicated two-column device view, BT1's
   battery glyph and Modules' predefined pinout/mounting dialog.
8. Inspected both themes, all three board tabs and proper Add dialogs. Corrected
   the battery value/GND overlap, tab scrollbar override and clipped modal footer
   found during these checks.

Readback after creation: 452 parts, two boards, five drawing pages, 30 global nets;
C1 is PCB2/SCH2. Primary copper still contains its six original placements,
50 traces and 17 vias. See `schematic-v4-ui-state.json` for the concurrency-check
snapshot (its temporary U1 name/page is intentionally captured).

The actual **Export KiCad** UI action on PCB1 wrote `robot.kicad_sch` plus
`pcb1_sch1.kicad_sch`, `pcb1_sch2.kicad_sch`, `pcb1_sch3.kicad_sch` into the isolated
data folder. Official KiCad 10.0.8 parsed the root with `sch export netlist`.
All **30 named nets** exactly match every original endpoint belonging to PCB1,
including cross-page nets. Evidence: `schematic-v4-ui-export.net` and
`schematic-v4-ui-native-result.json`. Whole-robot native regressions separately
retain the off-board/device endpoints.

## Visual evidence

- `schematic-v4-mockup-light.png`, `schematic-v4-mockup-add.png`,
  `schematic-v4-mockup-actuator-dark.png`: mockup-first review.
- `schematic-v4-board-light.png`, `schematic-v4-board-dark.png`: actual board tree,
  readable Power input page and bottom tabs.
- `schematic-v4-add-light.png`, `schematic-v4-add-dark.png`: actual modal with catalog
  symbols, typed destinations and visible footer.
- `schematic-v4-actuators-dark.png`: three real motors grouped by their robot leg.
- `schematic-v4-battery-light.png`: corrected battery annotations and real pins.

## Limits

Module interiors remain predefined; no fabricated internal circuits are displayed.
The library still has the eight sourced passive/connector variants. No schematic
import, manually routed wire vertices or buses are added in this wave. Electrical
nets do not infer connector hardware or physical cable routing. Native file
generation and endpoint agreement do not certify fabrication, unresolved ERC/library
findings, footprint suitability or real hardware operation.

## Final gate

The subsequent v5 visual refinement retains these sheet/native contracts and records
the final combined acceptance in `2026-11-14-schematic-v5.md`: complete isolated
suite 384 passed/1 optional skip, final 111 delta tests, typecheck, isolated build
and live read-only smoke passed. Native hierarchy output also received battery
annotation clearance and separate root sheet-box placement; actual pins and all
30 named-net endpoint sets remained unchanged. Actuator navigation is refined in
v5 to direct rows and one canvas instead of assembly-filtered pages.
