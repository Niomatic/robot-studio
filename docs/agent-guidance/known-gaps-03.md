# Historically documented gaps, part 3

<!-- Original text follows. -->

- Brief 166's step S3a left open: the **rule check settings** are the robot's, one set — not per board or page —, and nothing
  says on the sheet that a rule is ignored; KiCad's exclusions of one violation are still not written. A **directive** is a pair
  or a length only: no other directive of Altium's (a net class written on the sheet as a flag, a "no ERC" marker, a
  parameter set), and it is not written into the KiCad schematic as a directive label — the board carries it to KiCad's PCB.
  Its tag is a drawing: it cannot be clicked or dragged, and the tags of very many nets on one page may not all find a free
  place. A pair's width and gaps are set where the board's pairs are edited (PCB → routing), not from the sheet. **Repeat**
  copies the selection N times on its page; the copies are not linked to the original (a change to one channel is not made in
  the others), and a design block cannot be kept to place in another project.
- Brief 166's second step (S2) left open: **ERC** runs on the whole robot only (not one page or board), keeps one result,
  is not run by itself after a change, and cannot exclude a violation (KiCad's exclusions are not written); a violation
  whose items KiCad does not tie to a pin or a part has no mark; the passive and signal pins the export marks as
  intentionally unused (the pin policy) are never reported open. **The frame** is placed round the page when it is saved in
  its dialog and does not move by itself afterwards (save it again, or `set_schematic_frame` without x and y); it cannot be
  dragged; the KiCad page keeps the paper size the export picks, not the frame's; the title block's fields are the
  project's, one set for every page. **Shapes** are two-point lines, arrows and rectangles — no polylines, circles, arcs or
  text in them, no colours or widths —, not copied with symbols nor selected by a box. **A bend** next to a pin keeps the
  pin's height; a bend cannot be deleted by itself (Route automatically starts the net over). **Net class** sets the class on
  the page's board only (a net that crosses boards has a class per board) and shows nothing on the sheet beyond the menu.
  Tried with the Browser pane's clicks in a sandbox, not with a real mouse in the owner's window.
- The schematic's touch-connections (brief 136): only a *dragged* or *turned* symbol connects by touch — a pin already resting on a wire from before stays unconnected
  until it is moved or wired; there is no undo of a single touch (Undo takes the move with it), no wire drawn to an
  empty place or left dangling, no junction placed where the person clicked (the router draws the join), and a
  supply net drawn as labels has no wire to rest on (rest on a pin of it). Still missing of what Altium's editor
  has: a wire tool that draws free wires, buses, a net label or a power port placed at a spot by hand (a net is drawn
  with labels at all its pins or none), annotation, KiCad's own ERC shown on the sheet (the sheet marks what the
  drawing shows wrongly and the studio's checks), and cross-probing that frames the part on the PCB (Show on the PCB
  selects it there and opens its board). Of brief 150's editing: turn and mirror of several symbols turn and flip each
  where it stands, one Undo step each; mirror is left for right only; the clipboard is this window's (another window
  or program does not get it) and is lost when the page reloads; a paste is one step but lands where the pointer was
  last over the sheet (beside the originals when the pointer is not over it); copies are placed in 3D by the rule of
  Ctrl+D (beside the originals along X), which can put them inside another part — the interference check says so; the
  copied nets are named NAME_2 even where a person would want the copies on the same signal (connect them); a net
  drawn as labels by choice is drawn so on every page, not on one; the box selects symbols, not wires; the marks
  are not drawn while symbols are dragged. Box select and the group drag were tried with the Browser pane's mouse, the
  right-button pan with pointer events sent from the page — not with a real mouse in the owner's Electron window.
