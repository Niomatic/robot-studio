# Schematic readability correction

The owner rejected the previous schematic's visual language and unreadable default
scale. `docs/schematic-mockup-v3.html` was rendered and reviewed in light and dark
before editing the existing renderer. The attached Altium-style image was used only
as a visual reference. The mockup's regulator circuit is explicitly illustrative.

## Implemented

- Plain engineering bodies, external ref/value/role labels, real logical pin IDs,
  standard vertical R/C, polarity and concise technology/rating captions.
- One fixed pin layout shared with native KiCad; connected-only mode filters visible
  pins without moving their anchors. Native repeated 5V/GND labels retain distinct pins.
- Semantic power and signal-ground marks preserve exact net names. No PWR_FLAG added.
- Orthogonal local signal paths, true branch junctions, annotation avoidance and
  explicit named-label fallback. Physical connectivity remains the shared global graph.
- Readable initial scale, optional board details, component location, explicit Fit,
  100% and zoom controls. Agent placement uses the same command as UI dragging.
- Stable selection identity prevents a project broadcast from jumping the camera
  after dragging. Coordinates reject non-finite values, including rounding overflow.

## Verification

Source: shared live checkout, preserving the external UI agent's outline/Add/Controls
and cable work. Backend mutations for testing used only `.tools/verification/` data
on ports 7831 and 7832. UI: existing Vite 5173, background in-app browser; no native
desktop input. Port 7832 loaded a read-only initial WebSocket snapshot of the owner's
actual saved H1 before testing Tidy on that copy.

- `npm run typecheck`: pass.
- Complete headless suite: 47 files, 258 passed, 1 optional skip. Subsequent camera,
  coordinate and routing fixes also passed their targeted regression runs.
- Native KiCad: all 30 fresh H1 named-net endpoint sets match, including duplicate
  display-name pins; library pin retention and relative symbol geometry checked.
- Browser: real catalog RC/module fixture in both themes; C2 drag changed sheet
  coordinates from (0,400) to (40,420), physical position stayed (-20,0,3), camera
  stayed `translate(501,-171) scale(1)` after the server broadcast, Undo restored
  (0,400). Locating C2 raised the view to readable 100% and cleared the inspector.
- Copied actual H1: connected-only U1 has 9 visible pins, All pins has 30; all nine
  original anchor coordinates remain identical. Tidy was inspected on that copy.
- Final targeted regressions: 23/23 pass across coordinate/camera/model/routing tests.
- Final production build passed in `.worktrees/verification-build/out/`, separate
  from live out; the copied camera, routing, command and native adapter hashes match.
- The actual UI Export KiCad button wrote the seven-part fixture. Official KiCad CLI
  read that file and returned exactly +5V(2), FILTER_OUT(4), GND(7), VIN(3) endpoints;
  native output is `schematic-v3-ui-export.net`.
- The library search for capacitor returned exactly ceramic, aluminum electrolytic
  and tantalum variants with actual vector previews.

## Intentional live drawing cleanup

After isolated verification, one ordinary `tidy_schematic` command cleaned up PCB1's
display coordinates on the live H1. This was the requested visual cleanup, not a
test fixture mutation. A timestamped recovery copy was written first. The live robot
had grown to 451 parts through concurrent wiring work; that work was preserved.
`schematic-v3-live-cleanup.json` records the backup, 23 changed symbol positions and
available Undo. An exact comparison excluding drawing coordinates and the ordinary
`updatedAt` save timestamp confirms all electrical, PCB, firmware, mechanical and
cable data remained identical. No UI-state command was issued to the owner's app.

The preservation script initially treated the normal `updatedAt` change as a failed
comparison; its read-only audit corrected that metadata exclusion and passed. The
Tidy command was not retried. Final read-only live MCP smoke passed: 111 tools and
451 parts. No commit or push was made.

Images: `schematic-v3-mockup-light.png`, `schematic-v3-mockup-dark.png`,
`schematic-v3-components-light.png`, `schematic-v3-components-dark.png`,
`schematic-v3-h1-light.png` in this folder.

The saved H1 contains bought modules and no discrete R/C instances. The isolated
seven-part fixture demonstrates the actual library without inventing parts inside
the owner's modules. Its external power source is deliberately not modelled; it is
a visual test, not a fabrication-reviewed design. The copied owner's existing PCB
and mechanical diagnostics remain outside this visual correction's acceptance.
