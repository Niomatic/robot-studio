# Native Net Classes and visual Board Setup

Owner briefs 127–128 · Windows x64 · 2026-11-15.

Named board-local Net Classes now reach actual KiCad PNS routing, native
project/custom rules, zone filling, DRC and Freerouting DSN/SES exchange. Board
Setup is an enlarged stable dialog with six icon pages, actual isometric layer
and dimension diagrams, visual width/clearance/via settings and explicit net
assignments. The [mockup](../pcb-board-setup-mockup.html) preceded implementation.

## One saved rule model

`pcb.netClasses` saves `{classes, assignments}`. A class has a stable ID and
friendly name, minimum/preferred/maximum track width, copper clearance and
optional paired through-via drill/diameter overrides. Assignments use actual
board-local net IDs, never name patterns. Missing classes preserve legacy
settings and source identities. Unassigned nets retain board signal/power and
via rules; different nets satisfy the larger applicable copper clearance.

`pcb.configure` and `set_pcb_configuration` replace/remove the complete class
value, with project/board scope and `expected.netClasses` CAS. One Undo restores
the previous definitions and assignments. Validation rejects malformed bounds,
unknown/duplicate membership and conflicting assignments during net merges.
Removed/reassigned members prune departed board references. Packages preserve
the same definitions and IDs.

Native `.kicad_pro` classes use literal assignments; scoped `.kicad_dru` rules
enforce actual width and via limits because a preferred width alone is not a
minimum/maximum constraint. A legal width below preference passes. The native
helper receives resolved integer-nanometre rules, enforces both pair members'
width limits and keeps foreign clearances despite a pair's mutual gap exception.
An older helper without `hello.netClasses` cannot route a board with assigned
foreign class rules.

Class floors are independent: choosing a smaller via in one class cannot weaken
another class or an unassigned net's diameter, drill or annular-copper limit.
Common paired vias satisfy both rings; a common diameter beyond the supported
5 mm limit fails explicitly while retaining the planar draft. Classified
one-pad obstacles retain their larger clearance during DSN planning. Many nets
sharing a class reuse a native definition rather than exhausting the class limit.

The final helper SHA256 is
`81024c21060fae6cee321bc230cce0f85f2d051b474fe326e704da4d846f7847`.
Upstream remains KiCad 10.0.8 at
`e432beac2668303194ba2040274f9e5efe773fc0`. See the
[native research and primary sources](../pcb-netclass-native-research.md).

Local checks use the lowest physical class thresholds; native checks enforce
each net's actual rules. Class-only edits invalidate diagnostic caches even when
the interchange geometry is identical. Checked manual paths use the preference
by default, accept the legal width range and run native class checking; native
and automatic candidates are checked before canonical storage. The route panel,
clearance artwork and manual via preview use the effective active net rules.

## Visual and functional UI acceptance

Board, Layer stack, Design rules, Net classes, Mounting holes and Engineering
share a fixed header/navigation/footer. Only content scrolls. Actual browser
measurements across every page and both themes found:

| Viewport | Dialog bounds | Footer | Overflow |
| --- | --- | --- | --- |
| 1280 × 720 | x/y 24/24; 1232 × 672, identical on all pages | y 629.333; height 66, identical | No page or navigation overflow |
| 960 × 760 | x/y 24/24; 912 × 712, identical on all pages | bottom 735.333, identical | No page or navigation overflow |

Blank dimensions disabled Apply, showed a useful error and unavailable preview,
and kept the footer fixed. A temporary four-layer/1.8 mm draft updated the actual
layer labels and calculated 0.5067 mm dielectric gaps; Cancel restored the saved
two-layer/1.6 mm board. Thickness exaggeration is stated on the isometric view.
The viewport override was reset after checking.

An actual private H1 UI edit changed Control preference to 0.3 mm, selected
0.4/0.6 mm class via dimensions, created Sensor signals and explicitly assigned
IMU_INT. An invalid maximum below minimum blocked Apply. Valid changes saved
three definitions and 29 assignments in one command; one Undo restored both
original classes and current fill. Redo restored the edits; **B** computed real
native fill. Copper remained 127 traces/one via with zero open connections.
The private project was then restored to the sample's original classes.

Evidence: [applied](2026-11-15-netclasses-ui-applied.json),
[one Undo](2026-11-15-netclasses-ui-undo.json),
[native refill](2026-11-15-netclasses-ui-refilled.json),
[pixel measurements](2026-11-15-netclasses-layout-bounds.json).

![Actual H1 layer stack](2026-11-15-netclasses-stackup-light.jpg)

![Saved H1 power class](2026-11-15-netclasses-h1-dark.jpg)

## H1 code, package and live update

The [sample factory](../../src/core/samples/hexapod/pcbNetClasses.ts) makes explicit
assignments from actual board nets and supply pin types. It does not invent
signals, timings or current ratings.

| Class | Nets | Minimum / preferred / maximum width | Clearance |
| --- | --- | --- | --- |
| Logic power · `POWER` | VBAT, +5V, +3V3, GND | 1 / 1 / 2 mm | 0.25 mm |
| Control and data · `CONTROL` | 25 actual control/data nets | 0.2 / 0.25 / 0.5 mm | 0.25 mm |

Both inherit the existing 1.2 mm drill / 1.9 mm diameter through-via settings.
The existing reference routing was retained only after matching its exact
geometry and checking the class-bearing board with actual KiCad: zero findings,
zero open connections and real GND/3V3 fill. The routing request identity and
native fill cache were promoted after those checks; `npm run samples` then
regenerated the package and passed all four shipped-sample tests.

The already open live H1 received only the guarded class settings and a native
refill. **All 127 traces, one via, component poses/locks, zones and keepouts were
preserved.** It has two classes, 29 assignments, current fill, zero native findings
and zero open connections. No sample/project replacement or desktop input was
used. The [live result](2026-11-15-netclasses-live-update.json) records these
checks; the live desktop and hot reload remain running.

## Verification

- Final full suite: **1,159 passed**, one optional skip; **222 test files**
  passed in 232.53 seconds (`vitest run --maxWorkers=3`).
- 69 direct native routing proofs passed, including all 59 previous cases.
- 131 focused server/native tests and 26 tests against the promoted runtime
  passed. Groups overlap and must not be added to a full-suite total.
- 81 targeted canonical/configuration/reference/history regressions passed.
- Actual manual class-path/native-cache integration tests passed.
- Board renderer: **194 tests passed** across 29 files; actual UI checks also
  completed, rather than treating markup tests as visual evidence.
- Typecheck and an isolated production build passed: 322 main and 4,218 renderer
  modules; live `out/` was untouched.
- Live read-only MCP smoke passed with 182 tools and the current 476-part H1.
- Independent review found and closed the manual via-preview mismatch and
  native diameter/annulus floor issues before live deployment.

Additional views: [visual rules](2026-11-15-netclasses-rules-light.jpg),
[compact setup](2026-11-15-netclasses-compact-light.jpg),
[four-layer draft](2026-11-15-netclasses-stackup-four-layer-draft.jpg).
The remaining professional capability queue is in the
[coverage audit](../pcb-feature-coverage.md).

No general custom-rule expression editor, composite class inheritance, arbitrary
board outline or fabricator-qualified impedance/material stack is introduced.
The isometric setup diagram represents the actual nominal stack; native 3D board
review remains a separate workspace mode. H1 has not been manufactured or tested
on physical hardware.
