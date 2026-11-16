# Checked interactive PCB routing — 2026-11-14

Owner brief 105 prioritises functional routing, layers and accurate markers over
another rendering pass. The interaction study was written first in
`docs/pcb-routing-mockup-v5.html`. Engine responsibilities and primary upstream
evidence are recorded in `docs/pcb-core-capabilities.md`.

## Delivered behaviour

- Route starts and finishes on an actual net's pad, existing track or through-via.
  Track hits project onto the real segment; pad/via endpoints retain their exact
  coordinates. Only the free cursor uses the chosen grid.
- Labelled routing controls expose 45°, orthogonal or free legs, alternate bend,
  net-rule/preset/custom width, grid, enabled via destination, Back, Finish and
  Cancel. Space flips the elbow, V changes layer through a via, Backspace removes
  the last gesture, Enter finishes and Esc cancels the unfinished gesture.
- A complete multilayer path is one Undo/Redo operation. Width stays consistent
  after Back. Choosing a different via destination at the same point reuses the
  pending transition. The command also reuses existing same-net through-vias.
  Starting on an existing THT pad/via can change layer without drilling another via.
- Debounced previews and authoritative commits reuse the installed upstream EDA
  geometry checks in the worker. New foreign-copper/pad, NPTH, via and board-edge
  violations, or widths below the configured net minimum, block storage. Markers
  use the upstream location converted to board coordinates.
- Immutable snapshot/revision/catalog/copper guards reject results from a changed
  design. A failed rule check retains the route for correction. Existing physical
  violations are subtracted as a multiset, so an unrelated old defect does not
  prevent safe incremental repairs. The commit always checks again.
- `pcb.path.check` / `pcb.path.commit` share the same service as MCP
  `check_pcb_path` / `route_pcb_path`. Routing preferences are validated and exposed
  by `set_ui_state.pcbView`. Legacy low-level copper commands remain compatible.
- Diagnostics clear old markers/history immediately on a project switch. A source
  generation rejects old analyses after project or catalog changes. PCB canvas
  marks are withheld while their source checks are pending; the footer says so.

## Actual browser acceptance

All mutations used disposable port **7892**, data directories
`.tools/web-sandbox/data-PEPeTx` and `data-ZeTMEf`. Main port **7801** was read-only.
Tests did not control the owner's native mouse/keyboard or replace their open robot.

The four-layer fixture has four real two-pin headers, CONTROL/SENSOR nets, a
mounting hole and a deliberately invalid SENSOR trace through that hole. This
baseline defect is intentional: it proves unrelated existing defects do not block
safe work, rather than asserting that this fixture can be manufactured.

1. Started at J1.1 and drew across the wrong pad, SENSOR copper and NPTH. The
   preview blocked the route and marked the actual positions. MCP checked commit
   returned errors; saved copper was unchanged.
2. Drew CONTROL from exact J1.1 `[18.73,30]`, fixed a 45° elbow, changed width
   `.25 → .4 mm`, and used Backspace. Actual width stayed `.4 mm`.
3. Placed a via at `[25,40]` from top to inner1; Backspace restored top and removed
   the pending via. Repeated the transition, crossed SENSOR on another layer and
   finished on exact J2.1 `[68.73,30]`. CONTROL open connections changed **1 → 0**.
4. Undo removed both new traces and the via together; Redo restored all three.
   The unrelated SENSOR trace remained intact.
5. Started from a track midpoint and an existing via. Switching layer at that via
   retained one anchor. Finished a same-net branch on existing track copper.
6. Fixed a corner inside a footprint courtyard, proving its body no longer swallows
   route clicks. Enter on the focused Cancel button cancelled instead of committing.
7. Opened real H1: **111 pads, 127 traces, zero open connections**. A read-only
   checked candidate was accepted in roughly **0.4–0.7 s** including MCP/worker
   overhead on this machine. A visible +3V3 preview used the actual **1 mm width,
   .25 mm clearance and 1.9/1.2 mm via** rules and reported Rules · clear.
   Finish produced 128 traces; Undo restored 127.
8. Inspected dark/light H1 and the fixture. With Properties open the routing bar
   narrowed to **739 px**, wrapped its actions and had no horizontal overflow.
   Following fixture → H1, old marker count was **0**.

Screenshots:

- `pcb-routing-v5-blocked-dark.jpg`: real incompatible-copper/pad/hole markers.
- `pcb-routing-v5-complete-dark.jpg`, `pcb-routing-v5-complete-light.jpg`: actual
  committed top/inner1 path and through-via.
- `pcb-routing-v5-h1-dark.jpg`, `pcb-routing-v5-h1-light.jpg`: real H1 checked draft.
- `pcb-routing-v5-compact-dark.jpg`: reduced canvas with Properties open.
- `pcb-routing-v5-live-health.jpg`: read-only live desktop health capture.

## Automated verification

- Final full checkout suite: **800 passed, one optional skip, 144 test files**
  (four workers, 223 s; the checkout also contains concurrent Parts work).
- Final routing/geometry/view/diagnostics/EDA/MCP/WebSocket regression set:
  **42 passed in 10 files**. This includes source changes while checking,
  cross-layer clearance, all-layer through-vias, edge/NPTH/width rejection,
  physical baseline identities, duplicate via reuse and stale diagnostic sources.
- `npm run typecheck`: passed.
- Production build: passed in `.tools/verification/pcb-routing-v5-build`, with
  independent `out/` so the live build was untouched.
- Live read-only MCP smoke: passed, **145 tools**, H1 still 457 physical parts.
- Ponytail review found and resolved width-after-Back, courtyard hit interception,
  focused-button keys, Escape during save, diagnostic source races and duplicate
  in-place through-vias. An unused vertex-backstep helper was removed.

## Engineering boundary

This is checked manual routing. KiCad's native push/shove/walk-around router is not
embedded; differential-pair tuning, polygon pours, SMT authoring and blind/buried
vias remain absent. Freerouting is the existing local whole-board autorouter;
KiCad still supplies native manufacturing DRC/ERC/parity and output gates. A clear
incremental check does not certify a complete board or replace those gates.
No physical fabrication/programming, manufacturing order or external publication
was performed.
