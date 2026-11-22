# Historically documented gaps, part 4

<!-- Original text follows. -->

- Controls: a control made in the window is made whole (the Add dialog has no way to
  change one afterwards — remove it and add it again, or ask the agent), and the dialog
  does not take the file and code of a command, only the board and the words; a key
  gives one control and a control has one input each (the outline shows controls with the
  same name and action as one row); a command a board handles moves nothing in control
  mode — and since brief 139 nothing says what would be sent (the panel lights the control that is given); how far the driven robot went, how much it leans and how hard its servos work are not shown anywhere any more (`simulate_motion` gives them to an agent); in control mode there is no way to a control's details or to Add, which are in the outline — leave it first; connections are records: nothing checks
  that the firmware listens on one, and nothing is sent over one; a stick is on or off (no speed from how far it is pushed); Test drive plays keyframe
  motions as kinematics unless Physics is on, and does not reach a real robot
  (the firmware already takes the same commands over Wi-Fi — nothing sends them yet);
  no control is exported into the firmware. The hints the Robot dock used to give in words (what a selected part moves with, why nothing can be dragged while a motion is shown) are gone with its line of text. Physics in control mode was tried in an isolated
  web sandbox with synthetic key events, not with a real gamepad in the owner's window.
- Motion flows: written by agents (no editor in the window); a step points at code by
  quoting it, so rewriting that code needs the step pointed again; the flow is not
  generated from the code, nor code from the flow; a motion is still keyframes — there
  is no motion driven by a speed command, as the firmware's gait is.
- The sequencer (brief 197): actions are not moved, stretched or made by dragging — agents write them (`set_motion_flow`); the
  time is not zoomed or scrolled (a long motion is drawn whole); poses are not dragged to another time; hovering an action does
  not light the parts it drives in 3D; a lane cannot be folded, renamed or reordered in the window; several start or end steps
  show the first of each; a step without a span is drawn across the whole motion, dashed. Its joints' curves are drawn from the
  keyframes, not from the firmware. With more lanes than fit, the bar grows to half the window and then scrolls. Looked at in a
  sandbox (an offscreen window, events sent from the page), not in the owner's window.
- The motion trace (brief 199): its points are found, not chosen — a person or an agent cannot name another point to trace (a
  knee, the body's middle); at most twelve. It is the motion as keyframes, played on the model with the body held still: the feet
  slide back where the real robot walks on, and the trace is that, not the path of a foot over the ground. Not drawn in control
  mode (the physics' real paths) nor exported. Looked at with events sent from the page, not in the owner's window.
- Grabbing the robot (brief 198): the band holds one point of one part; the hand moves in the plane facing the camera (no depth
  by the wheel while holding); parts do not touch each other in the physics model, so a held leg can be pulled through the body
  and the body through a leg; a wire cannot be held (it is not in the model); nothing of it is recorded or reaches an agent. Tried
  with events sent from the page in a sandbox, not with a real mouse in the owner's window.
- Windows installer / packaging (electron-builder). `npm run build` compiles, but no
  installer is produced.
- Unit tests for nets, mates, PCB, checks and the firmware commands (the tests cover
  the hierarchy, the kernel and one MCP end-to-end run).
- UI is English only.
- Parts drawn as copies (brief 175): **a draw call for every different shape and look** — a robot of thousands of parts that
  are all different (no two alike) gains nothing; three's `BatchedMesh` would draw different shapes of one material together
  and is not used. **While faces are picked every part is drawn by itself again**, on its exact solid, as before: Pick faces
  on a robot of thousands of parts mounts them all and is as slow as the view was. The part that shows its mounting points
  (the last one selected) is drawn by itself, with a draw for each port marker. What a pose change
  cost there — the wires' one mesh measured and sent whole, the pose of the whole robot worked out for one joint — is the
  next entry's. The clash
  markers are a draw each. A batch never gives room back while it lives; copies are not culled one by one (a batch is
  drawn whole when any of it is in view) and not sorted by depth (see-through copies are one colour, so it does not show).
  Measured in a sandbox on this machine's GPU with production React and made-up pointer events — not in the owner's
  Electron window, not on a weak or integrated GPU, and the few-thousand-part robot is copies of one leg, which flatters
  the number of batches (41): a real humanoid has more different shapes.
- The schematic's agent loop (brief 196): step A of `docs/schematic-agent-plan.md` without A4 — a page as a picture through MCP (an
  agent that looks still uses capture_view of a window). The placement places one part at a time by its connections, never moves the
  parts already there to make room, does not arrange a whole page (tidy_schematic still does, by columns), and does not choose which
  nets are wires and which labels; a new part given a place lands at the free place nearest it, not exactly there. The review knows
  nine rules: no check of a symbol's own writing against its own labels (an upright capacitor's GND label runs under its small
  picture), no measure of how far a part stands from what it connects to, nothing of the page's overall order (signal flow left to
  right). Labels and writing are estimated boxes, as the window draws them. B, C and D of the plan are not built.
