# Draggable System Overview and hardware artwork — 2026-11-14

Owner briefs 73–76 refine the accepted v5 overview. The v6 code-native mockup was
inspected before renderer implementation; the owner's subsequent request replaces
visible annotation cards with quiet scientific-chart leader callouts.

## Behavior

- Boards and the Actuators, Batteries and Modules groups have drawing positions in
  the shared project. A pointer gesture previews locally and sends one command on
  release. Positions snap to a 10-unit grid; Escape and cancelled gestures discard
  their preview. Ordinary clicks still open the appropriate workspace.
- `overview.layout.set` and the matching `get_schematic_overview_layout` /
  `set_schematic_overview_layout` MCP tools use the same project metadata. Partial
  patches preserve unrelated node edits; project/target guards and optional
  expected-position comparison reject a stale same-node move atomically. Null
  clears one override; an empty patch resets the arrangement. History and reopen
  retain the normal project semantics.
- Power, Control and Actuators lanes remain. Shared measured image, caption, text
  and lane-heading bounds feed the diagram layout and routing. Exterior docks,
  rounded obstacle-aware paths and nonoverlapping annotations expose connections
  without hiding routes beneath hardware. Routing remains a drawing projection of
  complete real-net endpoint sets; it changes no electrical connectivity.
- Compact annotation placement is tried first. If keepouts seal a narrow pocket,
  one deterministic retry moves annotations to a clear column beyond the hardware
  envelope. Both plans retain all keepouts. The strict 20-preview regression passes
  all 80 bundle results. Warm measured time on the exact H1 fixture averages
  10.90 ms, with p95/max 15.24 ms. See `schematic-v6-routing-performance.json`.
- Eight generic hardware-family identity illustrations were generated using the
  built-in image tool: controller PCB, purchased module, battery, servo, DC motor,
  stepper, brushless motor and camera sensor. Transparent 1254×1254 WebPs total about
  1.21 MB; original PNGs remain locally archived. Existing custom photos take
  precedence. These illustrations carry no verified pinout/datasheet claim.
  Prompts, original generated paths and runtime asset paths are all recorded in
  `schematic-v6-artwork.json`.

## Isolated interaction evidence

The hidden in-app browser uses the ordinary Vite renderer at
`http://localhost:5173/?port=7831` and a disposable Node backend with data under
`.tools/verification/schematic-v6-data`. No native desktop input is used. The
owner's port-7801 project receives only read-only checks. Production compilation
runs in `.worktrees/verification-build`, preserving the live development `out/`.

The disposable two-board H1 fixture contains 452 parts, 30 nets, three Controller
carrier pages, two Sensor interface pages, 18 actuators, one battery and eight
modules. The second board has no invented connection. Its primary PCB retains
six placements, 50 traces and 17 vias.

Actual browser interaction verified:

- Controller carrier drag `(490,208) → (440,170)` without navigating away; one
  Undo restored the original and Redo reapplied it. An ordinary click opened
  `Control & vision` on PCB1. A later drag from the square image's corner moved
  it to `(450,240)` with all four abstract bundles routed; Undo restored defaults.
- An independent battery move preserved the controller override. A stale
  same-node expected-position patch was rejected and left the map unchanged.
- The private backend was stopped/restarted; both positions were read back from
  the saved project before any new mutation.
- A negative secondary-board position could be framed; Reset arrangement returned
  all nodes to defaults and cleared the map. Deep comparison of the complete
  saved document, excluding only timestamp and overview metadata, confirmed that
  physical poses, parts, nets, firmware and PCB data were unchanged.
- The final previously blocked modest controller position
  `(519.8622387325529,214.30644724790537)` used the outside callout column and showed
  all four routed bundles within the actual 1280×720 viewport. Every callout hit
  rectangle had transparent fill and no stroke; labels remained separate. Reset
  restored four compact routes. Selecting the signal callout showed 18 distinct
  nets and 36 actual pin endpoints. All five displayed artwork images decoded at
  1254×1254, and the browser error log was empty.

Machine-readable records: `schematic-v6-drag-result.json`,
`schematic-v6-cas-result.json`, `schematic-v6-reopen-result.json` and
`schematic-v6-reset-result.json`. Final full-document equality after the callout-rail
check/reset is recorded in `schematic-v6-final-model.json`; UI callout bounds/styles
are in `schematic-v6-callout-ui.json`. The private backend was stopped afterward.

## Final acceptance

- `schematic-v6-callout-mockup-light.png`: reviewed borderless-callout mockup.
- `schematic-v6-overview-light.png`, `schematic-v6-overview-dark.png`: final actual
  two-board default view in both themes.
- `schematic-v6-arranged-dark.png`: actual modest-move callout-rail recovery.
- `schematic-v6-selected-dark.png`: selected signal path and exact-net inspection.
- Read-only live smoke passed at port 7801: 125 tools, Hexapod H1, 451 parts.
  See `schematic-v6-live-readonly.json`.
- Complete unique-case coverage: **423 passed, 1 optional Arduino skip across 77
  actual test files**. The first sandboxed full run passed 414 cases but denied the
  MCP loopback and a Windows junction fixture. Only those two files were rerun on
  the same immutable source with host permission: 25/25 passed, no skips. Raw full
  and environment-delta logs/results remain separate; no test or source was changed
  to obtain the result. Typecheck also passed in that isolated checkout.

The immutable snapshot contains 445 source/configuration/runtime-notice files and
all eight artwork assets; SHA256
`ddaa4a12f79924275f12dbdbd685fc4270e1efc40d321f87c560826a3f2df67b`.
Production build passed in 4.49 seconds and emitted all eight artwork assets.
The snapshot hash remained identical after QA, with zero snapshot drift. Machine
records and logs are `schematic-v6-qa-result.json`, `schematic-v6-qa-source.json`,
`schematic-v6-qa-combined.json` and the separate typecheck/full/delta/build logs.

During QA another executor changed seven mechanical/sample files:
`core/samples/hexapod/{dims,index,kit,mechanics,parts,covers}.ts` and
`server/samples/hexapod.test.ts`. These are the only recorded root-source drift;
all v6 schematic UI/core/MCP/artwork files match the verified snapshot. Their new
mechanical behavior is outside this gate and was neither overwritten nor claimed
covered by the earlier full suite. Current-root typecheck, whitespace validation and
the live read-only smoke were repeated after that drift and passed.

Both independent routing and renderer reviews found no remaining blocking issue.
No production source changed after the final visual gate. No commit or push was
requested by this chat.

The routing budget is deliberately bounded. Overlapping hardware or a layout with
no clear route receives a visible blocked annotation; actual electrical nets remain
inspectable. The overview does not certify physical cable routing or PCB design.
