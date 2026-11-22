### 5e. Background work (brief 154) — what every feature must keep

The window never waits for work, and the server's thread never does long work. Measure before and after: a change that
makes either stall is a defect (brief 28), and a stall is found by measuring, not by looking.

- **Budgets.** The window's thread does under ~8 ms of work per frame while something is dragged or hovered: a computation
  that grows with the design (connectivity, a ratsnest, checks, layouts) is cached by the identity of its inputs, made
  incremental or computed once per change of the stored project — never per pointer move. The server's thread never
  blocks for more than ~50 ms: computation goes to a worker thread (`WorkerHost` — the kernel, the EDA core, the physics,
  `ComputeApi` for pure functions), external tools run as child processes, and both are awaited.
- **Every long piece of work is a job** (`server/jobs/Jobs`): a key that names it (`pcb.fill:PCB1`, `pcb.edit:<session>`,
  `diagnostics`), a label the person reads, its progress (a share, or unknown) and what it is doing now. Starting a job of
  a key that runs **supersedes** it — the older one is aborted through its signal and its result is never stored — unless
  the work must not be torn halfway, which **queues** (`mode: 'queue'`: an edit being stored). Quick repeats are
  **debounced** (`debounceMs`): only the last runs. Work that the person may stop is `cancellable`.
- **No job is as large as the design.** Work that is done once for each of many things — a robot's wires laid, measured
  against the solids — is handed to a worker in portions of about a second (`server/wires/WireQueue`), each kept the
  moment it ends: a time limit is then for one portion, what is done survives whatever becomes of the rest, progress is
  real ("53 of 287"), whoever waits for one thing by name goes ahead of the queue, and a question is answered from what
  is there so far. A worker takes one request at a time and times it from when it starts on it (`threads/WorkerHost`):
  a request that runs too long fails alone. Try such work on a robot of thousands of parts before calling it done — as
  one job the hexapod's 39 wires took two seconds, and 387 long ones never finished.
- **Results are checked against their source.** A job works on a snapshot; what it stores is guarded by the revision or
  the physical source it started from (as fills, copper edits and checks are), so a superseded or stale answer is dropped
  and never shown as current.
- **Interactive previews coalesce:** one request in flight, the newest position waiting, older positions dropped
  (`NativeRouteClient`); a check of a preview is debounced in the window and superseded on the server.
