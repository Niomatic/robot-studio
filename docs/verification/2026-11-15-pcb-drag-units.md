# Native copper editing, board units and visual Board Setup

Windows x64 · 2026-11-15.

This acceptance record covers real KiCad copper editing and the second visual
Board Setup design. Final native, full-suite and live-project results are recorded
below. This is software verification, not physical
fabrication or electrical approval.

## Board Setup and units

The [second mockup](../pcb-board-setup-mockup-v2.html) preceded implementation and
was inspected in the isolated browser. The six existing setup pages remain in a
fixed-size dialog: Board, Layer stack, Design rules, Net classes, Mounting holes
and Engineering. Header, navigation, board-unit control and footer remain in
place; the page body scrolls internally. The native desktop caption area is
reserved above the dialog.

There is one board-wide `mm` / `mil` / `in` selector. Board dimensions, material
thicknesses, rule widths/clearances/vias, class dimensions, hole positions and
engineering length assumptions use that selection. Temperatures, percentages and
current keep their own units. Geometry and command/API dimensions remain canonical
millimetres. Changing the display unit does not rescale copper, pads or holes.

Numeric editing preserves the user's partial input while updating the local form
draft. An untouched formatted value does not write a converted approximation on
blur. Final input presentation uses up to six decimal places for mm/mil and nine
for inches; readouts use shorter formatting. A unit-only Apply sends only the
unit preference and its original expected value, preserving unrelated edits.

The rule view now includes a perspective through-via section. Land-to-hole ratio,
annular copper `(diameter − drill) / 2`, board thickness and copper-layer count
come from the actual draft. The barrel coating is explicitly schematic; no
plating thickness is invented. Scientific callouts use an angled line followed
by a horizontal line ending before the label. Labels and values were enlarged
after actual browser inspection. Stackup uses the actual board proportions,
copper thickness and calculated equal FR4 gaps, with a separate physical-material
table. Z is visibly exaggerated for explanation; this is not an impedance-qualified
fabricator stack.

![Perspective via and board-wide mil units](2026-11-15-setup-v2-via-mil-dark.jpg)

### UI and unit evidence

- The final board renderer group passed **210 tests across 33 files** before the
  final presentation-precision adjustment. The affected 17 tests passed again
  after that adjustment, including untouched converted-input regressions.
- Dialog tests cover all six pages in all three units, one shared unit selector,
  consistent geometric labels, preserved non-length units, and unit-only compare
  and replace without physical resubmission.
- Diagram tests cover the supported layer counts, actual material depths,
  converted labels, blank invalid fields, real via ratios and annular dimensions,
  and outside leader endpoints at small/large via rules and stack depths in each
  unit. Actual visual inspection remains distinct from these geometry tests.
- The native-caption regression measured a **44 px** caption area and the dialog
  beginning at **Y 68 px**; its close button began below **Y 94 px**. The recorded
  1280 × 762 viewport kept the dialog and caption controls separate. See
  [caption measurements](2026-11-15-pcb-native-caption.json).
- The isolated H1 unit-change evidence records `mm` → `mil` with the same physical
  hash, current fill, 127 traces, one via and zero opens. See
  [before](2026-11-15-pcb-units-before.json) and
  [after](2026-11-15-pcb-units-mil.json). These files describe that verification
  snapshot; later native sample copper edits are recorded independently.
- Applying inches also retained that exact physical hash, current fill and
  160 × 100 × 1.6 mm geometry: [inch result](2026-11-15-pcb-units-inch.json).
- Actual browser measurements covered **42 layouts**: six pages × three units ×
  both themes at 1280 × 720, plus six compact light pages at 960 × 760. Every
  page kept the same dialog/footer bounds and no horizontal content overflow.
  Regular dialog: 1232 × 672 at (24,24); compact: 912 × 712 at (24,24).
  [Measurements](2026-11-15-setup-v2-layout-bounds.json),
  [compact screenshot](2026-11-15-setup-v2-compact-light.jpg).

## Isolated production build

After the units owner declared source freeze, 995 source files plus the current
`package.json`, `tsconfig.json` and `electron.vite.config.ts` were copied into
`.tools/verification/pcb-zones-build`. Source and target paths were checked; no
linked paths were present or created. The owner’s live root `out/` was not used.

The command ran with that private folder as its working directory:

```text
node D:/Robot-Studio/node_modules/electron-vite/bin/electron-vite.js build
```

It completed successfully with **324 main modules** and **4,222 renderer modules**.
The final cursor-hold corrections were copied into this isolated tree and built
again successfully after actual rejected-edit/correction acceptance.
All outputs were written under the private build folder's `out/`. The existing
nonblocking `preload config is missing` message remained; main and renderer
production compilation both passed. This build does not establish installed
native-runtime availability on another machine.

## Scoped code review

Ponytail review assumed one desktop user with concurrent MCP agents. The review
traced immutable source selection, stale-result checks, rounded canonical commit,
native validation, checkpoint recovery and window-owned process cleanup. The
actual Drag/Slide session uses the same checked commit path; no JavaScript routing
replacement was introduced.

