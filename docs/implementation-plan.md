# Robot Studio Implementation Plan

Date: 2026-11-14. This plan assigns implementation work to eight agent roles, A0 to A7. Each role owns a complete capability through domain logic, commands, MCP, its local UI and tests. A0 applies changes to shared contracts and registries. The maximum working group is A0 plus three implementation agents; roles run in the waves below when fewer agents are available.

The first release gate is mechanical CAD. Preserve the running Windows app, existing projects and working OCCT, MuJoCo, Monaco, Arduino CLI and tscircuit integrations throughout. `AGENTS.md` remains the source of product requirements; this file defines execution, ownership and acceptance for that brief.

## Assignment and current work

### Tripod T2, independent Gen 2 sample (briefs 145–147, 2026-11-15)

| Executor | Exclusive scope | Dependencies | Completion criteria |
| --- | --- | --- | --- |
| T2 integrator | `samples/tripod` builder/mechanics/tests, additive brief/plan/status entries | Existing command, OCCT, joint and sample-package APIs | Separate discoverable sample; H1 preserved; connected 9-DoF mechanism, actual clearance/travel/export checks and background visual inspection |
| T2 parts | New `src/core/samples/tripod/{dims,parts}.ts` | Frozen H1 leg interfaces; three hips on a 75 mm radius | Scalloped chassis, service-fastened segmented dome, toleranced printable solids; no body/leg interference |
| T2 catalog | `scripts/samples.mjs`, new `src/server/samples/tripodCatalog.test.ts` | `TRIPOD`, `tripodModules`, `buildTripod` exports | Targeted regeneration, both samples listed/opened as independent copies; deterministic package round trip |
| T2 engineering | `docs/tripod-t2-engineering.md`, new `src/core/samples/tripod/accessories.ts` | Manufacturer sources; chassis interfaces | Honest load/stability assessment, attached battery cradle, explicit unresolved hardware release gates |

T2 is a mechanical engineering sample first. Its three point feet cannot support a static
one-leg swing: do not copy H1's six-leg walking controller or advertise walking as verified.
The source photograph's approximate dimensions and alternative actuators are reference art.
No executor changes the concurrent PCB/Parts UI work or the owner's open project.

Reference-detail revision (brief 147): T2 parts owns `tripod/head`, `parts.ts`, `dims.ts`
and the reference map; T2 engineering owns new leg fairings, electronics decks and
their assembly contracts; T2 catalog owns new sourced electrical/lighting modules,
the harness and their tests. The integrator owns assembly, behaviour/firmware,
emissive display support, package regeneration and whole-robot verification. The
acceptance gate is the actual assembled reference silhouette plus exact clearance,
single-solid manufacturing parts and motion/firmware consistency; decorative detail
never substitutes for a physical mounting or an electrical connection.

Integration handoff: T2 engineering owns the final harness routing corrections and
production WireService checks at neutral and supported-pose extremes. T2 catalog
owns the generated-firmware native parser tests and compile-only ESP32 verification.
The integrator alone changes the shared display-material schema and renderer maps,
assembles the providers and regenerates T2; the owner's live project is read-only
throughout acceptance checks.

### Native Drag/Slide and Board Setup v2 (briefs 130–132, 2026-11-15)

| Executor | Exclusive scope | Dependencies | Completion criteria |
| --- | --- | --- | --- |
| A0 root | Renderer native-drag integration, canvas interaction/status, caption-safe PCB modal, sample/live deployment, integration docs and acceptance | Native mode/anchor contract; unit helpers; visually inspected mockup | Real preview/Finish/Cancel and Undo through UI/MCP; no lost connections or illegal committed copper; canonical geometry unchanged by units; native caption area protected; live healthy |
| pcb_core_audit | `native/pns`, `third_party/kicad-pns`, `server/pns`, native route types and MCP native schemas | Pinned KiCad 10.0.8 DRAGGER; existing candidate/source/final gates | Actual KiCad drag/slide, deterministic tests with vias/shove/classes/regions, safe failure recovery and verified managed runtime |
| pcb_route_geometry | Core unit preference/configuration/validation, shared conversion helpers, non-dialog PCB numeric UI except A0 canvas files | Canonical mm/nm remains engineering truth | mm/mil/in entry and display agree, preferences persist per board with MCP/Undo, unit changes preserve physical caches, meaningful conversion tests |
| pcb_route_checks | `docs/pcb-board-setup-mockup-v2.html`, Board Setup dialogs except `PcbModal.tsx`, configuration drafts | Mockup inspected before renderer edits; shared unit helpers; `--pcb-caption-height` safe-area contract | Actual draft-driven perspective via and stackup leaders, one board unit selector, six stable responsive pages in both themes |

Shared files are coordinated before edits. Other agents' UI/Code/Parts work remains
untouched. Acceptance used private project data and a hidden browser; the owner's
open project was not replaced. Status: **Integrated**. Actual H1 Drag/Slide,
unit-preserving geometry, native caption bounds, responsive dialogs, Undo/recovery,
full tests and live update passed; see
`docs/verification/2026-11-15-pcb-drag-units.md`.

The owner assigned this chat to A0 and authorized execution on 2026-11-14. A0 has dispatched the worker scopes below. An external AI agent is actively modernizing the UI; it retains the renderer/shell/controls changes already in progress. A0 integrates backend capabilities and supplies UI handoffs rather than replacing that work. An existing executor may fill several roles sequentially; a new assignment never overwrites work already in progress.

Execution baseline is pushed commit `62211b3`, which includes the accepted second UI redesign and its model/controls changes. The UI agent's handoff below is complete. UI1 and the shared-shell part of UI2 are delivered; preserve that implementation. Current uncommitted changes are tracked by the execution claims below, rather than assuming the older planning-time tree is still current.

| Role | Assigned responsibility | First ticket | Start condition |
| --- | --- | --- | --- |
| A0 | Architecture, shared contracts and integration | INT1 | Establish current work ownership and baseline |
| A1 | Exact CAD, topology and manufacturing geometry | CAD1 | INT1 and geometry contract |
| A2 | Sketch authoring and mechanical constraints | CON1 | INT1; constraint spikes may start independently |
| A3 | Motion, physics and controls flows | SIM1 | Mechanical gate for feature implementation |
| A4 | Schematic, multiple PCBs, KiCad and electrical simulation | EDA1 | Mechanical gate and board contract |
| A5 | Code editor, toolchains and generated firmware | CODE1 | Mechanical gate and controller contract |
| A6 | UI shell, themes and progressive details | UI1 | Existing UI work handed over; common UI contract |
| A7 | Reference robot, integration verification and release | QA1 | Baseline first; verification at every gate |

Track each active ticket here rather than editing one another's status notes. A0 is the only writer of this table. Split a role's delivery into the tickets specified below.

| Ticket | Executor or chat | State | Files claimed | Depends on | Evidence or handoff |
| --- | --- | --- | --- | --- | --- |
| INT1 | A0 root in this chat | Claimed | Plan, guideline, backend composition and shared registrations | None | Initial typecheck passed; actual desktop captured and inspected |
| CAD2 kernel and query | A1 mechanical_cores plus A0 integration | Integrated | kernel/, core/clearance.ts, ClearanceService and clearance MCP/WS | INT1 distance contract accepted | 40 kernel/core tests and 3 service tests; live U1/U2 distance 23.8 mm, no project mutation |
| CAD1 provider | A1 mechanical_cores; A0 integration | Integrated | Kernel snapshot, SolidService, geometry cache and local face picking | CAD2 | Exact shared mesh/topology identity and feature binding; catalog/custom surfaces and custom mounting point verified in background web UI, both themes. Edge picking remains open. |
| CON1 | A2 eda_cores | Integrated | spikes/constraints/ only | INT1 | Separate Ondsel native/Electron and PlaneGCS WASM Node/Electron fixtures pass; product integration remains CON2/CON3b. |
| EDA2 backend | A4 architecture_read in .worktrees/a4-kicad; A0 integration | Integrated | New server/kicad/ and mcp/kicadTools.ts | Owner's parallel-core instruction | 16 tests; live H1 schematic exported; native verification follows approved install |
| EDA2 native | A4 architecture_read; A0 integration | Integrated | Native KiCad tests, source mapping and EDA routing margin | Owner-approved KiCad installation | Official 10.0.8 installed; 24 dedicated tests passed. H1: 30 native nets exact, 0 clearance violations, 116 ERC and 6 library findings. Gerber/drill/BOM generated; fabrication remains uncertified. |
| CODE1 transport | A1 mechanical_cores in .worktrees/a5-clangd | Integrated | ClangdClient.ts and its tests | Pinned clangd and vscode-jsonrpc | 6 tests including actual completion, definition and diagnostics |
| CODE1 workspace | A2 eda_cores; A4 cache review; A0 integration | Integrated | ClangdLocator, LanguageWorkspace, CompilationDatabase and tests | Transport handoff | Stable per-controller context, bounded cache freshness and compiler identity; explicit board/generic modes. Actual installed-board compilation data gate remains open. |
| CODE1 service | A0 root; A2 native-language regression fixes | Integrated | LanguageService, MCP/WS registration and functional editor hooks | Workspace handoff | Native 2-TU rapid header edits, compiler-flag changes, diagnostics and definitions pass. Completion/F12/header-change diagnostics verified in background browser. External headers remain read-only references, not openable files. Actual-board gate stays open. |
| QA web host | A0 root | Integrated | scripts/web-sandbox.mjs, server/web.ts, README | Owner brief 46 | Node-only isolated backend, real CAD/EDA workers and MCP; background browser needs no desktop input. Production build runs in .worktrees/verification-build, away from live out/. |
| UI1 and UI2 shell | External UI agent | Integrated | Committed at 62211b3 | Owner's accepted mockup | UI handoff complete; remaining polish stays a separate ticket |
| QA1 | A0 until A7 slot is free | Integrated | Baseline evidence and read-only checks | INT1 | 106 tests pass with private loopback access; real desktop captured and inspected |
| QA current wave | A0 root | Integrated | docs/verification/ and isolated build checkout | Current CAD/EDA/code handoffs | Full suite 189 passed, 1 optional Arduino-context skip; typecheck, isolated production build and live read-only MCP smoke pass. Background web CAD/code checks inspected; detailed limits recorded in verification report. |
| SIM concurrent work | External executor, identity not confirmed | Handoff required | Observed: core/drive.ts, core/mjcf.ts, core/protocol.ts, server/sim/, samples/hexapod.test.ts | Separate motion handoff | Appeared after the verification-build snapshot; preserved untouched by A0. Latest combined typecheck passes; separate full-suite/build evidence is required for this later work. |
| EDA1 multi-board | A4 architecture_read | Integrated | core/boards.ts, commands/boards.ts, PCB/part/net cleanup and additive schema/normalizer/registry lines | Owner briefs 49–51 | Independent copper, legacy migration, save/reopen/undo, cleanup and reserved-ID tests pass; first layout remains canonical at project.pcb. |
| EDA3 library | A2 eda_cores; A0 registration/search review | Integrated | core/symbols.ts, catalog/passives.ts, wiring/SymbolGraphic.tsx, source notices/tests | Compact typed symbol contract | Eight sourced THT variants, compact standard SVG, real values/polarity and exact native KiCad endpoints; licence retained. Footprints still require review. |
| UI schematic | A1 mechanical_cores; A0 browser acceptance | Integrated | features/wiring/, core/schematic.ts, docs/schematic-mockup.html | Board and symbol contracts | Mockup inspected first, then actual overview/sheets, create/place/move/undo/connect, stale-board recovery, standard palette and both themes verified in hidden web UI. |
| EDA integration | A0 root; A4 asynchronous check review | Integrated | Board/KiCad services, diagnostics, MCP/WS, PCB board selector, shared UI board state | EDA1/EDA3 handoffs | Board-specific route/check/export and source/stale handling pass. Actual UI PCB route kept primary board untouched; native UI schematic export endpoints exact. Full suite 237 pass/1 opt-in skip plus final targeted fixes; isolated build/typecheck/live smoke pass. Details: docs/verification/2026-11-14-schematic.md. |

States: Waiting, Ready, Handoff required, Claimed, Review, Integrated, Deferred, Needs input. An unmet engineering acceptance gate remains open even when its investigation is complete.

### Schematic readability correction (owner briefs 59–60)

The previous schematic UI acceptance did not meet the owner's visual standard. Reopen
that visual gate. First inspect `docs/schematic-mockup-v3.html`, then implement it.
The attached image is a visual reference, not circuit data. The saved H1 contains
whole modules and no discrete resistor/capacitor instances; do not fill it with
fictional circuitry. Its current default fit makes 11-unit labels about 4 screen pixels.

| Executor | Exclusive scope | Dependencies | Completion criteria |
| --- | --- | --- | --- |
| A1 mechanical_cores | New v3 mockup first; then `wiring/SymbolBox.tsx`, `wiring/wiring.css` after A0 review | Reference image, existing symbol data; A0 theme tokens | Plain engineering bodies, external refs/values, clear pin identity and standard symbols; visually inspected light/dark mockup before renderer edits |
| A2 eda_cores | Read-only symbol/native audit first; subsequent `core/symbols.ts`, `core/schematic.ts`, native schematic adapter and their tests only after A0 review | Frozen pin/anchor contract; no invented physical pin numbers | Standard symbols have shared UI/native anchors and correct polarity; hidden generic pins keep fixed positions; native endpoint regression passes |
| A4 architecture_read | Read-only saved H1 audit first; subsequent `wiring/wiringModel.ts`, `wiring/NetLines.tsx` and their tests after review | A2 side/anchor contract; mockup | Conventional supply/ground glyphs, orderly orthogonal signals, explicit off-sheet labels and electrically correct junctions; meaningful routing tests |
| A0 | Guideline/plan, theme tokens, `WiringView.tsx`, `SchematicSheet.tsx`, `SheetNavigator.tsx`, view helpers, isolated fixtures/build/review | Mockup first, provider changes before callers | Readable opening scale, optional details, component navigation/zoom, actual H1 and passive sheet inspected in hidden browser; typecheck/tests/isolated build/live read-only health |