- **What does not change is not worked out again.** Diagnostics keeps an analyzer's answer while its inputs
  (`Analyzer.depends`) are the same objects; native baselines (KiCad's DRC of the board before an edit) are kept per
  physical source and started while the person still drags; geometry of a pour is indexed once per polygon object.
- **The window shows it.** Jobs are broadcast to every window at most ten times a second; `BackgroundWork` shows the
  newest with its progress in the bar at the foot of the PCB and Code places and in the corner of the window elsewhere, a
  job that ends within 300 ms never shows, and a click lists every job with its time and a stop button where it may stop.
  Agents: `list_background_jobs`, `cancel_background_job`.
- **Drawings re-render only when what they draw changes:** a large SVG or 3D view is memoized, takes stable handlers
  (`ui/stable` `useStable`) and stable empty values (`NO_FINDINGS`, `NOTHING_CHANGED`), so a pointer moving over it updates
  a readout, not the drawing.

**The 3D view** (brief 175) — what keeps the Robot place fluid, and has to stay true:

- **A part is drawn once; a pose is written.** What draws a part is memoized and takes only what the part is and how it
  looks; where it stands is the pose layer's (`features/robot/pose/PoseLayer`), which tells whatever draws the part
  (`mount(id, put)`) the matrix it stands at — the part's own object, or its place among the copies of a batch. Whatever moves
  parts without storing — a joint dragged, a slider, a motion playing, the physics drive, the gizmo — goes through the layer
  (`showPoses`, `showMove`) and asks for a frame: no component is drawn again for it. Never pass a part's position as a prop
  of something that re-renders per pointer move, and never re-parent parts to move them.
- **Parts that are alike are one draw.** The parts of a view that are one module with one look are a batch
  (`features/robot/batch`): one instanced draw for each kind of material of the shape and one for its edges, whatever their
  number (`three/instances.ts`), so the draw calls follow the number of different shapes, not of parts. A part is drawn by
  itself (`PartObject`) only while it has to be: it shows its mounting points, or faces are being picked. So: a new way a
  part can look is a material in `three/display.ts` — it makes batches by itself — never a mesh per part; the part of a hit
  is asked of `partOfHit` (a copy has no object of its own: `userData.part` is only on a part drawn by itself, and a hit on
  a batch carries the copy's number); a hidden part is a copy in a batch that is not drawn, so the pointer still finds it;
  and anything new that is drawn once for every part (a marker, a label) is one more instanced draw, or it brings back a
  draw call a part.
- **The project keeps its objects.** What arrives from the server is told with the objects the window already has wherever
  nothing changed (`core/share.ts`), on the server too. So memoize on the piece that matters (`project.parts`, `project.mates`),
  not on `project`; a part that did not change is the same object, and a list nothing changed in is the same list.
- **A list draws the rows that changed.** The rows of the outline are memoized and ask the store themselves whether they are
  selected; handlers given to rows are stable. A state update in an effect that runs on every selection is asked only when
  something really changes.
- **Wires follow, as one mesh a bunch**: `RobotWires` alone re-renders for a pose, and a wire that lies as it did is not written again.
- **Wires follow as wires, within a budget; hidden, they cost nothing** (brief 207). While a pose changes, the wires tied to a
  part that moved are given a few steps of their physics in the window (`WireCarrier`, `layChain` without solids) — as long as
  no more than `FOLLOW_POINTS` points of wire move at once; beyond that they are carried as they lay. Whatever shows wires
  passes `active` to `useWireShapes`: with none shown nothing is asked of the server, and the server lays and checks nothing
  while the Wires group is hidden. A new thing that is computed for wires asks first whether wires are shown.
- **A pose costs what moved.** Where the parts stand in a pose is worked out from the pose before (`posedParts` on a
  `Kinematics` kept for the robot): only what the joints that changed carry, and every other part keeps the very object it
  had. Whoever follows a pose goes by those objects — the pose layer tells only the parts whose pose is another object,
  a wire is carried or routed again only when a part it is tied to is (`WireCarrier`), a tube that got the same list of
  points is not built — so never hand on a pose as fresh objects for parts that did not move, and never look a part up by
  going through the project's list (`partsById`). The wires' meshes keep a box for every tube: their bounds are those
  boxes put together (never `computeBoundingSphere`, which goes through every vertex), only the stretches that were written
  are sent (`addUpdateRange`, bounded by `sent`), and a ray is tried stretch by stretch (`rayHits`). A drag that follows the
  pointer by itself switches the view's own look under the pointer off for as long as it lasts (`setEvents`), or every
  pointer move is a ray through the whole robot. An answer of the server that comes in pieces replaces the wires it brings
  and leaves every other as it is shown (`heldAfter`): a wire is never dropped onto its route while its new shape is on the way.
- **The server's part.** Laying wires and testing them against the solids are jobs for the compute threads, a portion of wires at a time (`ComputeApi.layWires`,
  `clashWires`, `server/wires/WireQueue`; the shapes lie in shared memory, so a job copies none of them); the standing analysis runs in the physics
  thread. A command copies the project with `clonePlain`, not `structuredClone`.
- **Measured budgets** on the hexapod (480 parts, a sandbox with production React): a pointer move while a joint is dragged
  under 3 ms, a click on a part under 10 ms, a frame of the 3D view about a hundred draw calls and under 2 ms of the page's
  thread (106 draws with edges; 4,366 parts: 290 draws, 1.1 ms); a pose that changes — one joint, or a motion playing —
  a step under 1 ms and a frame that costs what any frame costs (4,366 parts, 387 wires: a step of 1–3 ms, the page's share
  of the frame 1.1 ms; a pointer move of a body drag 1.1 ms). A change that takes them back is a
  defect: count the draw calls of a view after changing what it draws (`docs/verification/robot-instancing-v1/`), and time
  a pose with old and new in one page (`docs/verification/robot-pose-v1/`).

### 5a. General

- Dark, dense, professional CAD/EDA look. Design tokens live in
  `src/renderer/src/styles/tokens.css`; use the variables, never hard-code colours.
- One accent colour for selection/primary actions, a second one reserved for
  agent/MCP activity so the owner can always see what an agent did.
- Every workspace has: a clear empty state that says what to do next, keyboard shortcuts
  for the frequent actions, and visible feedback for agent-driven changes.
- No modal dialogs for routine work. No layout jumps. No horizontal scrolling.
- **Undo and Redo belong to a place** (brief 191). Every change a window makes goes through the store's `dispatch`, which names the
  place in front (or the editor of its own); Ctrl+Z / Ctrl+Y step that place's history. A new place, or a new kind of window of
  its own, gets a history by being a place or an editor view (`core/history.ts`); a new kind of command an agent sends belongs to
  a place by `scopeOfCommand`. Never send a change to the server without its place.
- **Selecting a thing opens nothing** (brief 129). No card, panel or popover appears because
  something was clicked, and nothing that appears may move or resize the work behind it. A
  selection adds at most a few tools to the dock; what is known about the thing is shown when
  it is asked for — the dock's "Details", its right-click menu, a double-click — in a panel
  with tabs that lies over the edge of the view, visual rather than a list of fields. A new
  place does not get a card of its own because the others had one.
- **One way to move around, in every view** (brief 122): the wheel zooms; the wheel pressed and
  dragged pans — every flat sheet (schematic, System Overview, PCB) and every 3D view — wherever it
  is pressed, and never clicks or drags what is under it; the left button picks and drags. A flat
  view gets this from `ui/useSheetView`, a 3D view from `three/viewMouse` (`VIEW_MOUSE` on its
  controls): a new view uses them rather than handling the buttons itself.
- **The schematic's right-click adds** (brief 166). The empty sheet's menu opens with what can be added at that point —
  a resistor, a capacitor, an inductor, a catalogue component, a module, a note — and a part added so lands there (or as near
  as it can without covering a symbol or touching a pin); the view does not move for something already in view. A free pin's
  menu joins it to GND, a supply or a net by its name (`Connect to ▸`): that is how a power port or a net label is placed
  here. The navigator, the page tabs, the System overview and the list pages have menus of their own, Add first. A menu item
  that would make a menu long opens a submenu (`ui/ContextMenu` `submenu`).
- **KiCad's ERC is seen where it is** (brief 166, S2). Check (the dock, ⋮, the empty sheet's menu) opens a panel over the
  right of the sheet, where Details lies — one of the two at a time; the check runs as a background job on every page
  together, its violations are listed by rule, errors first, and marked at their pins on their pages while the schematic is
  as it was checked. A new kind of violation needs a word in `ERC_RULES`, not code in the window. How strict the check is
  belongs to the robot (the panel's settings, brief 166, S3): a new rule KiCad adds is a word in `ERC_DEFAULT_SEVERITIES`.
- **A part of KiCad's becomes the project's own** (brief 166, S3d). A symbol of KiCad's libraries, or of a schematic opened from
  KiCad, is made into a module of the project with its footprint: the project opens without KiCad, and nothing goes back to KiCad's
  files. What the studio cannot draw — a custom pad, a slot, a unit placed apart — is refused or said in words, never drawn as
  something else; a connection is never lost (an opened schematic's nets equal KiCad's, pin for pin).
- **A component is its pins by number** (brief 166, S3e). A component defined here joins each pin to the footprint's pad of
  its number; a pad without a pin cannot exist in the model and is left off the board — the window and the tools say so, and
  that a pin keeps it. A change to a component is one step for every part of it, and a pin it loses leaves its net, said
  before it is saved. Only a board component drawn as a box edits so: a module, a board or a motor is update_module's.
- **A part in several boxes is one part** (brief 166, S3g, brief 179). Its sub-components are a drawing: one part, one footprint, one
  reference, its boxes kept on its page inside one bundle that says so. Which pin is in which box is the module's or the project's
  symbol edit, never a copy of the part; where each box stands is the part's, from its first box, so what moves the part moves them all.
  Whatever reads a symbol's pins, strokes or bounds reads the whole part — `layout.units` is only for what draws or drags one box.
- **A design block is placed, never linked** (brief 166, S3f). Placing a block copies it into the project: its parts are the project's
  own, with designators of this project, and a change to the kept block reaches no project it was placed in. What it needs travels
  with it — the modules a project may lack, its supplies by name — and what it leaves out or cannot join is said, never guessed.
- **A symbol edit changes a drawing, never a module** (brief 166, S3c). Where a box's pins stand is kept per module in the
  project and applied by its lookup; the module, its pins' order and numbers (what KiCad numbers them by) and every
  connection stay as they are. Standard symbols keep their own drawing and turn instead — a connector too.
- **A bus draws, it never connects** (brief 166, S3b). A bus is a page's group of nets drawn as one line; a member's pins
  reach it through entries with its name instead of wires to each other, and KiCad gets a label of the name at each entry, so
  every piece stays one net. A net is on one bus of a page; a supply never is. A wire can take 45° corners (Shift+Space while
  drawing): the slant is drawn again between its bends, never dragged across itself.
- **A directive on the sheet is a rule of the board** (brief 166, S3). A differential pair or a length set from a wire is the
  board's routing rules — the record the PCB's router, tuning and checks read — never a second copy on the sheet; the sheet
  writes it on the wire, where it covers no symbol, label or other tag.
- **Right-click opens the context menu of what is under the pointer** (brief 123,
  `ui/ContextMenu`). What need not be at hand — rarer actions, settings — goes there instead of
  into a toolbar or a panel; the toolbar keeps what is used all the time. Whatever is added from now
  on puts its secondary actions in the context menu of the thing they act on.
- **Two choices are one button; more are a menu that explains** (brief 135). A setting with two values
  is one icon that a click switches, showing the value in effect. One with more opens a menu under its
  icon (`ui/ContextMenu`: an item's `detail` is a line under its name, `on` marks the one in effect),
  where every choice says in words what it does.
- **Tabs are the app's tabs** (brief 140, `ui/Tabs`): a name beside each icon, a blue line under the one in
  effect — as the top bar's places and the Details panel's tabs. A tab of another kind than the rest stands at
  the end of the row (`end`). A new row of tabs uses `Tabs`; it does not draw its own.
- **A switch that is on stands raised** (brief 142): the selected segment of a segmented control (`.seg`), a
  tool or icon button that is on, a chosen chip or card — `--switch-on-bg` (white in the light theme), the
  medium shadow `--switch-on-shadow`, its text and icon in `--accent`. Not a pale blue fill: that was the old
  look. A new switch takes these tokens; a tab keeps its line, a row of a list keeps its selection colour.
- **The rows of a form keep one grid** (brief 140): every step a label, then its control, 16 px under the one
  before; inputs and lists 34 px high; fields that stand side by side share the 10 px gap of the columns above
  them, so their edges meet one line. A dialog with a list of kinds on its left keeps one size while its kinds
  and tabs change: its fields scroll, the frame does not move under the pointer.
- **Regions are rebuilt when asked** (brief 158). An edit of copper never waits for KiCad to refill the pours unless the board
  is set to "Auto rebuild": the last fill stays drawn, lighter and hatched, and a bar at the top of the board says the regions
  are out of date, with "Rebuild regions" (B) and the Auto rebuild switch. Anything that changes copper or regions leaves them
  out of date this way; a new path that must be filled around before it is stored only does so on an auto board.
- **A rule violation is seen where it is** (brief 158). KiCad's check is a panel (Check, or the count in the status bar) and a
  layer of the board: the violating copper in `--pcb-violation` (Altium's green) — never in a layer's colour, which would hide
  it on that layer — a mark where the items come closest, and the rule beside the picked one. A new kind of violating item is a
  case in `core/pcbDrcCopper.ts`, which agents read too.
- **One layer is current, and the panel on the right is that layer's** (briefs 162, 163). The layer list and the status strip mark
  one layer; a click makes it current, a double-click opens its Properties, a right-click its menu, its eye shows or hides it.
  The layer panel shows what that layer alone has and does — never a setting of another layer beside it. Single layer mode
  shows the current layer as it is and greys everything else: whatever is drawn on the board belongs to a layer and is muted
  with `layers/layerView` when that layer is not the one shown. A new setting
  of a layer goes into that layer's own body in `features/board/layers` (or `outline/`), not into a panel that lists layers.
- **The board's outline is a layer, edited where it lies** (brief 161). Its corners, the + of its sides and its cutouts are
  handles while its layer is current and its panel open; a change to the cut never moves anything on the board — when the box
  moves, everything moves with it, the view too.
- **A region is picked where it lies, and the board's right-click adds** (brief 159). A click on a region's area where nothing
  else is picks it (again: the next region under it), the region under the pointer is outlined with its name, a double-click
  opens its properties, its right-click its own menu. The right-click of the board — and under a region's own items — adds at
  that point what a PCB has and a schematic need not: a pour, a keepout, a via, a mounting hole, text, a mask opening, a route,
  a measurement. A new thing a person adds on the board is one more item there, not a new toolbar button.
- **A scoped rule tightens, and KiCad judges it** (brief 159). A rule with a scope — nets, two net classes, layers, an area —
  asks more than the board's own rules, never less: the window's quick checks know the board's rules alone, so a looser rule
  would be refused by them before KiCad saw it. Every rule written for KiCad is built from checked pieces: one KiCad cannot
  read silently drops the whole file. A new kind of scope is a case in `core/pcbScopedRules.ts` and in
  `server/kicad/scopedRules.ts`, proved by a native test.
- **A selection is arranged as one step** (brief 159). Shift or Ctrl+click and a box drawn with Shift select components;
  dragging one of them moves all; the right-click of a selection aligns and distributes. Whatever acts on several components
  is one command (`pcb.place.many`, `pcb.align`), guarded by where each was, and a locked one refuses it by name.
- **The PCB navigator is a tree** (brief 156, `features/board/navigator`): each tab is groups — nets by what they carry or by
  their net class, components by kind or by side, layers as Copper, Silkscreen & mask and View objects — a group a head with
  its node, name, a line of what it holds and its count, folding open onto its rows on one line in the group's colour. A new
  list in the navigator is a grouping in `navTreeModel` drawn with `NavTreeGroup`; it does not draw a flat list of its own.
- **The stack is edited row by row** (brief 156, Board setup → Layer stack): from the top silkscreen to the bottom one, each
  row a band in its colour and as thick as it is; a click shows that layer's own settings on the right; + under a copper layer
  adds one, − takes an inner one out; Single-sided / Two layers / Multilayer and "Add 2 inner layers" change the whole. The
  board keeps its total thickness wherever it can.
- **The silkscreen and the solder mask are layers of the PCB** (brief 155): four rows under the copper in the Layers list
  and the status strip, each shown or hidden by its eye; a click makes it the layer drawn on. What is on them is drawn,
  picked, dragged, edited and locked as Altium does it, in the Silkscreen & mask panel and on the canvas; on a mask
  layer a graphic is an opening. A new kind of thing printed on a board or opened in its mask is a kind in
  `core/pcbGraphics.ts`, written by `server/kicad/boardGraphics.ts` — never drawn only in the window.
- **On the schematic, touching is connected** (brief 136). A pin that comes to rest on a pin, or on a wire, when its
  symbol is let go joins that net — the pins that will join are ringed while the symbol is dragged — and a wire or a
  label clicked while a connection is drawn from a pin takes that pin. So nothing may *look* connected that is not: a
  symbol that is only being added is put where none of its pins touches anything. Only a pin that is on no net yet
  joins by touch — two nets are never merged that way.
- **A two-terminal symbol turns** (brief 138): R turns the selected resistor, capacitor or inductor a quarter turn
  (Shift+R the other way), its right-click menu has the same. It turns where it stands; lying, it is written above
  and below itself. A connector turns too (brief 166, S3c); boxes of modules and devices keep upright.
- **A sheet is edited as in Altium** (brief 150). The left button on the empty sheet draws a box that selects — left to
  right what is wholly inside, right to left whatever it touches; Shift or Ctrl adds —, Shift / Ctrl+click toggles a
  symbol, and dragging one selected symbol moves the whole selection as one step, the wires drawn by hand between them
  with it. The right button pans (a right-click that does not move still opens the menu); the wheel pressed pans
  everywhere (brief 122). Keys: R turn, X mirror (left for right — its writing stays readable), Ctrl+C / Ctrl+V (at the
  pointer, onto any board's sheet) / Ctrl+D, Ctrl+A, Delete. A pin's right-click menu starts a connection from it and
  flags it "not connected" (an ×). Nothing a sheet shows may be other than it is: a pin resting on a pin or a wire it is
  not connected to is marked on the sheet with a ringed "!", as are the electrical checks of its parts and nets, and the
  dock counts them. A new editing action is a member of `useSheetEditing` and a command — never a branch in
  `app/shortcuts.ts` beyond naming its key.
- **A unit's box on the schematic is narrow** (brief 141): as wide as its longest pin name on each side, 220 with a
  picture, never more than `WIDE_BOX` (240). A pin is named with the label printed beside it on the board; what it is
  for goes into the module's description. Nothing is added to the side of a box or under it that would widen it.
- **A sheet shows every pin, and nothing arranges it** (brief 143): a schematic opens with all pins shown ("All
  pins" lit in its dock); "Connected pins" is the person's choice. The window has no Tidy or auto-arrange button.
- **The keys of the 3D view are SolidWorks'** (brief 144; `features/robot/keys/keymap.ts`). Where SolidWorks has a
  default key for something the 3D view does, that key does it: Ctrl+Z / Ctrl+Y, Ctrl+C / Ctrl+V, Del, Ctrl+1 … 7 the
  standard views and Ctrl+8 Normal To, Space the view orientation, Ctrl held or Ctrl+Space the View Selector (briefs 190, 192), F, Z / Shift+Z, the arrows (15°, Shift 90°, Ctrl
  moves), Tab / Shift+Tab hide and show under the pointer, S the shortcut bar, Shift+F10 the menu. A key is read by its
  Latin letter, or by where it is when the layout has none (a Persian layout). A new key of the 3D view is a row of that
  table — never a branch in `app/shortcuts.ts` — so it is also in the list `?` opens; one that SolidWorks has carries
  `sw`. Robot has them all, Motion all but those that build (A, the gizmo, P), control mode only those of the camera.
- UI text in English, short, sentence case.

---