- The electrical review (brief 196, B): eight rules, from what the modules state. Ordinary signal pins state no level: a part's level
  is its board's logicVoltage, else the lowest supply it is given — a module that shifts its levels (many breakouts do) is misjudged,
  which is why such findings are notes. No input-high threshold (a 3.3 V output into a 5 V CMOS input is not checked), no 5 V-tolerant
  pins, no level shifters understood, no voltage carried through a series part (a fuse, a switch, a diode's drop), no current of a
  board itself (only motors' stated currents count), no check of an LED's resistor, a crystal's capacitors, a regulator's input and
  output capacitors, or a reverse-polarity guard. Pull-ups on a bought board are not known (only said as possible). The findings are
  not marked on the sheet and not in the problems pill: they are in the Check panel and over MCP. Not exclusions: a finding cannot be
  waived and stays listed.
- Shown from elsewhere (brief 186): a part hidden inside others (a servo under the cover) is selected and framed, but only its
  callout's line and dot show where it is — nothing around it is faded. The framing is a jump, not an eased move, and frames the
  part where the project has it, not where a motion shown has it. The robot's callout is for the main window's Robot place (and a
  sub-assembly's window), not Motion; it stands on the part's bounds from its module's simple shapes, not on the kernel's solid. "See
  it on the PCB" rings a footprint in 2D only. Tried with events sent from the page in an offscreen window, not with a real mouse.
- A pose costs what moved (brief 175): **every joint at once on a large robot is still a step of 18–25 ms** (192 joints, 387
  wires — 25 ms and a frame of 15 with the wires as laid, two million vertices: nearly all of it building every tube again, and a frame in which every buffer goes) — the physics drive of such a
  robot, which was not run. The wires' colours are sent with their places although only the places change. A wire drawn
  along its route (until the server has laid it) changes its number of points as a joint turns — a corner is a point every
  ten degrees — and its bunch of 48 is then made anew. **On the 4,366-part robot old and new were timed one after the other
  in one page only with the wires along their routes**: its server could not lay the 387 wires then; with the wires as laid the
  merged code was timed alone, against numbers of the old code from before the work, taken in another page. A wire that
  keeps its shape while its new one is laid keeps it for as long as that takes — on that robot up to a minute, in which it
  is carried by its ties and may cross what moved into its way; and a wire the server cannot lay in a pose
  keeps the shape of the pose before, where it used to show its route.
  A joint turned by its ring and parts carried by the gizmo still have the view look under the pointer at every move
  (their handles need it); hovering and clicking parts is three's own test, a copy at a time, without a tree of boxes: a
  robot of far more different shapes than the test robot's was not tried. The instance matrices of a batch go whole when
  one copy moves (a few hundred kB for a leg). The server's `poseAt` callers (the joint and motion sweeps, wire laying)
  got the index but still make it anew for every call. Measured with made-up pointer events in a sandbox with
  production React — not with a real mouse in the owner's window, not in development React, not on a weak GPU.
- Wire laying that holds up (briefs 69, 154, 175): **the solver is as it was** — about a millisecond a point of wire, and a
  wire of some 300 points or more has not come to rest when its twelve rounds are used up (356 of the test robot's 387):
  it is laid as it lies then, still creeping by a few hundredths of a millimetre a step. **Nothing is kept across
  restarts**: a restarted app lays every wire again — a minute on that robot, on every restart of development. **What a
  wire depends on is the box of its ties**: a long wire that crosses the robot is laid again when anything inside that box
  moves — two joints of one leg moved laid 250 of the 387 again; a wire's own stretches would name far fewer solids.
  Every portion is told where all solids stand in every stage (1.3 MB and 5 ms of the server's thread a portion): fine for
  hundreds of wires, not measured for thousands. The first answer waits for the plan — 4 s on that robot after a restart,
  while the shapes are read and their distance grids made. A new pose of such a robot is megabytes of text to the window
  (3.6 MB for 387 wires, in three answers of 30–85 ms in the page); the window asks again every 0.7 s rather than being
  told. A wire that could not be laid is drawn along its route until a check tries it again, and nothing in the window
  says so. The laying cannot be stopped from the window. Up to four threads lay wires whatever else the machine is doing.
  **The joint-travel analysis holds the server's thread for ten to twelve seconds at start on that robot** (half a second
  to 0.8 s a joint, 11.5 s in all; `sweepOne` → `overlappingPairs`): found while measuring, not wire work, not mended —
  once a window's question waited 14 s behind it, and while it runs no portion is handed out. Tried on a stand-in robot
  (58 copies of one leg, every wire to the one body, the joints away from rest) in a sandbox, with a socket client and in
  the Browser pane — not in the owner's window; `check_wiring` with `motion` (eight more poses) was not run on it.
- Fluid Robot place (brief 175): not measured in the owner's Electron window with a real mouse (a sandbox with production
  React and events sent from the page; the development build the owner runs is slower by a constant factor). The server still sends the whole project after every
  change (0.8 MB for the hexapod: about 5 ms to write and 5 to read) — only what changed could be sent. A command itself
  takes 30–50 ms on the server's thread (the design rules, the autosave's packing, the copy to the windows). While the gizmo
  carries parts the wires stay where they were until it lets go; the Parts place, the Motion time line and the PCB's 3D board
  were not measured.
- Board in the robot (brief 181): the board's solid is its **substrate with its drills** — no copper, no vias, no silkscreen, no
  mask openings (the PCB place's 3D board shows those); vias are not drilled. A component is seated by its module's own
  geometry and `carrier_gap_mm`, not by the footprint's 3D models the PCB's 3D view uses, so the two views can differ in how a
  body looks. A component with no `seat` port (a module of a project saved before, an agent's own) is put on its site but not
  held: it follows the board at the next sync, not at once. A board's mounting to the robot is by its mounting holes only — the
  board is not moved when a hole it stands on moves on the PCB (what stands on the hole is). A board is in the robot once, and is
  not put there by itself when it is made (it is reported instead). After Undo across a sync the robot shows the board of the
  older PCB for the moment the job takes (a build already made is kept by hash, so usually well under a second). The trigger is
  "no connected window shows the PCB place": a window of its own left open on PCB holds the update back until Save or "Update
  now". Nothing in the PCB place itself says that the robot's board is waiting. The Parts place still lists a board's module
  among the custom parts (it is being reworked by another agent; the commands refuse every edit of it). The owner's open project was not migrated. The
  flow was tried with events sent from the page and over MCP in a sandbox — not with a real mouse in the owner's window; Ctrl+S in
  the PCB place was not pressed there, and the light theme of the board card and the Add list was not looked at.
- Hardware kinds (briefs 193, 194): a part that is no hardware — a plate, a bearing, a horn — has no icon, so the names of a
  sub-assembly do not all start at one place; the kinds are fourteen, chosen from a list (no picture of one's own as an icon:
  the avatar's picture stays on the schematic); the four new kinds have no illustration of their own on the schematic. Electronics
  is not grouped further — by the schematic's groups, as the owner said may come as an advanced setting —, and a sub-assembly that
  holds only electronics or covers has no row in the outline (it is opened from a part's hierarchy or the breadcrumb). Tried with
  events sent from the page in a sandbox, not with a real mouse in the owner's window.
- A board as one component (brief 189): what a board carries cannot be picked one by one in the robot — it is selected in the
  schematic, the PCB or by an agent —, nor moved off its board there (the PCB places it). The box stands
  where the board is and can go off the top of the view when the board is near it (it does not turn to stay inside). The move
  gizmo still appears on a selected board (it moves the board with what holds it, as before). Only the Robot place calls a board
  out — not Motion, control mode or a window of one sub-assembly. Tried with events sent from the page in a sandbox, not with a
  real mouse in the owner's window.
- Edited by itself (brief 175): the window of a part designed as features lists them and edits none (no feature editor,
  roadmap 3g); a bought part has nothing of its design to change there; changing the template a part is made from, its
  material or its process is done in Parts and in the Material tab, not in Shape; a dimension typed over is stored at once —
  there is no draft to try and discard (Undo takes it back). A wire has no window. The window of a sub-assembly shows it where
  it stands in the robot (not in a frame of its own), draws nothing of what is around it, and has no mates to the outside in
  view: a part whose mate reaches out of it is still held. Selection is shared with the main window, so a part picked there
  that this window does not draw shows nothing here. Opening is by the menu, the Details and agents: no key, no double-click
  into an editor, no tab bar that holds several editors in one window. In a plain browser an editor is a popup of the page.
  Looked at in a sandbox by address (`?view=assembly:A3`), not opened through the desktop shell.

