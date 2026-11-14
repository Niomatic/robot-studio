# Foundation integration evidence — 2026-11-14

Baseline: `62211b3` (accepted UI redesign). Changes remain uncommitted for owner
review. The owner's saved Hexapod H1 was not edited by these checks.

The build snapshot is preserved in `.worktrees/verification-build`. Concurrent
motion work later appeared in `core/drive.ts`, `core/mjcf.ts`, `core/protocol.ts`,
`server/sim/` and the hexapod test. A0 did not edit or overwrite that work; those
later changes are not covered by this snapshot's full-suite/build claim. A final
typecheck including the concurrent work passed.

## Passed

- `npm run typecheck`.
- Full headless `npm test`: **34 files, 189 passed, 1 skipped**. The skip is the
  opt-in actual installed-Arduino compilation-context test, not a simulated pass.
- Production `npm run build` in `.worktrees/verification-build`; the live `out/`
  and Vite port were not used for the production build. Main, CAD/EDA workers and
  renderer built successfully. Existing missing-preload and large editor bundle
  warnings remain.
- Read-only `node scripts/mcp-smoke.mjs` on port 7801: 97 tools, saved H1 with 428
  parts, catalog queries, invalid-module handling and templates passed.
- `npm run sandbox:web`: real Node backend, separate project data and port 7831,
  CAD/EDA workers, no Electron window. Actual OCCT distance on disposable parts:
  19.142079456380433 mm, closest world points, `stale: false`, no mutation.
- Hidden browser: catalog bearing outer face measured Ø22 × 7 mm; custom plate
  planar face 740 mm² at local Z=2.5 mm; creation of `face1` mounting point through
  the command layer. Dark and light themes inspected.
- Hidden browser: real clangd member completion (`walkingSpeed`), F12 navigation
  to `robot.h`, and diagnostics on unchanged `main.ino` after an MCP header edit.
  Restoring the header removed the error without editing the main file.
- Native language regressions: two open translation units across five rapid
  equal-length header edits, main `.ino` rename, unsaved source overlays without
  project writes, actual compiler-flag changes, cancellation, process failure and
  diagnostics clearing. Header changes reopen translation units; compiler-context
  changes restart clangd. Board flags have bounded freshness and a context hash.
- Native KiCad 10.0.8 small fixture and freshly generated H1: exact endpoint
  equality for all 30 nets. 7 Gerbers, 1 drill file and carrier BOM generated.
  Routing reserves 0.005 mm before rounding while manufacturing rules stay the
  same. H1 has zero native clearance violations and zero unrouted connections.
- PlaneGCS WASM and Ondsel native/Electron spike fixtures passed independently;
  these are readiness evidence, not implemented sketch/closed-loop features.

Native KiCad source evidence is preserved in [kicad-h1.json](kicad-h1.json).
That fresh H1 still has **116 ERC findings and 6 library findings**; fabrication
is correctly `ok: false`. No hardware upload or manufacturing approval occurred.

## Verification artifacts

- [Custom face, dark](web-cad-custom-dark.png), [custom face, light](web-cad-custom-light.png),
  [catalog face, light](web-cad-catalog-light.png).
- [C++ completion](web-code-completion.png), [definition](web-code-definition.png),
  [header-change diagnostic](web-code-diagnostics.png).

Browser checks after owner brief 46 used a hidden in-app browser and separate
Node sandbox. They did not inject mouse/keyboard events into desktop windows.

## Local tools and reproduction

Tools are local verification installations under ignored `.tools/`, not bundled
distribution assets. Code locates them through its provider interfaces.

| Tool | Pin | Official download SHA-256 |
| --- | --- | --- |
| KiCad | 10.0.8 Windows x86-64 installer; Authenticode valid, KiCad Services Corporation | `5652b9ed52fca4aa63ec2ec61c8bfd4fab4f6a2fbfdb441def2972b0e9b2dfc7` |
| clangd | 23.1.0 Windows release | `23412a240756a162e7b98a282f36aa2a23a88db5ce16a0cbc4fef7253768c810` |

`npm run dev` serves the live renderer. In another terminal, `npm run sandbox:web`
prints a separate web URL and MCP endpoint, creating fresh disposable data.
Restart that command after backend edits; frontend edits hot-reload. An explicit
`ROBOT_STUDIO_DATA_DIR` can resume a named test fixture. Never point mutating tests
at the owner's data or port 7801. Native executable/library notices must accompany
any future distribution; the PlaneGCS packaging/provenance gate is documented in
`spikes/constraints/README.md`.

## Still open

- The full mechanical gate: edge picking, editable constrained sketches,
  arbitrary picked-face sketch frames, portable imported assets, CAD mass/inertia
  handoff to dynamic simulation, and general closed-loop assembly integration.
- Geometry recovery after a transient cache/mesh failure requires reconnection;
  regeneration after manually deleting an evicted snapshot's mesh cache remains
  a follow-up recovery case. Normal snapshot, stale identity and Undo guards pass.
- Real installed-board headers/Arduino preprocessing and external toolchain-header
  navigation; generic C++ mode explicitly warns when board context is unavailable.
- Native KiCad editor inspection, fabrication review, real component footprints,
  connectors/passives, multi-board ownership and supported import remain separate
  tickets. Native CLI validity alone does not certify the robot as buildable.
- Executable motion flows, deeper simulation and serial monitoring remain planned.
- Clean-machine installer/licence packaging and physical hardware validation.
