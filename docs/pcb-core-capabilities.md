# PCB core: actual integration and boundaries

Audited against the checkout and primary upstream sources on 2026-11-15. An engine's
own features are not automatically Robot Studio features. The PCB canvas is Robot
Studio's React/SVG/Three.js interface over the shared project, not an embedded KiCad
PCB Editor.

## Engines used here

| Engine | Pinned version | Responsibility in Robot Studio |
| --- | --- | --- |
| KiCad Push and Shove / meander placers | 10.0.8, source commit `e432beac2668303194ba2040274f9e5efe773fc0` | Actual C++ single-track Shove, Walk Around and Highlight collisions, differential routing, and single/pair length and signed-skew tuning in a separate local helper process. The host adapts the canonical board, rules, gestures and copper identity; it does not embed KiCad's editor. |
| KiCad CLI / Python | Installed 10.0.8; the zone provider requires matching CLI/Python 10.0.8; general CLI locator accepts 9+ | Actual native zone filling and contour extraction, DSN export/SES import, DRC, schematic ERC/parity, native fabrication and 3D exports. These checks and exports remain separate from the interactive routing process. |
| Freerouting | 2.5.0 JAR, GPL-3.0 | Local whole-board autorouting in a separate headless Java process. Its GUI, HTTP API, MCP server and cloud service are not used. |
| Eclipse Temurin | 25.0.5+8, Windows x64 | Pinned Java runtime for Freerouting; runtime executable and JAR hashes are verified before use. |
| `@tscircuit/core` / `@tscircuit/checks` | 0.0.2360 / 0.0.277, MIT | Circuit JSON infrastructure and local routing checks. Current automatic routing uses Freerouting, rather than the earlier tscircuit autorouter. |
| `circuit-json-to-kicad` / `circuit-json-to-gerber` | 0.0.275 / 0.0.123 | Native interchange and local Gerber generation; `kicadts` 0.0.53 supplies native configuration. |

The checkout has `.tools/kicad-pns/robot-pns.exe` built from the pinned upstream source,
`.tools/kicad/bin/kicad-cli.exe` reporting **10.0.8**, the Freerouting
2.5.0 JAR/runtime, and installed pinned EDA packages. These optional native tools are
located at runtime; their presence on this development machine does not imply that a
fresh installation includes them. Missing or mismatched routing tools fail explicitly.