This wave is a temporary exclusive handoff in the shared live checkout. Only A0
changes shared registrations or starts verification servers. No worker edits the
external UI agent's outline, Add dialog, inspector, Controls or simulation files.

Accepted on 2026-11-14: the v3 mockup was inspected first, then the actual component
sheet in both themes and the copied saved H1. The camera/drag, fixed anchors, symbol
identity, annotation routing and MCP-coordinate gates passed. Complete headless run:
258 passed/1 optional skip; final targeted regressions: 23 passed; typecheck and
isolated production build passed. Native H1 has all 30 nets intact; UI-generated RC
export was read by native KiCad. A single intentional live drawing cleanup was backed
up, retained Undo and preserved the concurrently expanded 451-part project exactly
outside sheet coordinates/save time. Details: `docs/verification/2026-11-14-schematic-v3.md`.

### Robot-specific schematic organisation (owner briefs 61–65)

This wave builds the reviewed `docs/schematic-mockup-v4.html`. A control board owns
several drawing sheets sharing its PCB; Actuators, Batteries and purchased Modules
use dedicated views. Electrical inventory roles are separate from mechanical groups.

| Executor | Exclusive files | Dependencies | Completion criteria |
| --- | --- | --- | --- |
| A4 architecture_read | `core/schematicSheets.ts`, its commands/tests, additive sheet retention in `boards.ts`, board/page assignment in `commands/boards.ts`, page tidy in `commands/nets.ts`, `mcp/schematicTools.ts` | A0 additive schema/registration | Legacy SCH1, create/rename/delete/move/undo/reopen; page-only moves preserve copper/nets/3D; six MCP tools and regressions |
| A2 eda_cores | `core/deviceSymbols.ts`, symbol/layout provider and circle support, `SymbolBox/Graphic` device branch, native KiCad adapter/service/tests, source notice, battery metadata line | Typed electrical roles and sheet providers; existing pinned EDA core | Recognisable motor/battery glyphs with every real pin; real hierarchy files and exact native cross-page endpoints; no invented module internals |
| A1 mechanical_cores | v4 mockup first, wiring tree/tabs/overview, Add/Manage/Connect dialogs, scoped hierarchy styles; remove superseded inline flows | Reviewed mockup and A0 UI-state/scope API | Four standard groups, nested board pages + bottom tabs, assembly grouping, proper dialogs with keyboard isolation, both themes and no Off-board wording |
| A0 | Guideline/plan, `types/project/commands` registrations, `electricalRole/schematicView` helpers, part.add and MCP parity, UI/backend state, `SchematicSheet/schematicScope`, narrow inspector context fix, generated sample pages and verification | Providers before callers; every worker handoff reviewed | New UI works in isolated web data, saved projects remain compatible, live app healthy; no owner project mutations for tests, production build outside live out |

The external UI/wiring/physics executor retains its files. A0's one-line PartCard
context adjustment only suppresses 3D movement guidance while in Schematic. No
outline, Add-to-robot, Controls, cable routing or simulation changes belong to this wave.

### System Overview visual refinement and one actuator canvas (briefs 66–68)

The owner rejected the plain-box overview in the v4 screenshot. Preserve the delivered
board/page commands and refine the system visual, hardware identity and navigation.
`docs/schematic-overview-mockup-v5.html` is reviewed before v5 renderer changes.

| Executor | Exclusive files | Dependency | Completion |
| --- | --- | --- | --- |
| A1 mechanical_cores | v5 mockup first; Overview and new visual components/styles; SheetNavigator device rows | A0 mockup review, appearance resolver and bundle contract | Designed hardware avatars, meaningful curved bundles, both themes; flat actuator rows, no All actuators or assembly-page tree |
| A4 architecture_read | New `core/schematicAppearance*.ts`, appearance command/MCP tool and tests | A0 fields/registrations after providers | Typed icon/accent/portable bounded bitmap, inheritance, validation, undo/reopen and MCP parity |
| A2 eda_cores | New `wiring/schematicBundles.ts` and tests; final isolated verification snapshot | Existing canonical ElectricalSystemLink | Bundle complete node sets by actual power/ground/signal kind; retain every original net and endpoint; no invented current or cable counts |
| A0 | Guideline/plan; shared fields/normalization/registries; Customize avatar modal; actuator scope/navigation/focus and targeted regressions | Providers before callers; mockup before renderer changes | All actuators remain on one canvas, row focus only; custom board/group/part visuals persist; hidden web acceptance and isolated build |

Accepted on 2026-11-14 after actual hidden-browser inspection in both themes:
four groups and real multi-page board commands; one flat actuator canvas; designed
hardware avatars, exact-net curved bundles, portable photo/icon/accent customization
and shared MCP parity. Two-board scale, modal footer/focus and concurrent edits were
checked in disposable data. Native H1 and actual UI export retained all 30 net
endpoint sets. Complete isolated baseline: 384 passed/1 optional skip; final delta:
111 passed; final typecheck/build/live read-only smoke passed. Final 403-file snapshot
matches root with no drift. Evidence: `docs/verification/2026-11-14-schematic-v5.md`.

The external wire executor retained its files throughout. Its temporary migration
test/export mismatches were resolved in its scope and the final wire regressions
passed. Verification preserved full-baseline and final-delta manifests separately.
Do not patch unrelated domain semantics from a schematic ticket.

### Draggable Overview, visible routing and generated art (briefs 73–76)

Review `docs/schematic-overview-mockup-v6.html` before v6 renderer integration. Keep
Power, Control and Actuators lanes; custom node positions are drawing metadata.

| Executor | Exclusive scope | Dependencies | Completion |
| --- | --- | --- | --- |
| A4 architecture_read | New overview positions provider/command/MCP/tests | A0 shared schema/registration | Atomic partial moves, reset, Undo/reopen, bounded coordinates, stale project/target and same-node CAS protection; no physical/copper/net changes |
| A2 eda_cores | Overview geometry/layout/routing helpers and regressions | Existing canonical bundles, full square image bounds | Visible exterior docks, captions/image/label keepouts, rounded obstacle-aware paths; honest blocked state; no invented endpoints |
| A1 mechanical_cores | v6 mockup, Overview pointer drag/components/local styles | Mockup review, A4 positions/CAS and A2 geometry | One command on release, cancel/stale guards, click after drag suppressed, Reset and actual routed preview in both themes |
| A0 | Requirements/plan, shared fields/registries, image_gen artwork and HardwareAvatar asset integration; isolated acceptance | Providers before callers, no root production build | Generated portable alpha assets, live-safe integration, hidden web drag/Undo/reopen/CAS tests, source-consistent isolated build/test |

Root generated eight high-detail family illustrations with the built-in image tool.
Runtime WebPs retain transparent alpha and source resolution, totalling about 1.21 MB.
Prompt/source metadata is in `docs/verification/schematic-v6-artwork.json`; original
PNGs remain under `.tools/verification/overview-v6-source`. No external brand/datasheet
identity is claimed for these generic illustrations. Existing custom images take
priority and the old vectors remain an image-failure fallback.

The owner refined v6 annotations during acceptance: use borderless scientific-chart
leader callouts with colored dots and short text. A1 first updates the v6 mockup,
then OverviewBundle/local styles after A0 review. A2 retains invisible measured text
keepouts and verifies every path/leader against them; selection and exact-net details
remain available. This presentation delta is part of v6 acceptance.

Accepted on 2026-11-14: actual hidden-browser drag, corner hit area, click/drag
distinction, Undo/Redo, guarded concurrent edits, save/restart/reopen and reset from
negative coordinates passed without changing engineering data. Borderless leader
callouts were inspected in both themes and selected real nets correctly. Strict
20-position routing regression passed 80/80 bundle results. The immutable isolated
snapshot passed typecheck, production build and consolidated 423 tests with one
optional Arduino skip; all eight generated assets were emitted. Only seven
external mechanical/sample files drifted afterward, preserved outside this ticket;
all v6 files match the verified snapshot. Current-root typecheck/diff check and the
live read-only smoke passed afterward. Evidence:
`docs/verification/2026-11-14-schematic-v6.md`.

The owner subsequently requested professional-core implementation across schematic/PCB/code in parallel with CAD. This releases EDA2 and CODE1 backend work before the mechanical gate while keeping mechanical work first in integration order. Existing UI changes, including controls/flow data, are part of the baseline and are not replaced. All wider role scopes below still require an explicit ticket claim before editing.

A0 has reconciled the UI handoff: workers now use isolated worktrees based on `62211b3`; UI1 and initial UI2 are complete; the current Controls implementation is the starting point for CTRL1. Preserve the public `set_motion_flow` tool and `motion.flow` command. FLOW1 must migrate the current descriptive `Motion.flow` into one executable graph, or derive the descriptive list from that graph; two independently editable flow models are forbidden. Ondsel's successful native fixture is not a passed product/binding gate. No new compiler toolchain was installed for its spike. The owner separately approved and completed the KiCad installation on 2026-11-14. Subsequent verification uses headless tests and `npm run sandbox:web` in a hidden browser, never desktop mouse/keyboard automation (brief 46).

### Professional PCB workspace (brief 77)

This ticket modernises PCB on the installed pinned tscircuit and KiCad cores. It
does not claim Altium feature parity. The canonical board gains actual 2/4/6 copper
layers, generic FR4 stack thickness, per-board routing rules and NPTH mounting
holes. Live 3D is a three.js view of the same pads/copper/holes and available catalog
geometry; vendor assembly accuracy remains explicit. Native KiCad exports add true
stackup, project rules, fabrication layers and STEP/GLB, with source/stale metadata.