- How a part is made (brief 137) is a first version, and it is **said, not yet judged**: nothing checks that a step can make what it is asked to — that a fit like H7 is reamed and not left as printed, that a laser can cut a hole that small in that sheet, that a mill reaches a pocket, that a printed thread is modelled at its tap drill (a thread is always modelled at its nominal diameter; in a print that leaves no material to cut it in). Those are the manufacturability checks of roadmap item 19, gap 2. A step names **round holes and shafts** only: a face that is milled, a slot, an edge that is bent are said in the step's words. A counterbore or a countersink is a step and the geometry the designer models, not a typed kind of hole; an insert is a step in words, not a part of the catalogue. Threads are metric, coarse from a table of 13 sizes and fine by their pitch; no tolerance class (6H), no inch threads. Stock is a form and its sizes — no standard thicknesses to choose from, no check that a rod or a block is large enough for the part, and only a laser-cut part is held to its sheet's thickness (a bent sheet-metal part is not). Materials have a name and a density: no strength, no price, and a name the list does not know is kept as written with its mass unknown. A print's settings — layers, walls, infill, the face on the bed — are words in its print step. A circuit board has no route. In the window the route is shown, not edited (agents write it); the Parts place and the Project place's part sheet do not show it yet. The owner's open project was brought up to the sample through MCP; another project made before this reports its made parts until their making is said. No workshop has made a part from these sheets.
- The Details panel (brief 129): an agent cannot open it for the person (`set_ui_state` has no `details`: it
  is that window's own state, like what the pills open), and each window has its own. The panel covers the
  right of the view: what lies under it is seen by turning or moving the view — the schematic does not pan a
  clicked symbol out from under it. The part alone in 3D is one more WebGL view while the panel is open
  (drawn only when something changes); a catalogue part is drawn there from its simple shapes, and a wire
  has no picture. Process and material are shown there, not chosen (the tolerance class is); fits on single
  holes are still set by agents. The tab is remembered from thing to thing, not across restarts. A hidden
  part cannot be right-clicked in 3D (the outline's menu and eye show it again); hiding several parts at
  once is left to the outline. In the System Overview a board or a device group has no details of its own (a
  click opens its sheet), and a bundle keeps its callout. The PCB's Properties became the Details panel there
  (brief 153: row "PCB details"); its own × still clears the selection, D does not open it, and the 3D board
  has no menu. Looked at
  in an isolated web sandbox with pointer events sent from the page — not in the owner's Electron window,
  and not with a real mouse.
- Windows (brief 115): a window of its own goes back by its button or by being closed — it cannot be dragged
  back onto the bar, windows do not dock into each other, split or carry tabs, and nothing but a place or one
  source file can be taken out (not the outline, the inspector, a sheet of the schematic, a board). A **real
  mouse drag across monitors in the desktop window has not been done by hand**: the gesture was driven by
  pointer events sent from the page in a browser sandbox, and the shell's part (a window under the cursor)
  through the socket (brief 46). What only the renderer's store holds is per window: a joint being dragged or
  a motion's moment shows in the window it is done in (the others show the stored pose), and so do the
  selected net, the selected sub-assembly and pick mode. A file's window is the editor alone — no compiler
  output or program steps, and "Open in Code" at a line goes to the Code place, not to that window; when its
  file is not in the open project it says so and stays open. The main window's own size and place are not
  remembered, its title does not name the project, and the window buttons' strip stays dark in the light
  theme (as before). In a plain browser the windows are popups of the page: one cannot be brought forward
  from another, and a view opened by typing its address cannot close itself. A window that is minimised is
  restored when an agent captures it. There is no key for taking a place out (Shift+click, or the agent).
- The Home page: a robot's picture is taken only when the person goes Home from a place
  with the 3D view (Robot, Motion, Controls) — a project switched from the project menu,
  by an agent or from Code keeps its older picture or none; the picture is whatever the
  view showed (a moment of a motion, an opened sub-assembly with the rest ghosted) and
  in the lighting of the theme it was taken in. There is no search, sorting, pinning or
  renaming in the recent list, and no folder view of the projects folder (the Project
  place shows the open project's own folder). A project folder moved by hand is "Not
  found" until it is opened again from its new place. What a recent project holds is read
  from its manifest's package; a project that was edited outside the studio while not open
  is read again only when its manifest changes.
- The Add dialog: one part per "Add" (no quantity, the dialog closes); a new part lands
  at the default spot, not where the person points; "New design" only leads to the
  Parts place; catalogue parts are previewed from their simple shapes; the dialog was
  tried in an isolated web sandbox, not in the owner's Electron window.
- Motions: played as kinematics with the body held still (in a walk the feet slide
  back where the real robot would move forward) — **not run in the physics engine**;
  the time line shows keyframes as marks only (no curve per joint, no dragging a
  keyframe to another time, no copy / paste); a keyframe recorded in the window always
  holds every joint; `check_motion` / "Test" runs on request, not after every change
  (about half a minute for the walk the first time); interpolation is linear in joint
  space; firmware is not generated from a motion.
- Joints: the automatic travel test moves one joint at a time (use `check_motion` for
  limbs that move together), the others where they stand: a jam that only a neighbour's
  pose causes is still an error — it names that joint, but the built pose is not tested
  as well to tell it apart from a fault of the design;
  fasteners are left out of it; there is no clearance (minimum distance) check, only
  interference; a part that is positioned but not mated to anything does not follow
  its joint.
- The reference hexapod: H1 remains a **carrier for purchased modules**, using sourced
  physical interfaces, real chassis mounting holes and the documented harness topology.
  It now ships a bottom GND plane, local top 3V3 copper and four mounting pour keepouts,
  its placements free (brief 184), with actual current KiCad fill and no native
  DRC findings or open connections. This is not hardware release approval: the
  Gerbers have not been reviewed by a person or sent to a fabricator; firmware has
  not been uploaded and nothing has been built or run on hardware. Servo direction
  signs and neutral trims still require calibration on a real robot. See
  `docs/verification/2026-11-15-pcb-zones.md` and the sample's engineering notes.
- CAD kernel limits: **the standard-part catalog is still drawn from simple shapes** (no
  STEP models are bundled; import them); a person can only edit solids through the
  parametric templates — free feature lists are edited by agents over MCP, there is no
  sketch / feature editor in the UI; faces can be picked only on made parts (catalog
  parts are drawn from simple shapes, not from the kernel's mesh), edges cannot be
  picked in the window yet (agents get them from `get_faces`), a picked face is not yet
  used to *start* a mate or a sketch, and the hole-or-shaft test assumes the cylinder
  has a round rim; no 3MF; STEP import
  brings geometry only (no names, colours, sub-assemblies, and no mate ports unless
  given); the wheel template (two materials) is still primitives.
- The project package (section 6d): the library is **live, not pinned** — a standard part this
  app knows is taken from the app, so a project opened by a later version follows that
  version's catalog, and nothing says which parts changed since it was saved; the folder is not
  watched — a file edited outside while the project is open is not taken in, and is written
  over the next time that part of the project changes (edit the files with the app closed);
  a save is many files, each written whole but not all at once — a crash in the middle leaves
  some new and some old, which the reader mends like any dangling reference; an imported model
  that no part uses any more stays in `assets/models` (it is no longer listed, and not exported);
  display meshes are not in the package (rebuilt on first use); the multi-board work's keys
  (`boards`, `schematicAppearance`, `schematicOverview`) are given files of their own but each
  board's copper is not yet a file per board, and pictures embedded in them stay inside the JSON;
  a project can be exported but not saved as a second folder somewhere else; double-clicking
  `project.rsproj` or a `.robotstudio` file in Explorer does nothing yet (no installer registers them); in a browser
  tab Open… and Export… are off (no file dialog) — agents use `open_project` / `export_project`;
  an archive must be a plain zip (no zip64, no password); in the Project place a file cannot be
  renamed or deleted, and only a controller's source file can be edited (the rest are written
  from the project — they change through the places and the agents); a source file's outline
  is a light reading of what is written at the top level (a definition written unusually, a
  method inside a class, is not listed); the robot's picture on the manifest's page is the one
  the Home page took (none until the person has gone Home from the 3D view); appearance.json
  and overview.json have no view of their own (they show the boards); the place was tried in
  an isolated web sandbox, not in the owner's Electron window.
- Constraints: a part is held by the first mate it was mounted with; a part mounted by
  two mates (a closed loop) is not solved; there is no "put it back on its mate" for a
  project that was edited before mates held; a part has to be selected before it
  can be dragged (a drag on anything else orbits the camera); Shift-drag places the
  grabbed point only (the foot's angle is whatever the joints give), in a plane facing
  the camera, and does not avoid collisions while dragging — the diagnostics report them
  afterwards; a group of parts fixed together is moved by its gizmo, not by its body.
- Hierarchy limits: copies of a sub-assembly are **independent** (editing one leg does
  not change the other five — there are no linked instances yet); a sub-assembly has no
  frame of its own and no numeric move field in the UI (gizmo and MCP only); the
  schematic and PCB views do not follow the opened sub-assembly.
- Firmware: **uploading has never been run against real hardware** (no board was
  connected when it was written); the RP2040 board package is allow-listed but was
  not installed or built here; no external (ISP / SWD) programmers; no PlatformIO.
- Running and deploying (brief 126): deploy was tried against this computer only (the
  connection refused) — **never against a real Raspberry Pi**; it copies, it does not start the
  program on the Pi (no remote run, no remote interpreter, no output from the Pi in the console);
  no virtual environments or packages to install (pip); a run is one file of one controller with
  its controller's files, not a configuration with arguments or environment; the colouring is
  Monaco's grammars extended, not VS Code's TextMate grammars (they need a download).
- The Code place (brief 116): **no language server for Python** (the Raspberry Pi's code
  has colours, the light outline and Find in Files, not completion, usages or checks —
  phase C7, basedpyright); the serial monitor was tried against a stand-in process only,
  never a real board, and has no plotter or timestamps; there is no terminal, no
  debugger, no split editor, no call or type hierarchy, no workspace-wide symbol search
  from clangd (Go to Symbol reads the files lightly), no Replace in Files, no Switcher
  (Ctrl+Tab opens Recent Files); syntax colours are Monaco's Monarch grammar with clangd's
  semantic tokens over it, not VS Code's TextMate grammars (phase C4 of the plan); a
  rename refuses the generated pin map (rename the net) and edits only the controller's
  own files; who changed which line is kept by the window for the session — a reload
  forgets the teal and blue marks and what the Agent window can put back; agents read
  the serial monitor (`read_serial`) but never open a port or send; the keymap is
  JetBrains' only (no VS Code keymap to switch to); in a browser tab Chrome keeps Ctrl+W,
  Ctrl+N, Ctrl+T and Ctrl+Tab. The place was looked at in an isolated web sandbox with
  clangd in generic mode (no arduino-cli there), not in the owner's Electron window.
- STL / mesh import.
- Teardrops and via stitching (brief 151): no per-pad or per-via teardrop override, and no teardrops between two tracks of
  different widths (KiCad's track-to-track target); teardrops exist only in a current fill — a stale board shows none, and
  the router does not see them (KiCad's PNS does not either). Stitching fills a net's whole poured area: no stitching inside
  a drawn area only, no via fence (shielding) along a net or round an antenna, no thermal or tented-via choice, no editing of
  single stitching vias in the window (an agent removes vias like any copper), and nothing restitches by itself after the
  route changes — a router that moves a stitching via turns it into an ordinary via, and KiCad's DRC reports any that a
  later change put in the way. Big boards are slow: each round of stitching is a KiCad fill and DRC (H1: about 5 s). The
  panel was driven with events sent from the page in an offscreen window — not with a real mouse in the owner's window.
- Region picking and adding (brief 159): the region's corners cannot be dragged on the board yet (Edit outline does that); a
  via added from the menu is placed as asked and checked after, not routed into; holes are non-plated mounting holes only (a
  plated hole is a via of a large drill); a picked region is not moved as a whole by dragging.
- Net names on the copper (brief 165): one name per straight piece of track, at its middle — a long piece is not named again
  along it, and a piece shorter than its name is not named; names are not culled to the screen (a large board zoomed in draws
  them all); pours are not named.
- Drills (brief 164): only the board's mounting holes are moved as holes; several are not picked together, and a hole's place
  is not snapped to anything but a 0.5 mm grid. A mounting hole moved leaves behind what was made for it elsewhere — a keepout
  round it (H1's mounting keepouts), the hole in the robot's 3D carrier (drawn by the sample's code) —, and the regions go out
  of date. The drill map is drawn from the board's data, not from KiCad's drill files; no slots, no back-drills, no blind or
  buried vias, no tool list of a house's drill sizes.
- Board outline as a layer (brief 161): no arcs or curves of a person's own beyond a rounded corner (an arc is many corners); a
  cutout drawn by its corners has no radius per corner; dragging snaps to 0.5 mm with no Shift for finer; several corners are
  not selected or moved together; the fabrication drawing's generated dimensions do not follow a new outline until "Dimension
  the board and write its notes" is pressed again; Board setup's Shape card shows an outline of its own and keeps it but has no
  editor for it (the layer has). Moving the board's contents with the outline makes the regions' fill out of date (rebuilt
  when asked). Tried with pointer events sent from the page in an offscreen window — not with a real mouse.
- The current layer (briefs 162, 163): a copper layer's weight, use and colour are shown, not edited, in its panel (Board
  setup's Layer stack edits them); the layer panel is per window. Single layer mode is 2D only (the 3D board shows every
  layer); a silkscreen alone shows its ink, not where KiCad clips it at the mask; the mask's own openings are drawn from the
  pads' sizes, not from KiCad's plot. Tried with events sent from the page in an offscreen window — not with a real mouse.
- Realistic 3D board (brief 160): a lit view, not a renderer — no ray tracing, no reflections of the board in itself, and only
  as detailed as the models (catalogue bodies stay simple). In the light theme the studio is bright and a top view of a green
  board reads pale. It was not measured on a large board.
- Board shape (brief 159): an outline of its own is given by agents (or the file) — Board setup shows it and keeps it, but has
  no editor for its points; rounded corners and round windows reach KiCad as short lines, not arcs; the local check (tscircuit)
  knows the rectangle only, so a part placed in a cutout is found by KiCad's DRC; positions and regions are still checked
  against the box, not the outline.
- Measure (brief 159): point to point only — no edge to edge, no snapping to a track's edge, and a measurement is not kept.
- Pad mask and paste (brief 159): margins only — no paste ratio, no mask or paste of a shape other than the pad's, no
  window-pane stencil for a large thermal pad; set per pad of one part (no rule that sets them for every pad of a kind). The 2D
  and 3D views do not draw a pad's own mask expansion; the local Gerber writer has none (such a board is plotted by KiCad).
- Fabrication drawing (brief 159): dimensions are aligned ones between two points — no angular, radial or leader
  dimensions, no ordinate table, no drill table on the drawing (the drill map is its own PDF), no title block or sheet frame
  of ours (KiCad's border and title are used); text on the drawing is single lines, centred where it is placed; a dimension's
  ends do not follow the board when it is resized (make the drawing again). The notes are what the board holds — a finish,
  tolerances or an impedance requirement are written by a person or an agent.
- Scoped rules (brief 159): they only tighten (loosen with a net class); clearance and track width only — no via, hole,
  annular ring, length or skew rules in a scope, no rule between two areas, no query language of our own beyond the four
  scopes; an area is edited as a rectangle in the window (a polygon over MCP). KiCad's interactive router does not read them
  while routing (its preview may come closer), and Freerouting does not either: the gate after the route refuses what breaks
  them. An area rule is not drawn on the 3D board.
- Arranging components (brief 159): no rotation, flip or delete of a selection as a whole; align moves by courtyard boxes
  (a footprint with an odd courtyard aligns by its box); the copper joined to a moved part does not follow it; the box
  selects components, not copper or graphics.
- Regions rebuilt when asked (brief 158): a stale fill counts as copper for connectivity, so a ratsnest can say a pad is joined
  that a rebuild will cut off (the bar says the regions are out of date); a stale pour is not checked against a foreign track
  laid across it until the regions are rebuilt or KiCad's check is run; the local check knows no pours. The setting is the
  board's, not a person's preference; an agent's route on a manual board is not refilled either. In auto mode a failed
  background rebuild is not retried until the board changes.
- Region properties (brief 158): no hatched pours (a hatch is thousands of holes, past the polygon model's 256), no per-pad
  connection override, no thermal spoke count (KiCad has it as a rule), a pour is on one layer; a keepout's properties have no
  picture of what it keeps out per layer. The right-click menu of a region has nothing of its own yet.
- Rule check (brief 158): KiCad's full check without schematic parity (the fabrication package still runs that); results are
  kept while the server runs, not saved with the project; a violation's zones, footprints, holes and graphics are marked only
  by its mark, not outlined; KiCad's exclusions cannot be set from the window; up to 2000 violations are kept and 300 listed
  per rule. Tried with events sent from the page in an offscreen window, not with a real mouse.
- Fabrication outputs (brief 158): no fabrication drawing with dimensions, notes and the stack (Draftsman); ODB++ and IPC-2581
  were not opened in a CAM tool here, nor sent to a house.
- Layer stack (brief 156): no blind, buried or micro vias — every via passes through every copper layer, so a ten-layer board
  is a through-hole stack —, no odd counts in the board and nothing above ten copper layers (KiCad goes to 32; circuit-json
  names eight inner layers), no impedance calculation or controlled-impedance widths (εr and tan δ are passed to KiCad and the
  fabricator, nothing computes with them), no copper roughness, no flexible or rigid-flex stacks, no stack templates of board
  houses, no plating thickness, and no check that the stack is symmetrical. A plane layer is a label: its pour is made with
  set_pcb_zone like any other. A single-sided board's through-hole pads still have copper on both faces in KiCad and in 3D. The
  interactive native router (robot-pns.exe) took 2, 4 or 6 layers until its source was changed with this brief; the rebuilt
  runtime is in `.tools/kicad-pns` of the main checkout (`native/pns/build.ps1`) — a checkout that has not rebuilt it routes
  8 and 10 layers with Freerouting only. The editor was driven with clicks sent from the page, not a real mouse.
- PCB navigator (brief 156): a group cannot be renamed or reordered, a net cannot be dragged into a net class from the tree
  (net classes are edited in Board setup), which groups are folded is not remembered, and no group has a right-click menu.
- Silkscreen and solder mask (brief 155): no arcs (a line is straight segments), no dimensions, no images or logos from a
  picture, no text in a TrueType font, no bold or italic, no justification but centred, no keepout of silkscreen from copper
  as a rule of our own (KiCad's DRC reports silkscreen on an opening); no per-pad mask or paste override, no paste layer, no
  plugged or filled vias. Text is drawn in the window and in 3D in a system font, KiCad plots its stroke font: a text's
  length on the board can differ by some per cent, and its box in the window is estimated. A line or a polygon is moved and
  edited as a whole (no dragging of its corners), several graphics are not selected together in the window (agents move
  several), and nothing snaps to pads. Copying a board's graphics to another board is not built. The footprints' own
  silkscreen is the library's, not editable here. Tried with pointer events sent from the page in an offscreen window — not
  with a real mouse in the owner's window — and no board with these markings has been made.
- Background work (brief 154): **only the PCB's long work and the diagnostics are jobs yet** — autorouting (Freerouting), KiCad's
  checks and fabrication package, exports, the build folder, compiling and uploading firmware, the kernel's solids and
  drawings still run as before (in their workers or processes, but not in the list at the foot of the window, and not
  superseded). The window's places other than PCB were not measured; the Robot place's own drag and the schematic's are as
  they were. On the server's thread, a stored PCB edit still blocks up to ~0.25 s (validating the new fill several times,
  copies of the project, starting KiCad's processes — `spawn` is synchronous on Windows); the wires' physics (laying them)
  still runs in the server's thread — only their distance fields moved; the project is still sent to the windows whole
  after every change (~0.75 MB for H1, one ~55 ms frame). While a copper edit is previewed the pours are not drawn (their
  fill is of the board before it). A job's progress is the step it is on, not a measured share of KiCad's work. A native
  check of a preview cannot be stopped mid-way inside KiCad: superseding it stops waiting for it and kills nothing that
  stores. `compute-worker` exists after `npm run dev` is restarted; until then the fields are made in the server's
  thread. Measured with events sent from the page in an offscreen window and on a headless server — not with a real
  mouse in the owner's window.
- PCB details (brief 153): the pictures are drawings of the board's own data, not renders — a footprint is its pads,
  courtyard, silkscreen and holes, not its 3D model; the placement map and the board outline are not clickable (pick on
  the canvas); the via section is drawn at a fixed scale with the true ratio of land to hole, and the layers at their
  true depth, not the board's true width. Nothing in the panel is edited but what was editable before (a placement, its
  lock, a track's width, a via's size); a footprint's pads, the stack and the rules are edited in Board setup. A
  component's 3D model is not shown in the panel (the 3D board shows it). The tab is per window and not remembered across
  restarts. Looked at in an offscreen window with events sent from the page — not with a real mouse in the owner's window.
- Editing copper where it lies (brief 152): a width is set on one stored track at a time — KiCad commits most tracks as
  single segments, so in practice one segment —; copper cannot be multi-selected, a track's end on a pad or a via has no
  handle (it is not pulled off its pad), there is no Altium "break" of a segment into two by dragging its middle, and a
  corner moves at free angles with Highlight collisions (KiCad's free Drag), not at 45°. A press let go outside the window
  is not seen until the pointer comes back. KiCad's final check takes seconds on a board with pours and teardrops (5–15 s
  on H1); a line on the canvas says it is working. The cursor is an SVG of ours in 5° steps; where a system refuses image
  cursors the nearest standard one is shown. Tried with pointer events sent from the page in an offscreen window — not with
  a real mouse in the owner's window.
- Component marking (brief 168): marks are given by data (the catalogue, `define_module`); there is no footprint editor to draw
  them in the window, no arcs or circles as outlines of their own (a ring is a closed polyline), no fab-layer drawing of our own
  (KiCad gets the body's box on F.Fab), and the reference designator's place is chosen, not set. Pin names are those the module
  prints where known (the DevKitC, Pololu, Adafruit's JP3); the MPU-6050's second row is named after its pins. The IMU's axes
  are not marked: the chip's orientation on Adafruit's board was not read from a source. Silkscreen over a tented trace or a
  pour is allowed (it is under mask), as KiCad allows it.
- Region net names (brief 168): written in 2D only, for the layer being worked on, one per island; not in 3D or the Gerbers (a
  pour has no printed name), and an island's label can still fall under a module's silkscreen.
- Net under the pointer (brief 176): 2D only; not while routing or drawing (the net being routed is lit by the router); a pour does
  not light its net when the pointer is over its area alone — tracks, vias and pads do —; the copper of the net is not drawn
  thicker; no Ctrl+click to keep it lit (a net picked in the navigator stays lit). Real mouse moves were sent to an offscreen
  window, not made by hand in the owner's.
- MCP for boards (brief 170): a module's fields are replaced whole (`update_module` changes the whole footprint, not one pad);
  a user-library module written by hand among others in one file is not removed by `remove_module`; the native interactive
  router's tools stay session-based (begin / update / finish), not one call; nothing renames a part's reference designator.
- Component callout (brief 169): one component at a time (several selected show their small chips); the card is not hidden
  behind other parts and can lie over the picture of a neighbour; a net picked in the navigator still opens the 2D board (the 3D
  board draws no net); the facts are fixed (side, pads, nets) and agents cannot open a callout for the person.
- Flip (brief 168): routed copper stays where it was; a flipped part's tracks meet its other pads and must be routed again.
- PCB: no general SMT footprint editor, arbitrary board outline,
  general custom-rule expression editor, blind/buried/microvias, curved canonical tracks or
  impedance-qualified stackup. Actual KiCad Push & Shove, differential routing,
  length/skew tuning, native pours, typed keepouts, teardrops and via stitching are delivered alongside
  fabrication/assembly exports, stacks of 1 to 10 copper layers (brief 156), sourced physical pads/NPTH,
  native checks and interactive 3D. Precise upstream support, integration gaps and
  acceptance steps are in `docs/pcb-feature-coverage.md`; do not describe historical
  prototype limitations as current or imply the remaining queue is implemented.
- Schematic: board/page hierarchy and dedicated assembly-filtered device inventories;
  bounded orthogonal routing avoids bodies, annotations and unrelated leads, with exact
  named-label fallback for blocked connections; no buses; no KiCad schematic import.
  Wires drawn by hand (brief 114): a segment is dragged across itself only — a bend
  cannot be dragged on its own, there is no 45° or free-angle run, no break or slice, and
  a symbol dragged keeps its wires only by a corner at the pin (no rubber-band that keeps
  a run tidy); a wire cannot exist without a net (they draw nets, they never connect),
  and supplies and nets that leave the page are always labels. Hops are drawn on the
  horizontal wire of a crossing, between wires only (not over a label's stub). In the
  KiCad export (2026-11-15) the drawn wires keep the sheet's routes, but bends that are off
  the 100 mil grid move onto KiCad's connection grid (their order kept). A KiCad label at a
  pin is longer than the sheet's stub, so a wire that runs close past labelled pins crosses
  the label's outline (H1's PI_TO_ESP past WIFI_RF). A wired net is named by one global
  label at a free corner of its wires, which the sheet does not draw. A picture is a sheet
  image that stays put when its symbol is moved in KiCad. A net whose wires would touch
  another net or a pin in KiCad is exported with labels, and the export's warnings name it.
  The Export dialog (brief 120) exports one board or the whole robot, not a single page;
  PDF and SVG are plotted in KiCad's default colours and page size (no theme, no choice of
  pages, no DXF). The folder chosen is not remembered across restarts. In a browser no folder
  can be chosen (the export goes into the app's exports folder) and "Show in folder" is absent.
  Only one KiCad job runs at a time, so an export waits for a running check.
  A picture is shown on a module box only (not on a passive, a motor or a battery
  drawing), one per part or per group (there is no picture for a module kind), and not
  in the sheet's miniature on a list page. A module box without a picture keeps the
  older layout (its name and role under the box): the square-avatar header needs a
  picture. A title is cut to two lines and the module line to one; the large view on
  hover cannot be pinned open, and is not in the KiCad export (which places the picture
  in the avatar's square). Purchased module interiors are predefined, not
  editable circuit sheets. The initial lightweight standard library
  has eight sourced resistor/capacitor/connector variants; more footprints and parts
  remain follow-on work. Physical cable routing and a cable BOM are not inferred from
  the overview's electrical net bundles. List pages (brief 106): edit dates are kept from
  2026-11-14 on — a sheet or device untouched since then, and every sample (its code wrote
  it, nobody edited it), says "Not recorded"; a date says when, not who or what changed; a
  change to a part's 3D side or a module's definition elsewhere in the project is not a
  schematic edit unless it changes the part's pins. The list cannot be sorted, searched or
  rearranged, a row has no menu of its own (the navigator's has), the miniature leaves out
  text and net names, and the Batteries / Modules lists do not open the assembly-filtered
  views (agents still can, with `schematicAssemblyId`).
- The second redesign, what is still missing from the mock-up: Code keeps its
  earlier inner layout (its own tool rows and side panels) inside the
  new frame; panels do not fold away in a narrow window (the outline, Connections,
  Program); Motion has no list of motions as a card (a drop-down picks one); the 3D view
  has no Top / Front / Side buttons (the axes gizmo turns the view); catalog parts keep
  their colours in the light theme, where black parts read heavy. Schematic now has its
  own v4 inner layout and two-theme acceptance; production verification runs in the
  isolated checkout so it cannot overwrite the live `out/`.
