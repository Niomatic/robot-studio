# PCB interaction redesign — 2026-11-14

Owner brief 100. This is an Altium-inspired interaction/layout pass over the existing
PCB model and engines, not a claim of full Altium feature parity.

## Design and boundaries

The self-contained [v3 mockup](../pcb-workspace-mockup-v3.html) was inspected in both
themes before UI implementation. Primary references:

- [Altium PCB panel](https://www.altium.com/documentation/altium-designer/pcb/pcb-panel):
  Nets/Components navigation, highlighting and selection framing.
- [Altium board views](https://www.altium.com/documentation/altium-designer/pcb/your-view-of-the-board):
  2D/3D review and active/single-layer presentation.

Root owned board composition, canvas drawing/tools, framing, tokens and documentation.
`pcb_navigator` owned the navigator, component tray and pure net inventory/tests.
`pcb_capability_review` owned the additive view contract/MCP schema, then contextual
Properties. The implementation plan records exact files and dependencies. Concurrent
Project/Build and PCB-engine edits were preserved.

## Delivered

- Compact board document header, 2D Layout / 3D Board, contextual Properties and
  collapsible navigator. Existing routing, checks, setup and output dialogs remain live.
- PCB panel with Nets / Components / Layers, search, actual logical endpoints and
  physical pad identities. Duplicate ground contacts count as physical pads, while
  cable terminals never acquire fictional copper pads.
- Net highlighting and selection framing using real pads/tracks/vias/courtyards;
  unrelated copper dims. Selected components retain visible pads. Routing highlights
  its own net and suppresses a potentially conflicting persistent-net caption.
- Single-layer copper mode, pad-number/net labels at sufficient zoom, stable-size
  annotations, world-aligned adaptive grid and fixed-width cursor coordinates.
- PCB-local 2/3 view shortcuts, Shift+S single layer, F fit, existing X/R/V/Delete/Esc.
  Editable fields and modal dialogs retain keyboard ownership.
- Properties with sourced/unverified footprint state, manufacturer/MPN/source,
  physical pads and module holes, model accuracy/transforms/licenses and assembly
  notes. Existing field validation, expected-value guards and atomic Undo remain.
- UI/MCP parity for `focusedNetId`, `singleLayer`, `showPadLabels` via
  `set_ui_state.pcbView`. Unknown/cross-board explicit focus is rejected; stale
  remembered focus clears after net removal/board changes. Shared nets remain valid.
- Theme tokens for canvas/substrate/outline/courtyard/annotations and inner copper.

## Verification

- `npm run typecheck`: passed.
- Focused board/view regressions: 136 tests in 13 files passed, including new
  framing, SVG layer/highlight/label and physical-pad inventory regressions.
- Full suite: `node node_modules/vitest/vitest.mjs run --maxWorkers=4`:
  **693 passed, 1 optional skip, 124 files passed**. The first unrestricted run had
  two 5-second timeouts and a dependent BOM assertion; the two affected files passed
  separately (25 tests), and the bounded full rerun passed without changing tests.
- Production build: passed in `.tools/verification/pcb-altium-build`, with copied
  source/config and its own `out`. One earlier invocation with only a config override
  resolved output against the main cwd; it was repeated from the isolated cwd. The
  live window was subsequently captured and inspected and the read-only smoke passed.
- `npm run mcp:smoke`: passed against main 7801 (141 tools; existing 457-part project).
- Actual MCP write/read/restore parity for the new flags passed on disposable 7892.

Background IAB only; no owner's mouse/keyboard or window navigation was used.
The test backend ran the same engines with a unique data directory
`.tools/web-sandbox/data-SAnQPg`, MCP `http://127.0.0.1:7892/mcp`, renderer
`http://localhost:5173/?port=7892`. Its newly generated sample had 476 parts and eight
PCB placements. Main 7801 was read-only throughout.

Browser checks passed:

1. I2C search returns the two real I2C nets. I2C_SCL shows four logical pins, four
   placed pads, 12 tracks, zero vias and zero opens. U1.D22 is physical pad 36.
2. Highlight/focus follows actual copper. Single layer removes other copper layers.
   Choosing a net from 3D returns to 2D. Reload recovers shared view settings.
3. Sourced U1 Properties and physical footprint/model folds render correctly. Numeric
   X=35 → 36 mm applies; Undo returns 35, Redo returns 36, final Undo restores 35.
   Each result was awaited in the actual controlled input.
4. 2 and 3 switch PCB views while the workspace remains PCB. Board setup opens its
   real Board/Stackup/Design rules/Mounting holes/Engineering tabs.
5. Creating a second physical board shows zero nets and clears the first board's
   highlight. Undo restores the original board; its copper remains unchanged.
6. Both themes and actual interactive 3D render were inspected. A development-only
   effect-dependency warning occurred during HMR after a source edit; no fresh-page
   runtime error was observed. The live desktop screenshot shows the unchanged robot.

Screenshots:

- [2D dark / net and Properties](pcb-altium-2d-dark.jpg)
- [2D light / actual copper](pcb-altium-2d-light.jpg)
- [3D dark](pcb-altium-3d-dark.jpg)
- [3D light](pcb-altium-3d-light.jpg)
- [Read-only live-window health](pcb-altium-live-health.jpg)

## Limits

No new engine dependency or manufacturing capability was added by this UI pass.
Manual routing remains a guarded polyline/through-via workflow; push/shove,
differential pairs, tuning, pours, SMT footprint authoring, blind/buried vias and
impedance-qualified stacks remain open. The existing KiCad fabrication/3D export
jobs were preserved; no new fabrication package or physical hardware was qualified
in this pass. Model accuracy remains source/vendor, nominal library or dimensioned
envelope as the existing asset data states. Nothing was committed or pushed.