| Executor | Exclusive files | Dependencies | Completion |
| --- | --- | --- | --- |
| A0 | AGENTS/plan; new core/pcbConfiguration.ts, core/pcbView.ts, commands/pcbConfiguration.ts and tests; shared types/project/boards/commands/commands/pcb; shared renderer store and server store/http/MCP registrations/pcbTools/windowTools; configuration MCP tools | Provider-first changes, current external UI baseline | Validated partial settings with field-level concurrency checks; persistence/Undo; legal layer changes; command/UI/MCP parity; healthy live renderer; isolated acceptance/build |
| A2 eda_cores | core/pcb.ts, core/boardCircuit.ts, core/boardChecks.ts; server/eda, server/board, server/kicad and their tests; eda/index.mjs exports only | A0 configuration and copper-layer types | Real multilayer circuit/native/Gerber mapping, layer-aware connectivity, NPTH/rules/stack consistency; tested native fabrication and STEP/GLB jobs with stale/cancel support |
| A4 architecture_read | new renderer/features/board/three/** pure projection, scene and tests | A0 configuration, existing catalog mesh builders; full project plus boardId | Actual board-sized interactive 3D, drilled substrate, copper/through vias and layer depth, top/bottom transforms, explicit connector proxies/illustrative seating, demand rendering and disposed GPU resources |
| A1 mechanical_cores | docs/pcb-workspace-mockup-v1.html; after A0 visual review existing renderer/features/board files and new board-only dialogs/navigation/styles except three/** | Mockup first; A0 state/commands; A4 Pcb3D; A2 native jobs | Calm modern 2D/3D workflow in both themes, meaningful layers/setup/manufacture, cancellable gestures, board isolation and no fake functionality |

No global shell, Robot/Controls/Motion files or external mechanical/sample edits
belong to this ticket. The external UI agent's current composition remains the
baseline. Main port 7801 is read-only during testing; mutation acceptance uses a
disposable background web backend. Production build runs only in the isolated
verification checkout, preserving the live out directory.

Temporary handoff: A1 transfers only new board/useBoardJobs.ts, board/boardJobs.ts
and its test, and board/dialogs/ManufactureDialog.tsx to A4 after the 3D provider
freezes. A1 retains their CSS and the final BoardView caller. A0 also owns the
necessary App inspector condition and PCB-modal shortcut guard, plus the narrowly
scoped export attachment endpoint and its realpath-containment helper/tests.
A1 additionally transfers only BoardSheet.tsx to A2 for the multilayer 2D drawing;
A1 owns its final props contract, caller and all CSS.

Accepted on 2026-11-14: mockup reviewed before implementation; actual hidden-browser
2D/3D, board isolation, settings/placement/path Undo, concurrent-agent field
preservation, native DRC/fabrication ZIP download/STEP and stale-download protection
all passed. Native GLB bounds/download were independently checked. Immutable full
QA passed 477 tests with one optional Arduino-context skip; the final five-file
camera/material/visibility delta passed 74 targeted tests, typecheck and another
isolated production build. Main 7801 remained read-only, rendered normally and
retained the other agents' 457-part H1. Private 7841 was stopped after verification.
All ticket scopes are frozen. The verified carrier-board workflow still uses
generic THT footprints/equal-gap FR4 and illustrative catalog seating; native
component models, advanced SMT/pours/impedance authoring and fabrication approval
remain outside this delivery. Evidence: `docs/verification/2026-11-14-pcb-v1.md`.

### Altium-style PCB interaction (brief 100)

This UI wave builds on the already integrated PCB engines. Its reference is Altium's
PCB panel, contextual Properties, active-layer strip and 2D/3D workflow. It does not
add push/shove routing, differential-pair tools or polygon pours. The dependency-free
`docs/pcb-workspace-mockup-v3.html` was rendered and inspected in dark and light before
UI implementation. No project/model data is duplicated by the panels.

| Executor | Exclusive scope | Dependencies | Completion criteria / evidence |
| --- | --- | --- | --- |
| PCB UI root | `BoardView`, `BoardToolbar`, `BoardCanvasTools`, `BoardSheet`, `BoardLayers`, `boardFocus` and tests, `board.css`; additive PCB theme tokens; guideline/plan/evidence | Existing PCB placement/path commands, view contract, mockup, preserved native jobs/3D | Actual net highlighting, physical selection framing, single-layer view, readable pad labels, 2/3 shortcuts, compact tools; visual and interaction acceptance on disposable port 7892 |
| pcb_navigator | `BoardNavigator`, `PartsTray`, new `BoardNets`, `boardNetModel`/test and `pcbNavigator.css` | Board-scoped project/pad/ratsnest data; root callbacks | Searchable Nets/Components/Layers panel, exact logical/physical pad counts and endpoints, keyboard navigation and multi-board isolation; meaningful tests passed |
| pcb_capability_review | `core/pcbView`/test and additive PCB schema in `mcp/windowTools`; then `BoardContext`, `BoardFootprintDetails`, `pcbProperties.css` | Mockup before UI; existing validated footprints/model manifest | `focusedNetId`, `singleLayer`, `showPadLabels` through shared UI/MCP; stale focus recovery and validation; real footprint/model provenance and guarded properties |

All three scopes are integrated. Typecheck, 136 focused board/view regressions, a
full four-worker suite (693 passed / one optional skip), isolated production build
and live read-only MCP smoke passed. Background UI confirmed net search/highlight,
single-layer copper, 2/3 view shortcuts, sourced Properties, numeric placement with
Undo/Redo and reload recovery in both themes. Main 7801 remained read-only; its
window was captured and inspected. See `docs/verification/2026-11-14-pcb-altium-ui.md`.

### Board rendering and material appearance (brief 101)

The owner clarified that the board canvas itself must approach Altium's familiar
2D and realistic 3D appearance. The detailed attached white PCB is a quality reference,
not an instruction to alter H1's circuit or its configured soldermask. The first two
attachment paths were absent; the third image was available. The rendering study
`docs/pcb-rendering-mockup-v4.html` was inspected before implementation.

| Executor | Exclusive scope | Dependency | Acceptance |
| --- | --- | --- | --- |
| Root | Mockup/plan/guideline/evidence; `Pcb3D`, new `BoardStudio`/`studioRig` and test; additive PCB tokens/palette; reference-overlay caller/toggle | Existing board camera, scene bounds and worker scopes | Local studio reflections, bounded soft shadow rig, theme repaint, demand rendering; live window remains healthy |
| pcb_display_2d | `BoardSheet`/test, new `pcbDisplay2d.css` | Mockup and root's display tokens | Conventional layer copper, gold pads/vias, neutral board, crisp holes/labels; geometry and transparent-interior dragging preserved |
| pcb_surface_3d | `BoardContents`, `boardGeometry`/test, new surface material/artwork/overlay helpers and tests | Existing scene geometry and root lighting | Satin mask caps, FR4 cut edges, plated pads vs masked traces, exact hole/copper geometry, cached review marks, X-ray and disposal |
| pcb_components_3d | `PcbModels`, `BoardComponents`, new `pcbModelMaterials`/test | Existing pinned GLBs/manifest and source material metadata | Source-preserving PBR and CAD-face batching, exact bounds/triangles, private GPU ownership; only uniquely matched source envelopes inherit declared substrate color |

Integrated and visually inspected on disposable web port 7892, own data directory
`.tools/web-sandbox/data-uUMfCt`. Source geometry, manufacturing settings, asset files
and other agents' changes remain intact. The actual reference-board drag moved U1
35 → 38.5 mm and Undo restored 35 mm / zero opens. Both themes, 2D/3D, body visibility
and X-ray were checked. Full suite 745 passed / one optional skip; final targeted
rendering delta 122 passed; typecheck, isolated production build and live read-only
MCP smoke passed. Details: `docs/verification/2026-11-14-pcb-rendering-v4.md`.

### Checked interactive PCB routing (brief 105)

The capability audit is `docs/pcb-core-capabilities.md`; the interaction study is
`docs/pcb-routing-mockup-v5.html`. This work exposes checked manual routing on the
installed engines. KiCad CLI and its supported IPC API do not embed its PNS router.

| Executor | Exclusive files | Dependencies | Acceptance |
| --- | --- | --- | --- |
| Root | `pcbView`/tests, `mcp/windowTools`, `BoardView`, `BoardSheet`, routing hooks/draft helpers, guideline/plan/evidence | New geometry providers and checked server contract | 45/90/free route preview, grid/width, existing track/via anchors, layer transitions and Back/Finish/Cancel; shared settings through MCP; actual isolated browser acceptance and healthy live window |
| pcb_route_geometry | New `core/pcbRouteGeometry`, `pcbRouteAnchor` and tests; draft helper tests | Actual board point/layer types | Exact endpoints, alternate elbows, safe nearest-track projection, snap only cursor, degenerate and fractional cases |
| pcb_route_checks | `server/board/routePath`, `BoardService`, request endpoint/MCP PCB schema, EDA interface/sidecar/worker adapter and tests; `DiagnosticsService` and source-generation regression tests | Installed pinned upstream checks; immutable project snapshots | Debounced read-only check and authoritative guarded commit, no new short/clearance/edge/width violations, same-net/layer correctness, stale rejection, atomic Undo; no markers/history from another project or stale library source |
| pcb_core_audit | New capability doc, mockup, `BoardRoutingBar`, `pcbRouting.css` | Official core docs; root view/draft types | Honest engine boundaries; labelled angle/width/grid/via/bend/back/finish controls, rule measurements and engine markers, both themes |

Integrated with actual background browser acceptance on the four-layer fixture and
real H1. Both themes, track/via anchors, blocked rule markers, width/Back, layer
transitions, Finish, atomic Undo/Redo and reduced-canvas layout were inspected.
No user project was replaced. See `docs/verification/2026-11-14-pcb-routing-v5.md`
for exact validation, measured source and remaining native-router limitations.

### Native KiCad Push & Shove (brief 108)

Started 2026-11-15. Live desktop health and served-code freshness were verified
first: Vite 5173, MCP 7801, owner's existing H1 preserved. Native integration is
gated on executing the pinned upstream PNS engine; IPC/CLI and the checked manual
router are not substitutes for it. Interaction study:
`docs/pcb-routing-native-mockup.html`.

| Executor | Exclusive scope | Dependencies | Completion gate |
| --- | --- | --- | --- |
| Root | `server/pns/PnsProcess` and process tests; lifecycle/session and final UI/MCP integration; guideline/plan/evidence | Working native helper and typed candidate validation | Bounded native RPC, source/sequence guards, all displaced copper previewed, atomic checked commit/Undo, clean UI, actual background acceptance and healthy live desktop |
| pcb_core_audit | `.tools/pns-spike/**`; native PNS host/build sources after proof | Official pinned KiCad 10.0.8 source; compiler/dependency provider | Compile and execute actual upstream Shove/Walkaround, preserve engine provenance, prove a foreign-net track moves without breaking its connection; no replacement algorithm |
| pcb_route_checks | New `server/pns/contract`, `snapshot`, `validate` and their tests | Actual board model and native full-candidate protocol | Integer nm, real pad/hole shapes, all local net IDs, strict lineage/net/layer/size bounds, safe conversion and explicit unsupported geometry |
| pcb_route_geometry | Read-only live health; `.tools/pns-deps/**` build dependencies | MSVC/CMake and official pinned dependency distributions | Existing app remains live; local compiler and wx/Boost build inputs verified without global installation or project mutation |

The native compiler/runtime gate passed: the official KiCad 10.0.8 C++ PNS engine
is built from commit `e432beac2668303194ba2040274f9e5efe773fc0`, with reproducible
Windows build sources, verified dependency pins, GPL notices and a hashed managed
runtime. Shove, Walkaround and Highlight are connected to the compact routing UI
and the same five MCP operations. Full candidate copper includes displaced foreign
tracks; previews never edit the project. Finish validates source/identity, rounded
geometry, existing connectivity, local rules and independent native KiCad DRC,
then stores one Undo step. Rejected final checks restore the editable native fork.

Actual process/service tests and isolated browser acceptance cover foreign-net
shove, avoidance, physical endpoints, four-layer through-vias and atomic Undo/Redo.
The existing format/import roadmap in `docs/pcb-kicad-plan.md` remains separate.
Detailed evidence and the explicit single-track/through-via scope are recorded in
`docs/verification/2026-11-15-native-pns.md`; this integration does not expose all
KiCad PCB Editor tools.

### Native differential routing, tuning and placement locks (briefs 111–113)

Integrated and verified 2026-11-15. Actual KiCad differential and single/pair/skew
tuning, persisted placement locks, compact controls and optional settings are in
the running app. Background acceptance preserved the owner's live project; the
mockup preceded implementation. See
[`docs/verification/2026-11-15-native-routing-v2.md`](verification/2026-11-15-native-routing-v2.md)
for native, service, UI, MCP, Undo/Redo and build evidence and explicit host limits.
Interaction study: `docs/pcb-routing-native-v2-mockup.html`.

| Executor | Exclusive scope | Dependencies | Completion gate |
| --- | --- | --- | --- |
| Root | PCB routing UI/hooks, view preferences, MCP window/native tool wiring, integration, guideline/plan/evidence | Native/provider contract and lock command | Minimal default controls; contextual on-demand tabs; actual differential and single/pair/skew tuning visible and usable in both themes; source checks, Undo/MCP parity, healthy current live app |
| pcb_core_audit | `native/pns/**`, `third_party/kicad-pns/**`, native research docs | Pinned KiCad 10.0.8 PNS/meander sources | Real differential router and single-length/pair-length/skew tuning; native measurements; actual helper regressions, reproducible runtime, previous shove/via/checkpoint behavior preserved |
| pcb_route_checks | `server/pns/**` except process/socket/locator; `core/pcbNativeRouting.ts`; coordinated small routing metadata module | Agreed native modes/rules contract | Explicit paired net identities, strict multi-net candidate/source validation, canonical rounded connectivity/native DRC gates and actual service tests for each mode |
| pcb_route_geometry | Canonical placement lock types/normalization/commands/tests; placement MCP tool; `useFootprintDrag`, `BoardContext`, optional Components lock indicator | Existing pose/CAS/history/persistence model | Saved lock/unlock command and Undo; pose/side/rotation cannot change while locked; stale drag/agent operations cannot bypass; compact contextual control and meaningful tests |

No replacement meander geometry, invented differential partners or unverified
length numbers may be shown as KiCad functionality. Extra engineering controls
belong in an on-demand panel, not permanently across the canvas.

### Native copper zones, keepouts and capability coverage (briefs 117–119)

Integrated and verified 2026-11-15. Preserve current desktop, independent boards and concurrent
Code/Project/Schematic work. Mock up before renderer implementation; mutations
for acceptance use a private backend. Source: current shared checkout after native
advanced routing integration. Never build into live `out/` for verification.

| Executor | Exclusive scope | Dependencies | Completion gate |
| --- | --- | --- | --- |
| Root | Command dispatcher/pruning, view preferences/window MCP, zone MCP/WS wiring, existing KiCad/board export/check integration, TS PNS snapshot, sample code/package, capability audit and acceptance | Canonical/provider contracts below | Real native fill reaches connectivity, DRC, 2D/3D and fabrication; meaningful H1 pours/keepout ship in sample and appear live; precise primary-source capability matrix and next implementation steps |
| pcb_core_audit | New `server/zones/**`; native PNS host extensions and tests; `docs/pcb-zone-native-research.md` | Canonical polygon/zone/keepout types; installed pinned KiCad | Actual KiCad fill produces contours/holes, thermal relief and isolation; actual keepout/PNS obstacle behavior; bounded private processes and native regression evidence |
| pcb_route_geometry | New canonical zone/geometry/command modules and tests, narrow zone fields/normalization in types/boards/project, `core/pcb.ts` fresh-zone connectivity | Agreed board-local zone and fill contract | Valid polygon outlines/holes/settings, atomic CAS/Undo/persistence, fresh-source recognition, correct connected copper islands; invalid/stale fill never becomes copper |
| pcb_route_checks | Zone UI mockup, board renderer zone hooks/panel/tools, 2D/3D artwork and feature-local CSS/tests | Canonical types; fill WS; root view fields | Minimal Add → Copper pour/Keepout flow, optional one-at-a-time detail panel, draw/edit/remove/refill and clear stale state; usable in both themes without crowded toolbars |

Saved zones use explicit net/layer identities; keepouts use explicit enabled layers
and tracks/vias/pads/pours prohibitions. A native fill is derived from an exact
board/footprint/net/rules/copper/region source, and is stored as a single command.
Only matching fill polygons participate as copper. No homemade polygon filler or
decorative plane may stand in for actual KiCad output. The sample demonstrates
applicable design needs without inventing differential signals or timing targets.

Acceptance: [native zones, UI, H1 and live deployment](verification/2026-11-15-pcb-zones.md).
The final full suite passed 1,083 tests with one optional skip, typecheck and an
isolated production build passed, and 59 actual native routing cases passed.
H1 ships two actual native pours, four mounting pour keepouts and eight placement
locks with current native fill and no native findings/open connections. The
owner's open H1 received the same guarded additions while retaining its 127
tracks, one via and all component poses. The remaining professional capability
queue is explicit in [the coverage audit](pcb-feature-coverage.md); those rows
are not implied delivered by the current zone work.

### Native net classes and visual Board Setup (briefs 127–128)

Integrated and verified 2026-11-15. Preserve the live desktop and concurrent Code/Project/Schematic
changes. Existing rules and saved projects keep their meaning when no net classes
are configured. Mock up before implementing the enlarged visual settings UI.

| Executor | Exclusive scope | Dependencies | Completion gate |
| --- | --- | --- | --- |
| Root | Integration, local check preparation/gates, manual route service and renderer rule consumers, MCP schemas/instructions, sample code/package/native fill cache, docs and acceptance | Shared canonical/native contracts | One consistent rule set across UI/MCP, checked copper, outputs and H1; native proof and actual both-theme UI evidence; healthy live app |
| pcb_route_geometry | Canonical net class validation/resolution, configuration/CAS/load, net references and core board/routing defaults/tests | Existing board-local model | Explicit classes/membership, min/preferred/max widths, larger foreign clearance, via inheritance; strict validation, persistence, Undo and conflict-safe net edits |
| pcb_core_audit | Native PNS host/protocol/runtime, KiCad class project/rules/filler/export, Freerouting propagation and native proof | Canonical resolved net rules | Actual pinned native algorithms respect class constraints, class-to-foreign clearances and scoped pair overrides; verified helper and independent DRC remain strict |
| pcb_route_checks | Board Setup mockup, fixed expanded modal, visual stack/rules/class editor, draft/CAS/frontend tests | Canonical class contract and root visual review | Stable header/navigation/footer across tabs, actual draft isometric stack, understandable diagrams and explicit assignments, responsive and accessible both themes |

Native classes are saved board-local design data; a name is not used to guess
membership. General custom DRC expressions and impedance-qualified material
stacks remain separate features. Use the actual class rules in the sample without
inventing electrical constraints, and regenerate its package/native fill after
changing its source. Verification builds never write to live `out/`.

Acceptance: `docs/verification/2026-11-15-pcb-netclasses.md`. The final full suite
passed 1,159 tests with one optional skip (222 files); typecheck, isolated build,
69 actual native routing proofs and live read-only MCP smoke passed. Actual
six-page bounds were identical in both themes at 1280 × 720 and 960 × 760.
H1 code/package and the open live H1 carry two classes/29 assignments with
current native fill, zero native findings/open connections and unchanged copper,
poses, keepouts and locks. Native via diameter/annulus parity and paired/common
via limits were verified before deployment.

### PCB placement padlock (brief 125)

PCB lock affordance, brief 125 (2026-11-15): root owns the toolbar padlock,
dispatcher, UI acceptance and documentation; pcb_route_geometry owns the atomic
`pcb.placements.lock` command, matching MCP and core/service regressions. The
button acts on all placed components of the current board and reflects their
saved locks. One click and one Undo; stale placement sets/poses are rejected.
Locks must preserve existing copper, poses and current native fill. Acceptance
includes actual locked/unlocked mouse drags in a private web project, both
themes, existing single-component controls and a healthy owner live window.

Implemented and independently reviewed. Actual locked/unlocked H1 drags,
one-step lock Undo/Redo and both themes passed; typecheck, isolated production
build and live read-only MCP smoke passed. Final full suite: 1,093 passed,
one optional skip, 205 test files. Evidence:
`docs/verification/2026-11-15-pcb-placement-lock.md`.

### Accurate PCB components and H1 fabrication (brief 89)

This wave turns the generic carrier into a sourced interface board. Exact purchased
variants are additive catalog definitions; old module IDs and saved projects retain
their meaning. H1's public part designators stay stable. The PCB mounts actual module
interfaces, not fictitious solder pads for outputs already exposed on a purchased
module. Servo power and return go directly from the external UBEC/star harness to servos;
the carrier handles logic power and control. The actual chassis post positions define
the carrier's mounting holes. A native-clean file alone is not release evidence.

| Executor | Exclusive scope | Dependencies | Completion |
| --- | --- | --- | --- |
| A0 root | AGENTS/plan; shared types/project/catalog registration; core/pcb.ts, pcbRoutingSource and their tests; H1 sample/electrical/firmware integration; MCP/WS parity; 2D board consumers and final readiness UI; private servers and acceptance | Provider-first handoffs from A1/A2/A4; current external drawing/UI baseline | Exact pad geometry retained through save/reopen/UI/MCP; real connector/topology/mounting/power constraints in the generated sample; rerouted native checks, verified outputs and healthy live app |
| A1 mechanical_cores | New core/pcbFootprint.ts/tests and new core/catalog/pcbModules/** only | Primary manufacturer mechanical drawings and hardware files, stable functional pin IDs; root type import | Validated canonical pads/holes/courtyard/model binding, common logical pins mapped to actual physical pad numbers, sourced exact variants and mating/assembly BOM; no invented precision or legacy redefinition |
| A2 eda_cores | core/boardCircuit.ts, server/eda/route.ts, server/kicad/** and their tests; narrowly claimed board export integration | A0 physical pcbPads contract; A1 footprint data; A4 allowlisted STEP assets | Unique matching local footprint libraries and project tables; native physical pad/net parity; real ERC/DRC fixes without severity exclusions; self-contained relocated package and actual model export; readiness separate from file generation |
| A4 architecture_read | New core/pcbModelAssets.ts, third_party/pcb-models/**, renderer/assets/pcb-models/**, server/pcbModels/**; board/three/** and tests | Source/licence/version/measurement evidence; A1 per-interface seating and root pad geometry | Vendor STEP or explicitly dimension-backed models with reproducible GLB from the same solids; exact datum/transform alignment, source hashes and local asset resolution, actual 3D inspection |

No external Robot/Controls/Motion/drawing implementation belongs to this wave. Main
7801 is read-only for acceptance; all design mutations use disposable data on a
separate web backend. Only root starts/stops test servers. No production build may
write live out/. Native libraries and models are packaged per export; no machine-wide
KiCad library edits, downloads at runtime, suppressing findings or remote autorouting.
The initial dev service was stopped before this wave; root restored npm run dev and
visually checked the owner's unchanged 457-part H1 through a background browser.

Bounded follow-on handoffs in this wave (providers were saved and typechecked before callers):

- A1 also owns `core/pcbEngineeringSpec.ts`, `core/pcbEngineering.ts` and their tests,
  H1's engineering factory, plus the sample integration test. The report screens every
  actual trace/via/PTH against explicit current, material and tolerance assumptions;
  it never stores a hardware-approval flag. A0 owns configuration persistence/CAS/MCP.
- After freezing 3D assets, A4 owns the Engineering settings/draft and Manufacture
  dialog handoff. Once that froze, A0 exclusively released H1 `wires.ts` to A4 to
  correct the new split power harness's bends, slack and physical routes. The shared
  wire engine remains outside this task.
- A1 owns only `controllerBoard()` in H1 `parts.ts` for PCB process classification,
  and sourced 815 upper-header primitives in its catalog scope. A0 adds the `pcb`
  process and the narrow DrawingService/HowMade dispatch guard: PCB substrates retain
  their real bores but fabrication comes from copper/drill files, not a mechanical
  drill-table drawing. The external drawing engine/layout is preserved.
- Native H1 tests exposed narrow power tracks, clearance errors and local-library
  mismatches. These are release blockers, retained in the verification evidence until
  fixed; no severity reduction or successful export alone counts as passing.
- A2's bounded routing handoff now owns `server/eda/freerouting/**`, `Eda.ts`,
  `EdaClient.ts`, the corresponding tests and `third_party/freerouting/**`.
  Freerouting 2.5.0 JAR + portable Temurin 25.0.5+8 and KiCad 10.0.8 DSN/SES replace
  the failed mixed-width routing path. Only trusted pinned local runtimes run;
  automatic neckdown is off and every native DRC finding blocks copper storage.
  Request geometry includes source courtyards and module-owned NPTH, not invented
  symmetric envelopes. A0 owns the provisioned development cache and the H1
  exact-request-guarded reference copper; optional tools are unnecessary to open
  that sample, while fabrication always runs current checks.
- A4's final role is isolated A7 verification in
  `.worktrees/verification-pcb-v2` and then `verification-pcb-v2-final`, with copied
  source/assets and selective read-only dependency/tool links. No root `out/` build
  occurs. Concurrent PCB UI work under brief 90 is preserved and reviewed; final
  verification includes `.test.tsx` files and records any source drift explicitly.

Acceptance for brief 89 is complete within its documented scope. The immutable
native-core regression passed 693 tests/one intentional skip in 124 files,
typecheck and isolated production build. Fresh native routing, DRC, parity,
carrier/system ERC, relocated libraries/models and copper engineering gates passed.
The actual reference ZIP, STEP and GLB, hashes, physical-qualification conditions,
model accuracy limits and later concurrent-source coverage are recorded in
`docs/verification/2026-11-14-pcb-v2.md`. Later UI/Build/Package work was preserved;
its bounded post-UI snapshot passed typecheck/build, not a repeated complete suite.
The owner project remained read-only and healthy; only A0's private test server
and hidden tabs were closed. Hardware validation and an actual manufacturing order
remain outside this completed software/package gate.

### Visual Parts workspace (brief 104)

| Executor | Responsibility / allowed files | Dependency | Completion criteria |
| --- | --- | --- | --- |
| Parts integrator (this chat) | `features/parts/` composition/library/editor/styles; minimal App inspector exclusion and HowMade edit callback; remove obsolete Parts styles from app.css; guideline/plan/evidence | Existing commands, templates and kernel preview | Integrated: mockup first; selectable solids/imports, process graphics, search, progressive details and preserved command flows; both themes and compact background web inspection |
| parts_visuals | New `features/parts/ProcessGraphic.tsx`, `PartThumbnail.tsx`, thumbnail projection/helper test | Existing process enum, theme tokens and shared CAD mesh | Integrated: six process illustrations, memoized real edge thumbnails; no extra engine or runtime dependency |
| parts_audit | `features/parts/partsModel.ts`, `partsDraft.ts` and their tests; read-only integration review | Existing bounds, templates and project model | Integrated: correct quantities/filters/dimensions, metadata/connection preservation, stale identity and bounded unique IDs |
| parts_mockup | `docs/parts-mockup.html`, `features/parts/TemplateForm.tsx`, `TemplateIcon.tsx` | Parts brief and existing shell | Integrated: reviewed library/editor mockup, accessible visual template/process form |

Preserve concurrent PCB, schematic, Build, Project and shell work. Verification uses a
disposable web backend; no desktop mouse/keyboard input or production project edits.
Final evidence: `docs/verification/2026-11-14-parts.md`. 77 relevant tests, typecheck,
isolated production build and live read-only MCP smoke passed. No commit or push was requested.

## Notes from the UI agent, for A0 to reconcile

Written on 2026-11-14 at the owner's request by the external agent that modernized the UI. It is one self-contained section so that A0 stays the only writer of the tables and tickets around it: nothing else in this plan was edited. A0 may fold these points into the plan and delete the section.

### What is on `main` now

Commit `62211b3` ("Second UI redesign …") is pushed to `origin/main`. The UI agent holds no uncommitted changes; everything it made is in that commit, so the handoff the plan asks of the mockup author is complete as of that commit. `AGENTS.md`, `.claude/launch.json` and `docs/ui-mockup-v2.html` are committed there (the "at planning time" paragraph above is out of date). 106 tests pass and the MCP server has 84 tools at that commit. The production build was not re-run.

| Plan item | State at `62211b3` | Where |
| --- | --- | --- |
| UI1 | Done: the owner reviewed the v2 mockup twice and accepted it | `docs/ui-mockup-v2.html`, briefs 35–41 |
| UI2, Wave 1 part | Delivered: two themes, the frame, summary then "All details" | `styles/{tokens,shell}.css`, `shell/` (`InsightPanel` replaces `StatusStrip` and `BottomDrawer`), `features/inspector/{Inspector,PartCard}.tsx` with sections `HowMade`, `Program`, `WiredTo` (`PartInspector` and `ProjectInspector` are deleted), `features/robot/{RobotDock,ViewOffset}.tsx`, `three/theme.ts` |
| Theme hooks the plan expected from A0, A1 and A5 | Delivered with UI2 | `UiState.theme` in `core/types.ts`; `server/store.ts` keeps it in `state.json`; `set_ui_state` takes `theme`; `three/Scene.tsx`, `Assembly3D.tsx` and `PartPreview.tsx` take the theme; `features/code/{monaco.ts,Editor.tsx}` build Monaco's theme from the tokens |
| Places | Seven, always named: Robot, Motion, Controls, Schematic, PCB, Code, Parts | `Workspace` gained `'controls'`; "Wiring" and "Board" are now "Schematic" and "PCB" (brief 40) |
| CTRL1 | First version: input links as project data, commands, MCP tools, a Controls place, Test drive as a preview that stores nothing | `Project.controls`, `core/controls.ts` (a file, not the `core/controls/` folder reserved above), `core/commands/controls.ts`, `server/mcp/controlTools.ts`, `renderer/src/features/controls/` |
| FLOW1 | **Not done.** What exists is a descriptive list of steps on a motion, each pointing at code — not the typed, executable graph | `Motion.flow`, command `motion.flow`, tool `set_motion_flow`, `core/flow.ts`, check `motion.flow_code`, `features/motion/Flow.tsx` |
| Reference robot | Four gait motions, a flow for each, input links | `core/samples/hexapod/{behaviour,gait,dims}.ts` |

That commit changed files this plan gives to other roles: A0's `core/{types,project,commands}.ts`, `server/{store,mcp}.ts`, `server/mcp/windowTools.ts`, renderer `state/`, `app/`, `Assembly3D.tsx` and `three/Scene.tsx`; A3's `core/commands/motions.ts`, `core/motionChecks.ts`, `server/mcp/motionTools.ts` and `features/motion/MotionBar.tsx`; A5's `features/code/`; A7's sample. It was done on the owner's direct instruction to build the accepted design. Every role's baseline is therefore `62211b3`, not the tree this plan was written against.

### Four corrections

1. **Re-baseline the tickets.** Mark UI1 done and UI2's Wave 1 delivery done; the rest of UI2 is the inner layout of Schematic, PCB, Code and Parts, panels that fold in a narrow window, and the final two-theme acceptance. CTRL1 is partly done: still open are editing links in the window, a stick's travel as speed (it is on or off), dead zones, and the tests the ticket lists for input inside Monaco, focus loss and unplug. The evidence list near the end still names "Wiring, Board": the places are Robot, Motion, Controls, Schematic, PCB, Code, Parts.
2. **One model of a flow.** `Motion.flow` describes a motion to a person; FLOW1's graph is to run it, in simulation and as generated firmware. Two editable flows would break "one model, many views". When FLOW1 lands, its graph should be the one model and the step list either migrates into it or becomes a view derived from it. Until then `Motion.flow` stays as it is; do not build a second store beside it. `set_motion_flow` and the `motion.flow` command are public names now (rule: no renaming without the owner).
3. **A checkout per worker.** Two executors edited this one working tree on 2026-11-14 while the owner's window hot-reloaded from it: every save by either restarted the owner's server, and one agent's half-written file could fail the other's tests. `main` is clean at a pushed commit, so now is the moment to give each domain worker a git worktree and a branch cut from `62211b3`, and to let only integrated `main` drive the owner's window. This replaces "a separate worktree is useful only after A0 supplies a known baseline": the baseline exists.
4. **A0 should not be the only hand on the registries.** The redesign needed about ten A0 files for one feature set; with every registration going through one writer, each domain waits for it. Proposal: a domain agent may add its own registration line (a case in `core/commands.ts`, a `register…Tools` call in `server/mcp.ts`, a place in `app/workspaces.ts`) and its own optional field with a default in `normalizeProject`; A0 keeps schema changes that touch existing data, migrations and protocol changes.

### Two decisions that are the owner's

- **Installs.** A KiCad installation for EDA2 (about a gigabyte of system software) and any compiler toolchain needed to build PlaneGCS or OndselSolver for CON1 are downloads the owner approves first, like the ESP32 board package was. A spike that needs one says so and waits.
- **OndselSolver** is the riskiest core here: a C++ library that, as far as the UI agent knows, has no ready build for Node or WebAssembly. The plan already keeps it behind its own gate in Wave 5; it should stay there.

### What each core gives the person at the window — an estimate

The owner asked whether the stronger cores make the app itself better to use, and for scores. Short answer: yes, but unevenly. Most of these cores raise how correct and how trustworthy the result is, more than how easy the work feels; ease only rises when a core gets a good surface in its place. The scores are the UI agent's estimate from the state of the app at `62211b3` — not measurements — on a scale of 0 to 10 for the improvement a person sees.

Code, PCB and Schematic:

| Core | What changes in the app | Improvement | Cost and risk |
| --- | --- | --- | --- |
| clangd (CODE1) | Completion, errors underlined while typing (before a build), go to definition, a description on hover | 7 | Medium; a download of about 100 MB |
| Serial monitor (CODE2) | The messages a real board prints are read in the Code place | 8 with a board attached, 0 without | Low |
| Firmware from a flow (FLOW1 + CODE3) | The flow that is simulated becomes the code that runs on the board | 9 | High; the farthest item |
| PlatformIO (CODE4) | More boards and frameworks | 3 | Medium |
| KiCad CLI on the PCB (EDA2) | A rule check by the industry's own tool, fabrication files from KiCad's own plotter | 4 inside the app, 9 for trust in the output | About 1 GB of system software, optional |
| KiCad footprint libraries (EDA3) | Real SMD parts, connectors and mounting holes instead of today's one size of pin-header pad | 8 | Medium |
| The board as a 3D model (STEP out of KiCad) | The real board stands in the robot and is checked against the mechanical parts | 7 | Low to medium |
| KiCad on the schematic (EDA3) | Standard symbols, an electrical rule check, a file an engineer can take over | 4 inside the app, 7 for hand-off | Medium |
| ngspice (CIR1) | Simulation of resistors, capacitors and sources | 2 | High |

Three things the table hides:

- **KiCad does not improve routing.** It has no automatic router; tscircuit stays the router, and the Board place does not become a nicer editor through it. Its gain is that the output can be sent to a fabricator with confidence.
- **ngspice is close to useless for this kind of robot.** The circuit is modules joined by pin headers, which have no SPICE models. A plain power budget — the current of 18 servos against the rating of their supplies, 3.3 V against 5 V logic — is a rule check, costs far less and is worth more. It is not in this plan; it would fit EDA3 or `core/checks.ts`.
- **clangd is the only one of these that is seen directly in the UI.** The others work behind it.

The mechanical cores, for comparison:

| Core | What changes in the app | Improvement | Risk |
| --- | --- | --- | --- |
| PlaneGCS (CON2) | A person can draw a part of their own; today there are eight ready-made shapes | 9 | Medium |
| MuJoCo dynamics (SIM2, SIM3) | The walk with real physics: does it fall, does it slip, what do the servos carry | 8 | Low to medium; the engine is already in the app |
| OndselSolver (CON3b) | Closed-loop mechanisms such as a four-bar linkage | 4, and 0 for the hexapod | High |

Order the UI agent suggests, by what a person gains for the cost — it does not replace the dependency order of the waves below:

1. clangd and the serial monitor: cheap, and seen at once.
2. KiCad footprints, its rule check, and the board in 3D inside the robot: what makes the board truly orderable.
3. MuJoCo dynamics and the PlaneGCS sketcher: the biggest steps for "will this robot work" and "can I make a part myself".
4. Put off ngspice, OndselSolver and PlatformIO: at this stage their cost is not worth what they give.

### Findings from a check of the running app

The owner asked on 2026-11-14 whether the Code and 3D cores are in the app as planned. The UI agent checked the owner's running instance (port 7801, 97 MCP tools, project `hexapod-h1-20261113-194216`) with read-only calls, type-checked the tree and ran the new tests. It changed no file of another role. What it saw, for A0 and the workers that hold these tickets:

| Ticket | Seen working | Not right, or not there |
| --- | --- | --- |
| CODE1 | clangd 23.1.0 from `.tools/` answers in `board` mode. On `U1/gait.h`: completion after `servos::` lists `begin`, `setJoint`, `write8`, `writeMicroseconds`; definition of `setJoint` is `servos.h` line 40; hover gives its signature | **Diagnostics mark correct code as errors** (below) |
| CAD2 | `measure_clearance` U1–U2: separated, 23.8 mm, with both closest points | Agents only: nothing in the window asks for a distance, and no clearance issue is raised by itself (`ClearanceAnalyzer` is not in the tree) |
| CAD1 | `get_faces` on a catalog part (servo M1) answers in world coordinates | Face picking on catalog parts was not tried in the window; there is no edge picking (`edgePick.tsx` is not in the tree) |
| EDA2 | `get_kicad_status`: KiCad CLI 10.0.8 available and supported | No check or export was run by the UI agent |
| CON1 | — | Read from `spikes/constraints/README.md` only: both routes pass their fixtures; no product feature exists yet |

**clangd's diagnostics are wrong on the reference firmware.** `code_diagnostics` on `U1/gait.h` reports, as errors (severity 1): "In included file: 'stdio.h' file not found" from a header under `…/esp32-libs/3.3.12/include/newlib/platform_include`, then "Use of undeclared identifier" for `cosf`, `sinf`, `fmodf` and `sqrtf`; on `U1/main.ino` the same for `strtod`, three times. The same files compile without a warning with the real toolchain (927 860 bytes, recorded in `AGENTS.md`). The C library headers of the cross compiler are evidently not on clangd's include path. `features/code/intelligence.ts` turns these diagnostics into markers, so the Code place underlines correct code in red. This is inside the claimed CODE1 workspace ticket (`CompilationDatabase`, `LanguageWorkspace`); until it is right, the markers mislead more than they help. A check worth adding to that ticket's acceptance: zero error diagnostics on every file of the H1 firmware that the real compiler accepts.

**One new test fails where the temp folder has a short name.** `src/server/language/ClangdClient.test.ts`, "completes a project header, finds a definition …", fails at the definition assertion (line 147) when `TEMP` is `C:\Users\MEHRDA~1\AppData\Local\Temp`, as it is in the UI agent's shell, and passes (6 of 6) with the long form of the same folder. clangd answers with the long path and the test compares strings. Resolve both sides before comparing (`fs.realpathSync.native`), and check whether the product makes the same comparison anywhere: a data folder reached through a short path would then lose its definitions.

Other facts of that moment: `npm run typecheck` is clean; of the 75 tests under `server/language`, `server/kicad`, `server/solids`, `core/clearance`, `kernel/distance` and `three/topology`, 73 pass, 1 is skipped and 1 fails (above). All of this work is uncommitted in the shared checkout. `.tools/` holds 5.7 GB inside the project folder (clangd, the KiCad installer and its installation); it is ignored by git, but the installer can go once the installation is verified.

### Built at the owner's direct request: physics in Controls, and the standard groups

On 2026-11-14 the owner asked the UI agent directly for two things (briefs 47 and 48 in `AGENTS.md`, with the original wording). Both are in the shared checkout, uncommitted. They reach into files of other roles; every such edit is additive and listed here so A0 can reconcile it.

**Physics in Controls (brief 47) — overlaps A3's SIM work.** `SimEngine` gained `openDrive` and `simulateMotion` beside the standing analysis; a `DriveService` steps the model while the window asks for it and sends frames over the socket; Controls has a Physics switch; agents get `simulate_motion`. Measured on H1: the walk moves the body 492 mm in 4 s, a turn is 116°, peak servo load 44 %. What A3 should know before going on: the model is still boxes with ground contact only; the drive's worker entry (`sim-worker` in `electron.vite.config.ts`) is used once `npm run dev` restarts, and the web sandbox does not build it — add `sim-worker` to `scripts/web-sandbox.mjs` if the sandbox should run it off-thread.

- New: `src/core/drive.ts`, `src/server/sim/{DriveApi,DriveClient,DriveService,worker}.ts`, `src/renderer/src/features/controls/usePhysics.ts`.
- Touched: `src/server/sim/SimEngine.ts`, `src/core/mjcf.ts` (`MjcfJoint.value`, `.slide`), `src/core/protocol.ts` (the `sim` push), `src/server/http.ts` (`sim.start`, `sim.targets`, `sim.stop`), `src/server/mcp/physicsTools.ts`, `electron.vite.config.ts`, `src/server/samples/hexapod.test.ts` (one test), and in the window `state/store.ts`, `three/Scene.tsx`, `features/robot/Assembly3D.tsx`, `features/controls/{ControlsView.tsx,controls.css}`.

**The five standard groups (brief 48).** Structure, Motion, Electronics, Wiring and piping, Covers: the group of a part comes from its module (category, or `group` on the module) unless the part says otherwise. Agents are told in `mcp/instructions.ts`; tools `list_groups`, `set_part_group`, `show_group`; the outline lists the groups with an eye each (shown, see-through, hidden).

- New: `src/core/groups.ts`, `src/core/groups.test.ts`, `src/core/commands/groups.ts`, `src/server/mcp/groupTools.ts`, `src/renderer/src/ui/GroupIcon.tsx`, `src/renderer/src/features/outline/{Groups.tsx,groups.css}`, `src/renderer/src/features/inspector/sections/Group.tsx`.
- Touched: `src/core/types.ts` (`PartGroup`, `GroupView`, `ModuleDef.group`, `PartInstance.group`, `UiState.groups`), `src/core/project.ts` (`normalizeModule` takes `group`; an unknown group on a part is dropped), `src/core/commands.ts` (`part.group`), `src/core/checks.ts` (one line: `groupIssues`), `src/server/store.ts` (`ui.groups` in `setUi`), `src/server/mcp.ts`, `src/server/mcp/{schemas,projectTools,instructions}.ts`, `src/core/samples/hexapod/{parts,index}.ts` (the controller board is electronics), and in the window `state/store.ts`, `styles/tokens.css` (`--group-*`), `three/build.ts`, `features/robot/{Assembly3D,PartObject}.tsx`, `features/outline/{Outline,AssemblyTree}.tsx`, `features/inspector/{PartCard.tsx,inspector.css}`.
- Someone already added `passive` and `connector` to the category table in `core/groups.ts` (both electronics): that is right. A new category must be added there, or `tsc` stops.

State when this was written: `npm run typecheck` clean; `npm test` 196 passed, 1 skipped (35 files), with the multi-board work that landed in the same hour. Both features were tried in `npm run sandbox:web` (port 7842, since stopped) in a background browser tab, in both themes.

**The outline by group, and the Add dialog (briefs 52, 53 — the owner's answer to the first version).** Committed first: `25d300f` holds the physics drive and the groups, this session's lines only (shared files were staged hunk by hunk; the other work in the checkout is untouched and still uncommitted). After it, uncommitted: the outline now starts with the five groups and opens each onto its sub-assemblies and parts, and adding is one dialog.

- New: `src/renderer/src/features/add/*` (the dialog), `features/outline/{GroupRow,AssemblyRow,PartRow}.tsx`, `useTreeDrop.ts`, `outline.css`, `treeModel.test.ts`.
- Rewritten: `features/outline/{treeModel.ts,AssemblyTree.tsx,Outline.tsx}`.
- Removed, with what only they used: `features/outline/{Library.tsx,Groups.tsx,groups.css}`, `features/inspector/ModuleInspector.tsx`, `features/inspector/sections/ModuleHeader.tsx`; from `state/store.ts` the fields `addingPart` and `focusModule` with their setters (`addDialog` / `setAddDialog` replace them) — nothing else in the tree read them.
- Touched: `app/App.tsx` (renders the dialog), `app/shortcuts.ts` (A opens it; a dialog in front swallows the window's keys, Escape closes it also from a field), `features/inspector/Inspector.tsx` (no catalogue-module card any more), `features/code/FirmwareView.tsx` (one import: `addModule` now lives in `features/add/addModule.ts`).

**Cables in 3D (brief 54: "add the wiring to the hexapod's 3D model").** Uncommitted, on top of the outline and the Add dialog. A cable is a part with a `route` (places on other parts); its line is worked out from where those parts stand, so it bends with the robot. The hexapod has 23 of them; the owner's open project got the same 23 through `add_cable` (one undo step each).

- New: `src/core/routes.ts`, `routes.test.ts`, `commands/routes.ts`, `catalog/cables.ts`, `samples/hexapod/cables.ts`, `src/server/mcp/cableTools.ts`, `src/renderer/src/features/robot/CableObject.tsx`, `features/inspector/sections/Route.tsx`.
- Touched in files of other roles, all additive: `core/types.ts` (category `cable`, `RoutePoint`, `PartInstance.route`), `core/groups.ts` and `ui/CategoryIcon.tsx` (the new category), `core/catalog/index.ts`, `core/commands.ts` (`part.route`, `pruneRoutes` after every command), `core/commands/parts.ts` (`part.add` takes a route; a cable has no pose; a duplicate keeps the route), `core/commands/assemblies.ts` (a copied sub-assembly re-ties its cables), `core/checks.ts` (one line), `core/project.ts` (one line), `core/mjcf.ts` and the three analyzers in `server/diagnostics` (a routed part is skipped: one condition each), `server/mcp.ts`, `mcp/instructions.ts`, the sample (`mechanics.ts`, `electronics.ts`, `index.ts`, `hexapod.test.ts`), and in the window `Assembly3D.tsx`, `PartObject.tsx` (exports `LOOK`), `mover.ts`, `PartCard.tsx`.
- For A1 / A3: cables are skipped by interference, joint sweep, motion sweep and MJCF on purpose (a line, not a solid). A swept solid for a cable, and its mass on the body it is tied to, are the natural next steps on your side.
- `scripts/web-sandbox.mjs` now builds `sim-worker` (thank you). One trap met there is written up under "Things that bit us" in `AGENTS.md`: a sandbox whose port is taken moves to the next port without a word.

**Wiring diagnostics and settling (briefs 55–57, same day).** A cable is tested against the solids — the kernel's meshes of the parts, by point queries, not by booleans — and a roughly laid one can be moved clear. Brief 56 (cables that deform by physics) is open; what it takes is roadmap item 10 in `AGENTS.md`.

- New: `src/core/meshField.ts`, `src/core/cableClash.ts`, `cableClash.test.ts`, `src/server/cables/CableService.ts`, `src/server/diagnostics/CableAnalyzer.ts`.
- Touched: `src/server/http.ts` (the service, its analyzer in the slow list, RPC `cables.settle`), `src/server/mcp.ts` (`cables` in the context), `mcp/cableTools.ts` (`check_wiring`, `settle_cables`), the cable card (`sections/Route.tsx`), the sample's routes and its test.
- For A1: `CableService` asks `SolidService.geometry()` once per shape and keeps which mesh belongs to which shape in `cache/cable-fields.json`, so a restarted app reads meshes from the cache instead of building some 45 shapes again (about 20 s). If the kernel or its meshing changes, change `FIELDS` in `CableService.ts` with `KERNEL_TAG`.
- Met while testing: calls to the owner's running app were cut off several times because the development build restarted on another agent's saves a few seconds apart; nothing was lost (commands are saved as they land), but a tool that takes seconds — a first build, a route — can be cut in half. Scripts that drive the live app should retry.

### Built at the owner's direct request: wires as their own thing, with physics (briefs 56–58)

For A0, because it touches shared files and renames things that were a few hours old and never committed:

- **Names.** The category `cable` is now `wire` (label "Wires", reference prefix `W`; wheels moved to `WH`); the group id stays `wiring`, its label is "Wires". Wire kinds are `wire.single.<n>awg`, `wire.pair.<n>awg`, `wire.servo-lead.22awg`, `wire.tube.pu-6x4`; a project that still names the four `cable.*` kinds is migrated on load (`normalizeProject`). Commands: `wire.route` (was `part.route`) and `wire.set` (kind, length). Tools: `add_wire`, `route_wire`, `set_wire`, `list_wires`, `settle_wires`; `check_wiring` kept its name. Issue codes `wire.through`, `wire.more`, `wire.bend`, `wire.short`. None of this touches the board-to-board cable nets of the schematic work.
- **Model.** `PartInstance.length?` (a wire's own length); a wire never has an `assemblyId` (`isInside` in `core/assembly.ts` asks the parts it is tied to); `rigidGroups`, `restValue(s)` and `jointStep` are exported from `core/joints.ts` now (`mjcf.ts` and `drive.ts` import them from there).
- **Files.** New: `core/wires.ts`, `core/wirePhysics.ts`, `core/distanceField.ts`, `core/commands/wires.ts`, `server/wires/WireService.ts`, `server/diagnostics/WireAnalyzer.ts`, `server/mcp/wireTools.ts`, `features/robot/{WireObject.tsx,useWireShapes.ts}`, `features/inspector/sections/Wire.tsx`, and their tests. Renamed from `cable*`: `core/wireClash.ts`, `core/catalog/wires.ts`, `core/samples/hexapod/wires.ts`. Edited in shared files, a few lines each: `core/{types,groups,commands,checks,project,assembly,joints,mjcf,drive}.ts`, `core/commands/{parts,assemblies}.ts`, `server/{http,mcp}.ts`, `server/mcp/{instructions,schemas}.ts`, `features/robot/{Assembly3D.tsx,mover.ts}`, `features/inspector/{PartCard.tsx,inspector.css}`, `features/outline/treeModel.ts`, `ui/CategoryIcon.tsx`, `server/samples/hexapod.test.ts`.
- **Cost to know about.** `WireAnalyzer` is in the slow list of `DiagnosticsService`: after a change that moves a part or a wire it lays the hexapod's 23 wires afresh in the server's thread, one to two seconds; other changes are answered from memory. A new request `wires.shapes` serves the window. If the diagnostics budget matters to another analyzer, this one is the first candidate for a worker thread (roadmap item 10 in `AGENTS.md`).

### How the UI agent works from here

It edits nothing claimed in the ticket table above without asking, except where the owner asks it directly — then it keeps the edit additive and lists it in this section. It takes further UI work only when the owner asks for it. Open UI items it knows of are listed under "Not built yet" in `AGENTS.md` (the second redesign, Controls, motion flows).

## Foundations and adoption gates

| Capability | Foundation | Execution decision |
| --- | --- | --- |
| Desktop and 3D display | Electron, React, Three.js and react-three-fiber | Extend the existing stack |
| Exact solids and topology | OCCT through the existing replicad worker | Keep `KernelApi` as the boundary; extend it |
| Sketch constraints | FreeCAD PlaneGCS | Candidate; pass CON1 on Windows before product integration |
| General assembly constraints | FreeCAD OndselSolver | Separate candidate gate; existing tree mates remain supported |
| Robot dynamics | Official MuJoCo WASM | Extend existing standing analysis into worker jobs and dynamic motion |
| EDA generation | Pinned tscircuit set in `eda/` | Preserve working local routing and exports |
| Professional EDA validation and exchange | KiCad CLI; IPC only where verified | Pass EDA2 against a pinned stable Windows installation |
| Electrical simulation | ngspice | Optional later ticket after components have explicit simulation models |
| Code editing and C++ intelligence | Monaco and clangd | Keep Monaco; add an LSP adapter and target-specific compilation data |
| Firmware build and upload | Arduino CLI | Preserve existing path; PlatformIO is a later, separate adapter |
| Motion and system flow UI | React Flow | Add only when flow contracts and commands exist |
| Studio flow execution | XState | Run typed studio behavior; firmware generation is a separate CODE3 deliverable |

Every new engine spike records its exact release or commit, build recipe, licence notices, redistributable files, Windows result and Electron/headless result. A0 pins accepted dependencies and build configuration; a domain agent supplies the requested change. A failed spike produces a decision and a replacement investigation, never a visible feature backed by a stub. Existing engine paths continue working.

KiCad is a companion executable with file/CLI/API adapters. It is not planned as a native editor embedded into a React panel. The pinned version decides available IPC functions. Keep generated KiCad files and simulator caches derived from the shared project. Supported imports return through validated commands; unsupported edits must be reported before applying anything.

## File ownership

Paths below are repository-relative. A listed directory includes its descendants. A listed file permits a meaningful adjacent test for that file. New paths are marked explicitly. Anything outside an agent's list requires a request to its owner before editing. A0 owns unlisted integration files until they are explicitly assigned.

### A0 Integration

Exclusive shared files:

- `AGENTS.md`, `README.md`, this plan and the ticket table.
- `src/core/types.ts`, `src/core/project.ts`, `src/core/commands.ts`, `src/core/commands/shared.ts`, `src/core/protocol.ts`, `src/core/checks.ts`, `src/core/solid.ts`, `src/core/meshCodec.ts`, `src/core/math.ts`, `src/core/diagnostics.ts`.
- `src/core/commands/modules.ts`, `src/core/commands/project.ts`, `src/core/catalog/index.ts`, `src/core/catalog/helpers.ts`.
- `src/server/store.ts`, `src/server/http.ts`, `src/server/mcp.ts`, `src/server/Approvals.ts`, `src/server/threads/`, `src/server/diagnostics/Analyzer.ts`, `src/server/diagnostics/DiagnosticsService.ts`, `src/server/diagnostics/RuleAnalyzer.ts`.
- `src/server/mcp/{schemas,refs,settle,instructions,projectTools,catalogTools,partTools,windowTools,analysisTools}.ts`.
- `src/main/index.ts`, renderer `src/renderer/src/state/`, `src/renderer/src/app/`, `src/renderer/src/main.tsx`, `src/renderer/index.html`, `src/renderer/src/features/robot/Assembly3D.tsx` and `src/renderer/src/three/Scene.tsx`.
- Root and `eda/` package manifests and lockfiles, `electron.vite.config.ts`, `tsconfig.json`, `vitest.config.mts`, `.gitignore`, `.mcp.json`, `.claude/launch.json`, `scripts/dev.mjs`, `scripts/sandbox.mjs`.
- New shared board accessors in `src/core/boards.ts` and their tests; new cross-domain contract files only when a ticket needs them.

INT1 establishes current executor claims, records baseline failures separately from new failures, reconciles stale backlog entries and defines the next ticket's contracts. Inspect source before assuming a feature is absent: Motion UI and fabrication exports already exist. Establish an isolated verification checkout or a serial build window before any production build.

INT2 integrates contracts and registrations in small coherent steps. In isolated worktrees, domain agents may include their own additive registry lines and optional-field defaults under an agreed contract, so implementation need not wait for a second writer. A0 reviews and applies those scoped patches serially to the live checkout. Existing-data schema changes, migrations, protocol changes and shared runtime ownership stay with A0.

Done: every shared change has one writer; old `.rsproj` files load; existing MCP names still work; new commands are registered for both UI and MCP; the app recovers after core/server reload; the full gate evidence is attached. A0 does not claim the live window is healthy from `/health` alone.

### A1 Exact CAD

Exclusive existing paths:

- `src/server/kernel/`, `src/server/solids/`.
- `src/core/{solidShape,facePort,interference,templates}.ts` and their tests.
- `src/server/diagnostics/InterferenceAnalyzer.ts`, `src/server/mcp/solidTools.ts`.
- `src/renderer/src/three/{topology,solidMesh,build}.ts`.
- `src/renderer/src/features/robot/{facePick,PartObject}.tsx`, `src/renderer/src/features/inspector/sections/PickedFace.tsx`.

Exclusive new paths: `src/core/clearance.ts`, `src/server/diagnostics/ClearanceAnalyzer.ts`, `src/server/mcp/clearanceTools.ts`, `src/renderer/src/features/robot/edgePick.tsx`, `src/renderer/src/features/inspector/sections/PickedEdge.tsx`, and tests next to these implementations.

Tickets and completion:

1. CAD1 provides mesh and topology from the same immutable geometry hash for custom and catalog parts. Face and edge selection work on a sample plate and a catalog bearing. A stale pick cannot address a changed shape. Mounting references persist as geometric finders rather than face/edge array indices. Existing constrained dragging continues to work.
2. CAD2 adds OCCT minimum-distance queries and clearance diagnostics, including closest points in documented coordinates. Candidate boxes are expanded by the requested clearance, so separated near parts are tested. Verify known gaps, touching solids, overlap and rotated parts; compare distances within 0.01 mm on analytic fixtures. MCP and UI identify both parts and the location. Never treat an intersection failure as zero interference.
3. CAD3 supplies immutable mesh/STL, center of mass and inertia to A3 without routing assets through the renderer. Specify tensor units, component order and frame, density/fill versus vendor-mass precedence, and the conversion to SI. Check a rotated multi-part rigid body with tensor rotation and parallel-axis aggregation; collision hulls must not silently replace CAD mass properties. With A0, add a portable project export carrying imported STEP assets; reopen it under a separate data directory. Existing STEP/STL export remains valid. 3MF and bundled vendor STEP models are follow-on tickets with their own source/licence decisions.

Dependencies: geometry and issue contracts from A0; A2 consumes CAD1 references; A3 consumes CAD3 assets. A1 requests shared `solid.ts`, issue schema, registration and Assembly3D changes from A0. A1 does not edit the Parts feature editor, which belongs to A2.

### A2 Sketches and constraints

Exclusive existing paths:

- `src/core/{assembly,mate,joints,constraints,ik}.ts` and their tests.
- `src/core/commands/{assemblies,parts,mates,joints}.ts`.
- `src/server/mcp/{assemblyTools,mateTools,jointTools}.ts`, `src/server/diagnostics/JointSweepAnalyzer.ts`.
- `src/renderer/src/features/parts/`.
- `src/renderer/src/features/robot/{mover,bodyTravel,handleTravel}.ts` and their tests; `{JointMover,JointHandle,GroupMover}.tsx`; `{useBodyDrag,useJointPose}.ts`.
- `src/renderer/src/features/inspector/JointsPanel.tsx`, `src/renderer/src/features/inspector/sections/{Transform,Mating}.tsx`.

Exclusive new paths: `spikes/constraints/`, `src/core/cadSketch/`, `src/core/commands/sketches.ts`, `src/server/constraints/`, `src/server/mcp/{sketchTools,constraintTools}.ts`, and tests within those areas. Do not use `src/core/sketch.ts` for CAD: it currently builds firmware compilation sketches.

Tickets and completion:

1. CON1 runs two independent Windows spikes: PlaneGCS for 2D sketches and OndselSolver for general assembly constraints. Record reproducible fixtures, build/deployment steps, native or WASM choice, memory cleanup and failure behavior. Each engine gets its own pass/fail decision. Document numerical tolerances before comparison. A passed spike is readiness to implement, not completion of the feature.
2. CON2 implements editable lines/circles with a bounded useful set of coincident, horizontal, vertical, distance, angle and radius constraints after the PlaneGCS gate. Report degrees of freedom and conflicting constraint IDs. A closed profile feeds existing OCCT extrude/revolve. Editing a dimension rebuilds the same part; save/reopen and undo/redo preserve entities and constraints. Commands, MCP and the Parts UI have equivalent behavior. Start a sketch on a picked planar face after CAD1, including a translated and rotated face. A0/A1 extend the current axis-plane-only feature contract to carry the agreed local sketch frame.
3. CON3a connects two picked mounting references to a mate and preserves joint-limited dragging. Existing tree mates and H1 joint limits remain compatible. This ticket is part of the mechanical gate.
4. CON3b adds general assembly constraints after the separate Ondsel gate: solve a rigid fixture and a four-bar closed loop. Unsatisfiable constraints return a clear failure and keep the last valid project. The current MJCF exporter drops closed-loop joints; before this feature is integrated, A3 must either support its simulation mapping or explicitly reject that model with a clear diagnostic. A failing Ondsel spike leaves this follow-on feature open without changing the existing tree-mate path.

Dependencies: A0 schema/commands registration; CAD1 topology and face frames for picked-face authoring. A2 may build solver fixtures before CAD1; product UI follows commands. A2 requests shared solid-feature extensions from A0 with A1 review. A3 reads joint semantics but does not modify this scope.

### A3 Motion physics and controls

Exclusive existing paths:

- `src/core/{motion,motionChecks,mjcf,flow,controls}.ts` and their tests; `src/core/commands/{motions,controls}.ts`.
- `src/server/sim/`, `src/server/diagnostics/{PhysicsAnalyzer,MotionSweep}.ts`, `src/server/mcp/{physicsTools,motionTools}.ts`.
- `src/renderer/src/features/motion/`, `src/renderer/src/features/inspector/sections/Motion.tsx`.

Existing Controls paths also belong to A3 when explicitly claimed: `src/server/mcp/controlTools.ts`, `src/renderer/src/features/controls/` and the current Motion flow UI. Exclusive new paths: `src/core/behavior/`, `src/core/commands/behaviors.ts`, `src/server/behavior/`, `src/server/mcp/behaviorTools.ts`, `src/renderer/src/features/behavior/`, and tests within those areas. Do not create a parallel `core/controls/` data model beside the existing `core/controls.ts`. Simulation worker/client/API files stay inside `src/server/sim/`.

Tickets and completion:

1. SIM1 moves standing analysis into a worker using the existing WorkerHost pattern. Preserve the current report within recorded numeric tolerances. Long work returns a job ID and can be polled/cancelled; a worker crash returns an actionable error and the next job succeeds. `/health`, UI synchronization and read-only MCP remain responsive during a run.
2. SIM2 consumes CAD3 geometry and inertia, converts mm/degrees to MuJoCo SI units and adds part contact with explicit rigid-neighbor exclusions. Known contact and separated-body fixtures pass. Document collision hull approximations; exact CAD interference remains a separate diagnostic.
3. SIM3 drives actuators from motion samples and returns actual root/body/joint states, so simulation playback can show body translation. A stop, project edit, disconnect or revision change clears stale preview. Running and viewing a simulation never changes the saved pose. Report stability, contacts, limit violations and actuator loads for a full H1 gait cycle.
4. FLOW1 migrates the current descriptive `Motion.flow` into the typed behavior graph and builds the React Flow editor with XState execution. The first complete vocabulary is start, joint target, play motion, wait, stop and end. Each node has a stable ID and explicit target. Preserve `set_motion_flow` and `motion.flow` compatibility. The descriptive step list becomes a graph-derived view, not a second editable flow. Reject unknown node types and invalid targets through commands. Trace the active node during simulation. Reference existing motions rather than copying their keyframes into another design model.
5. CTRL1 edits keyboard/gamepad mappings through project commands/MCP and a readable Controls UI. Runtime events drive a joint target or whole motion in simulation/preview without dispatching persisted pose commands. Test dead zones, bounded joint values, keyboard input inside Monaco, focus loss, unplug, repeated events and stop. Firmware output goes through A5; real hardware upload stays on the guided Program path.

Dependencies: mechanical gate before SIM1 product work; CAD3 before SIM2; joint and simulation contracts from A0; FLOW1 after SIM3; CTRL1 after FLOW1. A5 implements firmware generation from the agreed graph, not the XState studio runtime. A0 alone adds worker entries, state/protocol fields, workspace registration and Assembly3D preview hooks.

Engine acceptance and robot acceptance are separate: an accurately reported unstable gait proves the engine can diagnose a failure, but does not satisfy the reference robot gait gate. A7 coordinates robot corrections until the gait gate passes.

### A4 Electronics and circuit simulation

Exclusive existing paths:

- `src/core/{pcb,boardCircuit,boardFiles,schematic}.ts`, `src/core/commands/{pcb,nets}.ts` and their tests.
- `src/server/{eda,board}/`, `eda/index.mjs`, `src/server/diagnostics/BoardAnalyzer.ts`, `src/server/mcp/{pcbTools,netTools}.ts`.
- `src/renderer/src/features/{board,wiring}/`.

Exclusive new paths: `src/server/kicad/`, `src/server/mcp/kicadTools.ts`, `src/core/circuitSimulation.ts`, `src/core/catalog/passives.ts`, `src/server/circuit-sim/`, `src/server/mcp/circuitTools.ts`, `src/renderer/src/features/circuit-sim/`, and tests within those areas. Package files in `eda/` remain A0-owned.

Tickets and completion:

1. EDA1 adopts A0's board accessor contract, then implements multiple boards and board-specific UI/MCP commands. Test independent placement, traces, vias, checks and undo for two boards. Merge/delete a global net and verify copper references on every board; removing a part clears all its placements. An asynchronous route on board A must never apply to board B or a newer project. Preserve old MCP names with an optional explicit board ID and a deterministic compatibility default.
2. EDA2 proves one pinned stable KiCad Windows version: generate a small PCB and schematic, run CLI DRC/ERC and export Gerber/drill/BOM, and map findings to original part/net/board IDs. Test spaces in paths, missing installation, tool failure and timeout. tscircuit routing continues working when KiCad is absent. Open the generated files in KiCad and inspect fabrication geometry. Use IPC only for functions verified in that version.
3. EDA3 adds explicit cable connectors, passive component definitions and usable footprints needed by H1; export a schematic with matching pin/net references. Nets spanning boards need explicit connectors/harness endpoints. Copper is generated only for pads belonging to the requested board. For a supported KiCad import subset, show a change preview and apply through commands as one undoable change; reject unsupported edits before mutation.
4. CIR1 adds ngspice after the explicit component/model contract. Start with resistor, capacitor and voltage-source models. Test a known DC divider and RC transient against analytic results with declared tolerances, missing ground, unsupported components, cancellation and unsafe SPICE directives. Project/module input cannot include arbitrary host commands, file access or code models. Electrical simulation reports results from a source snapshot and never becomes a second editable circuit model.

Dependencies: mechanical gate; board schema migration by A0; A7 owns reference electronics and cross-domain fixtures; CIR1 follows EDA3. A4 converts net-merge copper retargeting in its own `src/core/commands/nets.ts` during consumer migration; A0 converts removal helpers in `commands/shared.ts`, checks and normalization in its own scope.

### A5 Code and firmware

Exclusive existing paths:

- `src/core/{sketch,programFlow,pinmap}.ts`, `src/core/commands/firmware.ts` and their tests.
- `src/server/firmware/`, `src/server/mcp/{firmwareTools,firmwareFileTools}.ts`.
- `src/renderer/src/features/code/`.

Exclusive new paths: `src/server/language/`, `src/server/firmware/behavior/`, `src/server/firmware/platformio/`, and tests within those areas. New Monaco language-client files stay in the Code feature folder.

Tickets and completion:

1. CODE1 adds clangd completion, diagnostics and go-to-definition using actual controller compiler flags/includes. Keep persistent language-server workspaces separate from temporary build folders. Test project headers, board headers, two independent controller targets, file edits from MCP, and server crash/restart. The editor remains usable when clangd is unavailable.
2. CODE2 adds serial monitoring and resolves build/upload issues uncovered by the integration fixtures. Test port selection, disconnect, build versus monitor ownership, compiler file/line mapping and two-controller isolation. Preserve the existing MCP approval path for flashing/installing tools. A real upload is accepted only with recorded hardware evidence; simulated checks are labelled accordingly.
3. CODE3 compiles FLOW1's supported graph into target-specific firmware with stable node/motion/joint mappings. One typed graph owns the behavior; generated files carry provenance and are not independently editable behavior sources. Unsupported nodes fail before generation. Compare studio execution traces with the generated runtime under the same event/time fixtures and compile the H1 target with its pinned toolchain. Cross-runtime trace verification requires an executable generated-runtime test, not a string snapshot.
4. CODE4 adds PlatformIO Core as a separate optional backend after the Arduino and CODE3 gates. Adopt it for an explicit second board/framework fixture, with build, diagnostics and guided programming parity. Retain Arduino CLI project compatibility. Theia/full IDE migration is outside this plan unless the product later needs an extension host.

Dependencies: mechanical gate and A0 controller/LSP contract for CODE1; FLOW1 and agreed behavior semantics before CODE3; EDA1 board-to-controller identities before showing per-board program relationships. A5 asks A7 to update sample firmware and never rewrites the H1 generator directly.

### A6 UI shell and details

Exclusive existing paths, after the current author's handoff:

- `docs/ui-mockup.html`, `docs/ui-mockup-v2.html`.
- `src/renderer/src/shell/`, `src/renderer/src/styles/`, `src/renderer/src/ui/`, `src/renderer/src/features/outline/`, `src/renderer/src/features/insight/`, `src/renderer/src/features/agent/`.
- `src/renderer/src/features/inspector/{Inspector,AssemblyInspector,ModuleInspector,NetInspector,PartCard}.tsx` and its `inspector.css`. `PartInspector` and `ProjectInspector` were deleted by the accepted redesign.
- Inspector sections `{Disclosure,BelongsTo,ModuleHeader,Pins,Specs,HowMade,Program,WiredTo}.tsx` in `src/renderer/src/features/inspector/sections/`.
- `src/renderer/src/features/robot/{CameraRig,Breadcrumb,RobotDock,ViewOffset}.tsx`, `src/renderer/src/three/theme.ts`.

Exclusive new paths: `src/renderer/src/theme/`, `src/renderer/src/features/system/` for system relationship composition, and local presentation components under the owned areas. Domain views and their inspector controls retain their A1/A2/A3/A4/A5 owners; A3 owns reusable flow components.

Tickets and completion:

1. UI1 is complete at `62211b3`: the owner reviewed and accepted the v2 mockup. Preserve it and record any future revision as a separate UI ticket. The initial UI2 shell, two themes and summary/details card are delivered. Remaining UI2 work is inner layout and narrow-window folding in Schematic, PCB, Code and Parts plus final all-workspace theme acceptance.
2. UI2 implements shared tokens and shell behavior. Selecting a part gives a compact summary; one action opens full details. Preserve domain inspector exports while changing the surrounding presentation. Theme persists across restart; geometry, warnings, selection, wiring, PCB and Monaco remain readable in both themes. A1 supplies mesh/material theme changes, A0 supplies Scene/Assembly3D/native-window hooks, A4 supplies board/wiring view changes, and A5 supplies Monaco changes inside their respective scopes. A6 requests those patches before theme acceptance.
3. UI3 composes system relationships from existing board/controller/firmware/behavior IDs, with domain data supplied by A4/A5 and flow components supplied by A3. Add clear links between related views without creating another project model. The inspector details show actual manufacturing and program data, including honest missing states.

Dependencies: UI1 handoff; A0 selection/theme/workspace hooks; domain interface contracts before inspector wiring; EDA1 and CODE3 for final system relationships. Shared styles must use feature-local selectors so a new flow or board rule does not change another workspace. Done requires inspected screenshots in both themes, keyboard/focus checks, all existing workspaces accessible, live agent activity visible and no routine control with an empty handler.

### A7 Reference robot and acceptance

Exclusive existing paths:

- `src/core/samples/hexapod/`, `src/core/testing/`, `src/server/samples/`, `src/server/mcp.e2e.test.ts`.
- `scripts/mcp-smoke.mjs`, `scripts/mcp-call.mjs`.

Exclusive new paths: `src/server/integration/` for cross-domain tests and fixtures, `docs/verification/`, `docs/releases/`. Existing domain tests remain with their domain owners. Existing screenshots are replaced only when the new result is verified and intentionally documented.

Tickets and completion:

1. QA1 records the baseline: typecheck, headless tests and read-only smoke when a running endpoint is available. Record versions and existing failures without rewriting tests to hide them. Add legacy-project, two-board and behavior fixtures when their contracts land.
2. QA2 verifies the mechanical gate with a fresh H1 generated by ordinary commands, no unintended interference, all declared joint travel, known clearance fixtures, catalog/custom picking, sketch dimension edit and constrained drag. Inspect an isolated window. Report numerical tolerance and intentional fits explicitly.
3. QA3 verifies MuJoCo gait results and coordinates H1 corrections through A1/A2/A3; updates the sample's geometry, wiring, boards, motions and firmware together as their contracts land. Match firmware geometry, channel mapping, joint limits and generated flow semantics. A reported gait failure leaves this gate open.
4. QA4 assembles the release evidence: full headless tests, serial production build, read-only MCP smoke, fresh-install/last-project reopen and inspected screenshots for every workspace in both themes. Verify portable CAD assets and per-board KiCad/Gerber outputs. Fabrication review and real flashing remain separate evidence rows; software generation alone does not mark them passed.
5. QA5 supplies a Windows packaging/release recipe and tests the installer after A0 adds the chosen packaging dependency/configuration. Verify replaceable engine assets and notices, local MCP, project persistence and optional-tool missing states. Installation tests use an isolated account/location, never overwrite the owner's active installation or projects.

A7 submits failures to the responsible domain agent instead of editing its implementation. A0 owns configuration and final acceptance. Domain agents provide the smallest sample-change request; A7 applies it so the reference robot has one writer.

## Shared contracts and dependencies

A0 freezes only the contracts needed by the next wave. The following are required semantics, not instructions to create all files or interfaces in advance.

| Contract | Producer and consumer | Required behavior |
| --- | --- | --- |
| Geometry snapshot | A1 to A2/A3 | Shape hash binds mesh, topology, center of mass and inertia about that center; document tensor frame/order and unit-density mm5 versus mass-scaled SI values; custom density/fill and known vendor-mass precedence are explicit; persist geometric references, keep caches derived |
| Distance query | A1 to diagnostics/UI | Distance in mm plus closest points and explicit failed/touching/overlap states; transform points consistently |
| Sketch solve | A2 to A1/UI | Stable entity/constraint IDs; solved/underconstrained/conflicting/failed status, DOF and conflict IDs; frame is origin/normal/xAxis in part coordinates with a right-handed 2D basis; no store write inside solver |
| Assembly solve | A2 to commands/A3 | Defined coordinate and joint conventions; failure keeps prior valid project; old mates still load; supported loops map to validated simulation constraints or fail explicitly before simulation |
| Simulation job | A3 to A0/UI | Source project ID/revision, immutable inputs, job status, frames and issues; cancellation; preview never commits project state |
| Board access and migration | A0 to A4/A5/A6/A7 | Stable board IDs, explicit members, deterministic legacy default and board-aware targets; a physical part belongs to at most one board unless an explicit exception is modeled; off-board/cabled controllers keep firmware targets; renderer selection is not an MCP default |
| Behavior and input mapping | A3 to A5/A6/A7 | Versioned typed graph, bounded actions, stable target/node IDs, deterministic timing and stop semantics shared by simulation and generated code; mapping edits are commands, runtime input does not persist poses |
| Controller toolchain | A5 to A0/A4/A6 | Controller part ID and board ID select target/configuration; generated/handwritten files distinguished; approvals and ports preserved |

Multi-board migration has an explicit sequence: A0 adds accessors while the legacy model still works; A4 converts EDA consumers and net-merge copper retargeting in its `commands/nets.ts`; A0 adapts `commands/shared.ts` removal helpers, checks, project tools and normalization; A7 converts fixtures; A0 switches persistence in one integrated change. Read legacy `pcb` on load, but persist a single authoritative board collection after migration. Never maintain independently editable `pcb` and `boards` copies. Keep old command/tool names; optional board IDs use a stable default. IDs already stored in projects are not renamed.

Async work captures project ID and revision before starting. Before applying a result, confirm both still match and the target still exists. Return a stale-result explanation otherwise. Use the same check for routing, solver edits, generated files and imported changes. Derived reports may remain visible only with a clear stale state. UI previews clear or recalculate after edits, project switches, deletions and disconnects.

## Execution waves

| Wave | Parallel allocations | Required exit evidence |
| --- | --- | --- |
| 0 | A0 INT1; existing A6 mockup work; A7 baseline in an isolated environment | Active ownership known, existing edits preserved, baseline and next contracts recorded |
| 1 | A1 CAD1/CAD2/CAD3; A2 CON1 then CON2/CON3a as dependencies land; A6 UI1 and UI2 shared shell/theme infrastructure | Mechanical gate: exact geometry, picking, clearance, portable assets and immutable geometry/inertia handoff, editable constrained sketch and constrained manipulation; solver decisions recorded |
| 1 verification | A7 QA2; A0 integrates; domain owners resolve failures sequentially | Mechanical gate accepted before Motion product expansion |
| 2 | A3 SIM1/SIM2/SIM3; A4 EDA1/EDA2; A5 CODE1/CODE2 | Dynamic simulation with diagnostics; isolated boards and KiCad evidence; working controller-specific language intelligence |
| 3 | A3 FLOW1/CTRL1; A4 EDA3 then CIR1; A5 CODE3 after flow contract | Flow execution/code trace parity, explicit connectors, electrical simulation fixtures |
| 4 | A6 UI2 final theme acceptance and UI3; A7 QA3/QA4; domain corrections in the remaining slot | H1 end-to-end acceptance; all views in both themes/read-only MCP/build verified |
| 5 | A2 CON3b, A5 CODE4 and A7 QA5 as separate follow-on tickets; A0 integrates | Gated general assembly constraints, optional PlatformIO adapter and tested Windows package |

Within a wave, ticket dependencies still apply. Wave 3 CODE3 starts after FLOW1 semantics and a working fixture are delivered, even if A5 begins by preparing its target adapter. CON1 may run before CAD1 because it writes only its isolated spike scope. A failed candidate gate triggers a bounded alternative evaluation and keeps its dependent feature open; do not fill the gap with a home-grown solver.

UI2's Wave 1 delivery is the shared shell/theme infrastructure. Its final all-workspace dark/light acceptance occurs in Wave 4 after A4's board/wiring and A5's Monaco patches, so it does not block the mechanical gate on later domain work.

The mechanical gate covers supported tree assemblies and CON3a. A failed Ondsel spike leaves CON3b open for Wave 5; it does not block that narrower gate. A failed PlaneGCS spike blocks CON2 and therefore the mechanical gate until an accepted established solver passes the same fixtures.

With four agent slots, A0 coordinates while at most three workers run. When A7 performs a gate, free a worker slot for it. With fewer agents, keep the same file ownership and execute roles sequentially. These waves define dependency order rather than calendar estimates.

## Collaboration and integration procedure

1. Before editing, the executor reads `AGENTS.md`, this plan and the touched domain. A0 records ticket, executor, baseline revision/diff, exact claimed paths, dependencies, expected contract changes, acceptance and test environment. Two claimed tickets must not own the same path.
2. Work in the existing domain structure. Add providers before callers in a live checkout. Make coherent, limited patches; do not rewrite entire shared files. Requests for another owner's file include the required behavior and a small proposed diff. That owner applies it, or A0 records a temporary exclusive handoff before the requester edits.
3. New tests stay under `src/` because the current Vitest configuration includes `src/**/*.test.ts`. Each domain runs its targeted tests and typecheck. A7 adds cross-domain tests; each implementation change includes the relevant command/MCP behavior checks.
4. Deliver a handoff containing ticket, the exact changed/new files and diff belonging to that ticket, commands/tools/schema affected, tests with outcomes, screenshots where relevant, licence/runtime artifacts for new engines, remaining limitations and exact next dependency. Exclude other agents' dirty changes. A0 rereads the current diff before applying a handoff; a changed baseline requires reconciliation with its owner rather than overwriting a whole file. Only A0 moves Review to Integrated and updates shared product status in `AGENTS.md`.
5. A0 reviews dependencies, integrates sequentially, runs the appropriate gate and records full `run_checks` findings. Existing diagnostics deltas use shared state; a delta response alone is insufficient evidence when several design agents use MCP.
6. Preserve unrelated changes. No `git reset`, `git clean`, broad restore, automatic stash, deletion of user/demo project files, automatic commits or pushes. Commit/push remains subject to the owner's existing rule. A role reservation cannot authorize overwriting an external agent's work.

Use one A0-owned dev process in the live checkout. Domain workers use `.worktrees/a1-cad`, `.worktrees/a4-kicad` and `.worktrees/a5-clangd`, each based on committed UI baseline `62211b3`; A0 copies only each accepted provider/handoff into the live tree. Dependency/tool junctions are read-only to workers; A0 alone changes shared packages. Current Vite uses fixed port 5173; `out/` is shared by dev and production builds in the live checkout. Do not start parallel default dev/build processes there. Run production builds in a recorded isolated checkout. Worker changes do not enter the live window before integration.

For independent runtime checks, A0 first makes renderer port/URL and output location configurable in the integration scope, or provides a separate verification checkout. Give every run its own data directory and verify its actual MCP URL; the server can choose a later port if the requested one is occupied. The default sandbox still reads the shared renderer and build, so changing only its MCP port/data directory does not isolate code. Record the source checkout, renderer URL, build path, data directory and actual MCP URL for acceptance runs.

After shell/store/server integration, capture and inspect the actual window. A loading or blank owner's window takes immediate priority. Use isolated projects for mutation tests; the owner's endpoint permits only the read-only smoke during verification. Keep hardware actions on the existing guided approval path.

## Completion and release evidence

A ticket is done when its domain implementation, command, MCP, local UI where applicable and meaningful tests meet its listed acceptance criteria. A passed build alone is insufficient. A spike is done when its decision is reproducible; its dependent feature remains separately open.

For each gate, A7 records the source baseline, engine/toolchain versions, commands and results, diagnostics, visual evidence and unresolved issues in `docs/verification/`. Required final evidence is:

- `npm run typecheck`, relevant targeted tests and the complete `npm test` suite.
- A serial `npm run build` in the recorded isolated verification environment.
- Read-only `npm run mcp:smoke` against the verified endpoint.
- Fresh H1 generation through normal commands; CAD interference/travel/clearance results, dynamic gait findings, board-specific outputs and firmware build.
- Save/reopen, undo/redo, legacy-project migration, portable STEP assets and consistent state after MCP edits.
- Inspected dark/light screenshots for Robot, Motion, Controls, Schematic, PCB, Code and Parts, including executable flow views; no stuck loading state.
- Separate pass/pending/fail records for KiCad fabrication review, real board upload, mechanical fabrication and physical robot calibration. Do not call the robot hardware-validated until those checks have actual evidence.

## Upstream references

- [OCCT](https://github.com/Open-Cascade-SAS/OCCT) and [replicad](https://github.com/sgenoud/replicad).
- [FreeCAD PlaneGCS](https://github.com/FreeCAD/FreeCAD/blob/main/src/Mod/Sketcher/App/planegcs/GCS.h) and [FreeCAD OndselSolver](https://github.com/FreeCAD/OndselSolver).
- [Official MuJoCo WASM](https://github.com/google-deepmind/mujoco/blob/main/wasm/README.md).
- [KiCad CLI](https://docs.kicad.org/10.0/en/cli/cli.html), [KiCad IPC boundaries](https://dev-docs.kicad.org/en/apis-and-binding/ipc-api/for-addon-developers/index.html) and [tscircuit](https://github.com/tscircuit/tscircuit).
- [ngspice shared library](https://ngspice.sourceforge.io/shared.html).
- [Monaco](https://github.com/microsoft/monaco-editor), [clangd](https://clangd.llvm.org/), [Arduino CLI](https://github.com/arduino/arduino-cli) and [PlatformIO Core](https://docs.platformio.org/en/latest/core/index.html).
- [React Flow](https://github.com/xyflow/xyflow) and [XState](https://github.com/statelyai/xstate).
