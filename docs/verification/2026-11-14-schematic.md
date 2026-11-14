# Multi-board schematic — 2026-11-14

Owner briefs 49–51 are implemented over the accepted application shell. Verification
used a disposable four-board project at `.tools/verification/schematic-data` and a
hidden browser on port 7831. No test mutations were sent to the owner's port 7801.

## Result

- System overview with named board cards and shared-net connections; clicking a
  card opens its own sheet. Off-board/unassigned electrical parts remain explicit.
- Board creation/renaming, component placement, movement between boards, pin wiring,
  cross-board connection form, net tracing and local Tidy/zoom/fit. New controls use
  the same commands as MCP. Removing a selected board through MCP safely resets the
  view, preserves parts/wiring and can be undone.
- Eight sourced through-hole variants: Vishay MRS25 220 Ω / 1 kΩ / 10 kΩ resistors,
  KEMET 100 nF 50 V X7R ceramic, Panasonic 100 µF 35 V aluminum electrolytic,
  KEMET 10 µF 16 V tantalum and Würth 1×2 / 1×3 2.54 mm headers. Catalog records
  retain datasheet URLs, dimensions, pitch, value and polarity. Aluminum and tantalum
  share the correct polarized symbol and retain distinct technology labels/bodies.
- Compact standard SVG strokes appear in both sheets and the searchable palette.
  `symbols.ts`, catalog data and the SVG renderer together are about 15 kB of source;
  no runtime dependency or bitmap library was added.
- Board-scoped PCB placement/routing/checks and native schematic/PCB/fabrication
  exports. The first board continues using canonical `Project.pcb`; additional boards
  have separate layouts. Existing files remain loadable. Membership is independent
  of footprint placement; global nets remain the single electrical graph.
- Read-only reports and asynchronous checks carry source/stale information. PCB
  readiness says local routing needs fabrication review, without certifying hardware.

## Evidence

- Full headless suite: **43 files, 237 passed, 1 optional Arduino-context skip**.
  The later compact-layout and catalog-search fixes passed their targeted tests and
  `typecheck`; all workers' scoped suites also passed.
- Production build passed in `.worktrees/verification-build`, including CAD, EDA and
  simulation workers. A final build includes the compact Tidy and palette search
  changes. Live `out/` was not overwritten by production verification.
- Native KiCad 10.0.8 read/render/netlist tests cover resistor, ceramic, electrolytic,
  tantalum, connectors and generic modules, including reversed source pin-array order.
  Existing H1's 30-net native compatibility/fabrication regression passed.
- Browser-created board and capacitor were read back through MCP with correct
  `boardId`; moving that capacitor to another board and Undo updated both sheets.
- Opening the sheet's PCB selected the same independent board. Browser placement
  and routing produced PS1/C2/J2 and four traces with zero open local connections.
  The primary PCB retained zero placements and zero copper. See
  [isolation evidence](schematic-pcb-isolation.json).
- Browser cross-board Connect added C4.1 to the original POWER_5V net. No parallel
  schematic graph was created. Board removal during an open connection form did not
  crash; Undo restored its membership.
- Repeated sheet switching leaves one SVG/dock only; a duplicate React-key bug found
  during the test was fixed.
- Palette search reuses the shared catalog search, including subtype/tags/specs:
  `capacitor` finds all three technologies. The final search and compact-Tidy
  regressions passed after the full-suite snapshot.
- The actual board-specific **UI export** was parsed by KiCad. Both power-board nets
  have exactly their expected local endpoints, and only PS1/C2/J2 appear. See
  [native evidence](schematic-native.json) and [native netlist](schematic-power.net).
- Dark and light views were inspected in the background browser. The owner could
  continue using the desktop; no native mouse/keyboard automation was used.
- Final read-only live MCP smoke passed: 108 tools, saved H1 with 428 parts,
  catalog queries, rejected invalid module IDs and templates.

## Visuals

- [Board sheet, light](schematic-board-light.png)
- [Board sheet, dark](schematic-board-dark.png)
- [System overview](schematic-overview-dark.png)
- [Standard capacitor library](schematic-library-dark.png)
- Original design exploration: `docs/schematic-mockup.html`.

## Design reference and provenance

The original mockup uses a system → board → component hierarchy and contextual
properties, informed by Altium's [multi-board document workflow](https://www.altium.com/documentation/altium-designer/multi-board-design/logical-system/setting-up-schematic-document)
and [design environment](https://www.altium.com/documentation/altium-designer/design-environment-elements).
No Altium assets or proprietary editor code are included.

Standard vectors are adapted from KiCad Device/Connector_Generic data, with source
fingerprints and modification notes. The retained licence and attribution are in
`third_party/kicad-symbols/`. Manufacturer datasheets are linked per catalog record.

## Practical limits

This is a compact useful initial library, not a complete PCB footprint collection.
Body illustrations and formed leads are approximate. PCB pads still use the existing
generic through-hole rules; the Würth header documentation recommends 1.1 mm drill
where the current generic rule uses 1.0 mm. Review real footprints before fabrication.
An overview link represents shared electrical connectivity; cable routing, harness
length and connector BOM hardware are not invented automatically. Native import,
buses and circuit simulation remain separate features. The disposable UI fixture is
an interaction test, with explicit electrical warnings; it is not a certified robot.
