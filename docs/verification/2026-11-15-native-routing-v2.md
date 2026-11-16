# Native differential routing, tuning and position locks

Owner briefs 111–113, Windows x64, 2026-11-15. Robot Studio uses the actual pinned
KiCad 10.0.8 differential router and three meander placers. No substitute pairing
or meander algorithm was written. The default PCB route controls are compact;
Route, Pairs and Tuning settings open on demand in one optional panel.

## Native engine and shared design

The exact upstream commit remains
`e432beac2668303194ba2040274f9e5efe773fc0`. Reproducible source/dependency builds,
GPL/copyright notices and runtime hash verification remain under `native/pns/`
and `third_party/kicad-pns/`. `hello.capabilities` reports the actual supported
modes, so an older verified helper cannot silently advertise new placers.
Final packaged executable SHA256:
`35783be398c1c0baef36a79c89b10f71c13ba18b1dfaf61e143e2bcc63c08778`.

The five modes are `single`, `differential`, `tune-length`, `tune-pair` and
`tune-skew`. Differential routing uses KiCad's real 45-degree gateways, including
paired through-vias, fixed corners, posture, Back, cancel and physical endpoints
on both P/N nets. Unsupported differential angles fail explicitly. Tuning operates
on existing source copper and supports live target/tolerance/spacing/amplitude
configuration and native side flip. Irrelevant angle/behavior controls are hidden
while tuning.

`pcb.routing` stores explicit pair identities, positive/negative net IDs,
width/gap/viaGap, per-net length targets and independent pair length/skew targets.
Pairs never come from a guessed net suffix. Configuration replacement uses
`expected.routing` CAS, with atomic Undo and package persistence. Net/member
removal prunes references instead of leaving invalid pair rules behind. Pair
editor saves advance their own expected source, while external edits remain
protected.

Native candidates retain all existing/changed copper and original source lineage.
Only eligible member copper can be added or tuned. Both actual differential
pad-pair connections are returned by native topology and checked independently.
The full canonical candidate is rounded exactly as storage rounds it, checked for
lost connections and local/native geometry violations, and independently
remeasured by a separate actual native helper before a tuning target can pass.
A failed gate stores nothing and restores the editable native gesture.

Pair length means max(P,N); both member lengths are also reported. Skew and its
target mean P minus N even when N is selected. Measurements use native topology,
pad/via clipping and configured layer elevations. These are physical copper path
lengths, not propagation delay or invented package/die distances.

## Consistent checks and output

Saved pair clearances are shared by interactive commit, whole-board diagnostics,
native checking and the portable `.kicad_dru` sidecar. KiCad's hard clearance floor
permits the smallest saved coupling gap while its Default netclass retains the
normal board clearance. Scoped symmetric rules affect the actual pair and either
member's via; they do not relax foreign-net spacing. All generated custom-rule
dimensions include explicit mm units.

Actual CLI regressions prove that a 0.15 mm pair gap can pass a board with normal
0.2 mm clearance, while an unrelated 0.18 mm gap still fails. Quoted/backslash net
names are checked against the real KiCad parser. Literal-left rule expressions
prevent wildcard-looking names from matching foreign nets. Names ambiguous under
KiCad's case-insensitive rule comparison, or unrepresentable trailing backslashes,
fail explicitly. A configured 0.4 mm via drill rejects a 0.3 mm via while allowing
the actual 0.3 mm component pad drill. Dangling/open connections stay reported.

## Placement locks and minimal UI

`pcb.placement.lock` / `set_pcb_placement_lock` freeze x/y, rotation, mount side and
unplace until explicitly unlocked. Effective lock state participates in placement
CAS, so a mid-drag lock cannot be bypassed. Autoplace and all routing preserve
existing locks. Saved packages, disk reopen and Undo/Redo retain them. Properties
has one compact Lock/Unlock button, pose inputs disable while locked, Components
shows a small lock icon and the canvas uses a stationary cursor for a locked body.

The route bar shows only operation, current net/width or native tuning result,
status and active actions. Settings replace Properties instead of stacking more
panels. Pair/rule editors and meander shape details are optional. Routing-panel
visibility and preferences have matching `set_ui_state.pcbView` fields; changing
them never edits physical geometry. At narrower widths the optional settings
panel temporarily takes the navigator's space, keeping the route actions visible.
The prior permanent canvas hint/specification rows were removed.

Interaction study before implementation:
[`pcb-routing-native-v2-mockup.html`](../pcb-routing-native-v2-mockup.html).

## Actual background acceptance

All mutations used isolated data on web backend 7892. The owner's live 7801
project was not replaced or used as a test fixture.

- Differential routing finished on the negative endpoint and connected both real
  pad pairs: two traces, zero open connections, zero local findings.
  [UI](2026-11-15-differential-ui-dark.jpg),
  [actual MCP/commit result](2026-11-15-differential-mcp.json).