Implementation: `native/pns/`, `src/server/pns/`, `src/server/eda/Eda.ts`, `eda/package.json`,
`src/server/eda/freerouting/{locator,route,pythonBridge,validate}.ts`,
`src/server/kicad/locator.ts`. Freerouting's supported exchange is DSN in, SES out;
the upstream CLI automates routing jobs. This is not a mouse-driven interactive route
session; interactive routing uses the separate native PNS provider.
[Freerouting project](https://github.com/freerouting/freerouting),
[CLI documentation](https://github.com/freerouting/freerouting/blob/master/docs/command_line_arguments.md),
[pinned release](https://github.com/freerouting/freerouting/releases/tag/v2.5.0).

## Capabilities represented by the shared model

| Area | Integrated | Boundary |
| --- | --- | --- |
| Boards and layers | Independent named physical boards; rectangular outlines; 2/4/6 copper layers; layer activation, visibility and isolation; shared 2D/3D copper. | No arbitrary outline editor or fabricator-qualified impedance stack. Selecting an internal layer does not create a power plane. |
| Pads and placement | Sourced THT carrier interfaces, real physical pad identities, supported round/oval/rectangular annular pads, duplicate logical contacts, rotations, top/bottom placement and NPTH. Persisted position locks protect pose/side/unplace, with shared MCP, CAS and Undo. | No SMT footprint authoring or general footprint editor. Model accuracy varies by sourced asset and is disclosed. |
| Interactive copper | Actual native KiCad single-track shove/walkaround/highlight, differential routing and single/pair length/skew tuning. Paired through-vias, posture, gesture Back/cancel, live tuning settings and native side flip. Full candidate validation, source lineage, rounded native length verification, independent local/native final checks and atomic Undo. | Differential gateways are 45 degrees; tuning uses chamfered straight segments. Single-track supports 45-degree/orthogonal posture and free angle in Highlight. Physical length is not propagation delay. Current host uses THT interfaces and rectangular boards; native extraction does not make the whole KiCad editor available. |
| Zones and keepouts | Saved net/layer polygon zones, holes, priority, thermal/solid connections, island settings and object-specific layer rule areas. Actual KiCad fill is shared by connectivity, 2D/3D, native checks and fabrication; native PNS/Freerouting respect applicable keepouts. Draw/edit/refill, locks, guarded Undo and MCP operations use one optional Zones panel. | Solid fills on the existing rectangular board model; no hatch patterns, shelf policy or per-pad thermal overrides. Stale fill is excluded from copper until refill. Ordinary pours remain passable during native routing and are refilled around new copper. |
| Net classes and visual setup | Saved explicit board-local membership, track min/preferred/max, clearance and inherited/custom through-via dimensions. Actual native PNS, project/custom rules, refill, DRC and DSN/SES enforce the same effective rules. Board Setup has a stable enlarged shell, six icon pages, actual isometric layer/dimension diagrams and class assignment previews, with CAS/Undo/MCP parity. | No class-name membership guessing, composite class inheritance, general custom-rule expression editor or impedance-qualified material stack. Existing copper is checked, not silently resized, when rules change. |
| Local checking | Installed tscircuit checks cover incompatible copper contacts/clearances, pads/vias/holes, width and board limits; Robot Studio computes actual open connections separately. Regional boards combine local geometry checks with full native KiCad DRC against actual filled copper, so a track connected through a plane is not falsely reported as dangling. | A local check is not the complete native KiCad DRC or a physical hardware qualification. Native manufacturing gates remain separate. |
| Automatic routing | Actual Freerouting copper, physical pads/holes/layers/rules; native KiCad DRC before storing; strict import identity/geometry validation and stale-design rejection. | Whole-board replacement; not interactive obstacle avoidance or selective rip-up in the canvas. No silent substitute route on native failure. |
| Fabrication and handoff | Gerber/drill, BOM/positions, portable native KiCad project with local libraries/models, native fabrication checks and STEP/GLB jobs. | Successful export alone is not evidence of electrical ratings, hardware operation or manufacturing approval. |

The checked geometric `pcb.path.add` path remains distinct from native PNS sessions.
Native gestures run on a private fork. The server validates every returned candidate,
preserves existing-copper provenance and untouched boards, rejects stale project or
catalog sources, rounds to canonical precision and checks connectivity/clearance before
an independent native KiCad DRC gate. A failed final gate restores the actual active
native draft from a bounded pre-finish checkpoint; a successful finish stores one
canonical command with matching UI/MCP operations.

Checks are reused from the installed open-source package, rather than implementing a
second DRC engine. Native shove and walkaround run KiCad's own C++ algorithms; snapping,
grid, markers and the compact contextual controls remain Robot Studio's UI.
[tscircuit checks](https://github.com/tscircuit/checks).

## Why IPC does not embed the native KiCad router

KiCad's own PCB Editor has shove, walk-around, collision highlighting, differential-pair
routing and length/skew tuning. Those are upstream editor capabilities, not functions
of `kicad-cli pcb drc`. [KiCad 10 PCB Editor manual](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html),
[KiCad 10 CLI manual](https://docs.kicad.org/10.0/en/cli/cli.html).

KiCad's official IPC documentation states that versions 9/10 communicate with a running
GUI; there is no supported standalone editing library. The documentation discusses
later headless support for KiCad 11, which is outside our pinned runtime.
[IPC developer documentation](https://dev-docs.kicad.org/en/apis-and-binding/ipc-api/for-addon-developers/index.html).

The KiCad 10 board IPC schema exposes item/layer operations and an interactive move
operation. It exposes no PNS start/update/shove/commit routing session. Its generic
`RunAction` mechanism explicitly carries an upstream warning that internal tool actions
are unstable and intended for prototyping. Starting an action in KiCad also does not
provide an embeddable Electron canvas. This conclusion is based on the published
schemas, rather than a claim that native router extraction is impossible.
[Board commands](https://raw.githubusercontent.com/KiCad/kicad-source-mirror/10.0/api/proto/board/board_commands.proto),
[Editor commands](https://raw.githubusercontent.com/KiCad/kicad-source-mirror/10.0/api/proto/common/commands/editor_commands.proto).

## Scope of the native integration

The native provider is a source build of the real pinned router. Its algorithms retain
their upstream implementation; the documented adaptations remove editor-only GUI,
preference and diagnostic-log dependencies and supply physical board metadata/rules.
The source checkout stays untouched. The reproducible Windows build, verified official
dependency pins, GPL notices, managed-runtime SHA256 manifest and actual helper-process
regressions live in `native/pns/` and `third_party/kicad-pns/`.
[Pinned upstream PNS source](https://github.com/KiCad/kicad-source-mirror/tree/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router).

The advanced integration now executes native differential routing and all three
native meander placers: single length, pair length and signed P-minus-N skew.
Pairs are explicit saved net identities and width/gap/via-gap rules; targets and
tolerances are saved independently. Native paired vias, Back/cancel, tuning-side
flip and live tuning settings share the checked atomic commit. Rounded canonical
copper is remeasured through actual native topology before target acceptance.
Differential gateways are 45 degrees. Measurements are physical centerline path
lengths with configured layer heights; propagation delay and die/package lengths
are not invented. Component placement locks are canonical, undoable and shared
with MCP. The default route bar is compact; Route/Pairs/Tuning settings open on
demand. See [advanced UI/service verification](verification/2026-11-15-native-routing-v2.md).

The current in-app editor still does **not** provide blind/buried/microvias,
teardrops, general SMD footprint authoring, arbitrary board
outlines or impedance-qualified routing.
No inactive imitation controls should imply otherwise.

The original KiCad DRAGGER is now integrated for connected segment Slide,
free-angle corner Drag and multilayer via Drag. Slide/via Drag can shove, walk
around or highlight; upstream free-angle corner Drag checks collisions with
Highlight. Vias do not have a Slide operation. Native preview, recoverable final
checks, source guards, current zone refill and one Undo are shared by UI and
`begin_native_pcb_drag`. H1's saved copper includes actual checked Drag and Slide.
Board units mm/mil/in convert presentation and entry while canonical geometry
remains mm/nm; changing units preserves current physical fill. Board Setup v2
uses perspective via/stack figures and the actual Electron caption safe area.
See [native editing/setup acceptance](verification/2026-11-15-pcb-drag-units.md).

The generated and shipped H1 uses a bottom GND plane, a local top 3V3 pour, four
mounting pour exclusions and eight position-locked components. Its real native
fill has zero native findings and zero open pad groups. The live owner's board
received these additions without replacing its existing copper or placements.
See [zone/UI/sample verification](verification/2026-11-15-pcb-zones.md),
[native zone research](pcb-zone-native-research.md) and the
[Altium/KiCad capability backlog](pcb-feature-coverage.md).

H1 also ships explicit Logic power and Control and data classes across its 29
board nets. Named classes are real KiCad project settings; min/max widths and
via minima/rings use actual scoped custom constraints. A larger foreign-net
clearance remains enforced even beside a relaxed differential-pair gap. See
[native class research](pcb-netclass-native-research.md) and
[visual setup/class acceptance](verification/2026-11-15-pcb-netclasses.md).

For those additional KiCad capabilities, the existing portable project remains the
external handoff; a general edit/import round trip into Robot Studio is not implemented.
Actual direct-native build and behavior evidence, including the H1 snapshot, is recorded
in [the native integration report](pcb-native-routing-research.md). UI and canonical
service verification remain separate checks from the helper's native regression suite.