One small lifecycle issue was found and fixed: cancelling an already-ended
window-owned session previously left its ID in the window's tracking set. The
cancel path now removes it in `finally`, including a rejected cancel. A focused
regression covers that case. No remaining material defect was found in the
reviewed paths. Final full-suite and live acceptance are separate gates below.

## Final native, sample and live acceptance

- Final complete suite: **1,191 passed, one optional skipped, 229 files**, 260.52 s.
  Typecheck passed after the final renderer correction. Full log:
  `.tools/verification/pcb-drag-units-full-tests-final.log`.
- **77 direct native proofs**: 23 basic/current-H1, 28 differential/tuning,
  eight keepout, ten class and eight Drag/Slide cases. The focused PNS group
  passed **114 tests across 15 files**. These overlap the complete-suite tests;
  their counts are not added together.
- Managed KiCad **10.0.8**, pinned source
  `e432beac2668303194ba2040274f9e5efe773fc0`; executable SHA256
  `b4bf2f941d80d9437142761a59a8654a986b9a630d6b8d12e5be5b328d9bcc68`.
  Executable and both wx dependency hashes matched the manifest. No native
  processes were active when the new verified runtime was promoted.
- The real H1 sequence dragged VI1 from (53.75,21.09) to (53.75,20.59) mm,
  then slid the connected SERVO_EN run upward by 0.5 mm. Each native finish
  refilled actual zones, retained every placement and connected pad group, and
  passed native DRC. Two Undo/Redo operations restored exact prior snapshots.
  [Original 127-to-129 sample evidence](2026-11-15-pcb-drag-h1-reference.json).
  This demonstrates real copper editing; it is not claimed to shorten the net.
- The opt-in sample reference acceptance independently checked the proposed
  canonical copper, real fill, four mounting exclusions and zero native findings
  before writing both exact-source references. `npm run samples` then passed
  **four tests** and regenerated the shipped package. H1 now opens with **129
  segments, one via, eight locked placements, both real pours, four keepouts,
  29 class assignments, current fill and zero opens**.
- Actual canvas interactions on private data committed via Drag and track Slide,
  producing 128 then 129 segments, current fill and zero opens. Two UI Undo
  clicks restored the original exact physical hash:
  [via](2026-11-15-pcb-ui-via-drag.json),
  [slide](2026-11-15-pcb-ui-track-slide.json),
  [Undo](2026-11-15-pcb-ui-copper-undo.json).
  Pointer coordinates reflect actual screen/grid selection; the UI test was not
  substituted for the separate exact-coordinate native sample proof.
- An attempted via move onto a foreign GND pad was rejected. Finish stayed
  disabled and the failure remained visible while the pointer stayed still;
  the stored geometry hash remained unchanged. A real pointer drag corrected
  that same session to Clear. Cancel then restored the untouched saved design:
  [blocked](2026-11-15-pcb-ui-blocked.json),
  [blocked screenshot](2026-11-15-pcb-ui-collision-blocked-light.jpg),
  [corrected preview](2026-11-15-pcb-ui-collision-corrected-light.jpg),
  [cancelled snapshot](2026-11-15-pcb-ui-cancel-restored.json).
  The renderer holds the actual UI cursor after Begin/rejected Finish, so an
  off-grid source or exact pad anchor cannot replay a spurious unchanged move.
- The current live H1 (`9xdlfz2qpw9g`) received the same two actual native edits
  under exact-source guards, preserving placements, pads, configuration, zones
  and keepouts. No project or workspace was replaced. Native item ordering and
  regenerated IDs differ between processes, so the independent final comparison
  checks physical copper sets and then runs a fresh native DRC. Result: **129
  segments, one via at (53.75,20.59), current fill, zero opens and zero native
  findings**. [Live result](2026-11-15-pcb-drag-live-update.json).
- Read-only live MCP smoke passed with **183 tools and 477 parts**. The owner's
  Robot workspace remains open and rendering:
  [live capture](2026-11-15-pcb-drag-live-health.jpg). Its existing load-time
  `physics.falls` diagnostic remains; that separate robot-pose issue was not
  hidden or changed by PCB work. PCB checks are independently clean.

![Final Board Setup in light mode](2026-11-15-setup-v2-via-light.jpg)

## Boundaries

Display units do not alter physical units, fabrication ratings or native report
semantics. The via and stack drawings explain saved geometry; they are not new
manufacturing kernels. Actual routing/editing and final geometry checks use the
verified local KiCad tools. Those tools remain optional local dependencies. A
software-clean sample has not thereby been manufactured or qualified on hardware.
Free-angle track Drag uses native Highlight collision checking; use Slide for
connected segment shoving. Vias support Drag only. Native diagnostic prose and
explicit engineering/export units retain their original semantics.

Caption handling follows Electron's actual Window Controls Overlay environment
variables: [official title-bar documentation](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar).
The native algorithms are the pinned upstream
[KiCad DRAGGER](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router/pns_dragger.cpp).