- Single length tuning reached 80 mm; changing the active target to 82 mm
  recomputed the native meander, and Flip side changed its actual points. Finish
  stored 21 segments, zero open connections and zero local findings.
  [Native preview](2026-11-15-tune-length-preview-dark.jpg),
  [stored copper](2026-11-15-tune-length-committed-dark.jpg).
- Pair length tuning reported P = 80.000 mm and N = 80.000 mm in the UI.
  Finish stored 29 segments with zero open connections and zero local findings.
  [Preview](2026-11-15-tune-pair-preview-dark.jpg),
  [light-theme result](2026-11-15-tune-pair-committed-light.jpg).
- Skew tuning extended the shorter 70 mm member to its 75 mm companion,
  reporting P = N = 75.000 mm and P−N = 0 in the UI. Finish stored 13 segments,
  zero open connections and zero local findings.
  [Preview](2026-11-15-tune-skew-preview-dark.jpg),
  [result](2026-11-15-tune-skew-committed-dark.jpg).
- Actual MCP flows for all four advanced modes passed checked Finish and exact
  atomic Undo/Redo. Rounded native results: single 80.000191 mm; pair
  80.001009/80.001009 mm; skew −0.000285 mm at a zero target, all inside their
  explicit 0.1 mm tolerance.
  [Single](2026-11-15-tune-length-mcp.json),
  [pair](2026-11-15-tune-pair-mcp.json),
  [skew](2026-11-15-tune-skew-mcp.json).
- A locked component stayed at (5,10) through an actual canvas drag; Unlock made
  the same drag move it to (7,11.5), and Undo restored (5,10). Re-lock, disabled
  numeric fields and Components-row indicator were inspected.
  [Locked component](2026-11-15-component-position-locked.jpg).
- Two consecutive edits/saves of the same pair succeeded without remounting the
  editor; its saved name and selected pair remained synchronized.
- The final four-layer differential UI run exercised fixed corner → paired Via →
  Back → repeated Via → Finish. Back restored Top and removed both draft vias;
  repeating Via restored Inner 2. Finish stored eight traces and two real vias,
  with zero open connections and local findings. Undo removed the complete route;
  Redo restored all eight traces and both vias.
  [Paired via/Back](2026-11-15-differential-paired-via-back-dark.jpg).
- At 960 × 760, optional settings hid the navigator without covering the route
  actions or causing horizontal overflow. Both themes were inspected.
  [Compact layout](2026-11-15-routing-v2-compact-dark.jpg).
- A fresh isolated H1 opened with 111 pads, 127 traces and one via. A real +3V3
  native draft used its 1 mm net width; the compact bar and optional width field
  reflected that rule. Cancel preserved the original copper, zero opens and zero
  local findings. Both themes were inspected.
  [Minimal default](2026-11-15-routing-v2-h1-minimal-dark.jpg),
  [dark](2026-11-15-routing-v2-h1-dark.jpg),
  [light](2026-11-15-routing-v2-h1-light.jpg).

## Validation

The complete shared-checkout snapshot passed **1,010 tests**, with one optional
skip, in **185 files** (221.09 seconds, three workers). The final runtime passed
**51 actual native checks**, and the provider passed **106 tests in 14 files**
with no skips. The post-fix core/board/window suite passed **527 tests in 72 files**;
the latest focused intent/bar/anchor/window check passed **14 tests in four files**.
Typecheck passed. The final isolated production build passed with 298 main and
4,165 renderer modules. Production build verification writes only
`.tools/verification/pcb-native-routing-v2-build/`, never the live `out/` directory.

The final read-only live MCP smoke passed with 162 tools and the owner's
"Hexapod H1" project (461 parts). A current desktop capture showed the actual
Code workspace rendered normally, without a loading screen; the owner's current
workspace was preserved. [Live capture](2026-11-15-routing-v2-live-final.jpg).
The desktop dev instance remains running with current served code and the
owner's project. Only this task's private backend, docs server and hidden browser
tabs are closed after acceptance. Existing owner-project diagnostics remain
visible; this task does not claim to resolve unrelated robot findings.

## Boundaries

The current rectangular 2/4/6-layer THT model and through-vias remain the host
scope. Tuning emits the native chamfered geometry supported by canonical straight
segments. Curved copper, blind/buried/microvias, pours, arbitrary footprint
authoring and impedance/time-domain tuning are not exposed. Robot Studio locks
persist in its project; the external KiCad footprint editor's own lock flag is a
separate interchange feature.

See [native build/protocol](../../native/pns/README.md),
[source research](../pcb-native-routing-research.md) and
[core boundaries](../pcb-core-capabilities.md).
