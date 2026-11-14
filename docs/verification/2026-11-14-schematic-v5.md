# System Overview and one actuator canvas — 2026-11-14

Owner briefs 66–68 refine the accepted multi-board/sheet work recorded in
`2026-11-14-schematic-v4.md`. The attached old overview is a visual reference,
not engineering data. The code-native `docs/schematic-overview-mockup-v5.html`
was rendered in light/dark and inspected before renderer implementation.

## Result

- Hardware silhouettes replace plain overview boxes: boards, batteries, servo,
  stepper, DC and brushless motors. Built-in art is local SVG; no extra runtime
  dependency, network image or downloaded artwork is needed.
- Curved, thicker bundles distinguish power, ground and signals using actual pin
  kinds. Bundles retain complete endpoint-group sets and every original net/pin.
  Clicking the 18-signal H1 bundle showed 18 distinct nets and 36 actual endpoints;
  selecting L1_COXA opened DRV1.PWM0 and M1.SIG in NetInspector.
- Each physical board remains a separate node. The two-board test includes a real,
  unwired Sensor interface board; the overview invents no connection to it.
  A compact secondary-board layout avoids shrinking the whole system to tiny text.
  Opening scale stays readable; explicit Fit can frame a larger diagram.
- All 18 H1 actuators are direct rows under Actuators, with device-specific avatars.
  There is no All actuators row or mechanical assembly page tree. M1 → M18 changed
  the camera from `translate(376,85) scale(1)` to `translate(-24,-2043) scale(1)`;
  both states retained 18 symbol instances and one Actuators tab. The mechanical
  assemblies and physical part poses remain unchanged.
- Shared appearance resolution supplies typed defaults and overrides to the UI and
  MCP. Homogeneous motors show their actual motor family; a singleton battery uses
  that part's avatar beneath explicit group overrides.
- Customize avatar offers a visual icon gallery, accent colors and a local photo.
  Board, electrical-part and group overrides live in the project and support
  undo/redo, save/reopen, inheritance and explicit suppression of a group photo.
  Purchased module internals stay predefined.
- `get_schematic_appearance` returns compact inheritance/resolution metadata;
  embedded image data requires an explicit request. `set_schematic_appearance`
  dispatches the same `schematic.appearance.set` command as the dialog.

## Actual browser verification

The hidden browser used `http://localhost:5173/?port=7831`, the normal Vite renderer
and an isolated Node backend with data in `.tools/verification/schematic-v4-data`.
No native desktop input was used. The owner could continue working. Tests did not
mutate the owner's port-7801 project. The isolated backend was stopped afterward.

The real Choose image control imported a 1280×720 PNG. The decoded preview was
512×288; the saved portable WebP was 12,684 bytes. While that dialog was open, MCP
changed the board icon to sensor. Saving the photo/accent retained that concurrent
icon and all 30 nets plus primary PCB copper exactly. Only the disposable board's
test override was reset afterward. See `schematic-v5-avatar-result.json`.

The actual gallery selected the stepper and battery previews. Group customization
opened from the diagram, and Cancel restored keyboard focus to the SVG Customize
button. Delete/Escape isolation and visible modal footers carry forward from v4.
Final 1280×720 screenshots were inspected after correcting the dock CSS override,
an overlapping duplicate caption and a module ground-curve/caption crossing.

The private older H1 fixture reports five physical-wire diagnostics under the
parallel executor's newer wire analyzer. This is separate from overview appearance;
this work neither hides those issues nor certifies the hardware design.

## Evidence and acceptance

- `schematic-v5-mockup-light.png`, `schematic-v5-mockup-customize-dark.png`: mockup first.
- `schematic-v5-overview-light.png`, `schematic-v5-overview-dark.png`: actual final
  two-board overview, curved bundles and recognizable hardware in both themes.
- `schematic-v5-customize-dark.png`: actual final hardware gallery, including the
  distinct brushless bell, stepper and servo silhouettes.
- `schematic-v5-actuators-dark.png`: flat actuator list and shared real schematic.
- Complete pre-polish isolated suite: **70 files, 384 passed, 1 optional skipped**.
  Manifest SHA256 `7A15849C39C08C275BD6F242DAA1EB6C56C7DD2E5FB758F5F4CF5345B78F587C`.
- Final presentation/default-resolver delta: **111 tests in 15 files passed**;
  final typecheck and production build passed. Includes all wiring UI/layout/nav,
  appearance/MCP and existing wire/routes/clash/physics regressions.
- Final 403-source-file snapshot matched root with zero drift or extra files:
  SHA256 `CF3923ED1C5B1DFBE1424D92F884AD08D1E2422469DB5B17F1B61145D74FA78D`.
  Build/test ran in `.worktrees/verification-build`, never in live `out/`.
  Archived results: `schematic-v5-qa-full-baseline.json`,
  `schematic-v5-qa-final.json`, `schematic-v5-qa-manifest.json` and both QA logs.
- Final read-only live smoke passed: port 7801, 123 tools, Hexapod H1, 451 parts.
  The live appearance API independently resolved the Actuators group to servo,
  matching the UI. See `schematic-v5-live-readonly.json`.

Both independent provider/renderer reviews found no must-fix semantic or concurrency
issue. No source changes followed final acceptance. No commit or push was requested
by this chat. Native circuitry/import/fabrication limits remain those recorded in v4.
