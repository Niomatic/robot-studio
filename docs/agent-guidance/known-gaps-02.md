# Historically documented gaps, part 2

<!-- Original text follows. -->

- Material settings (brief 208): a setting is for a material and, for a laser or a mill, a thickness — not for one part, one
  nozzle or one spool's colour; a part's own print settings are the way to change one part. A printer's has one bed temperature
  (first layer and after alike) and one fan speed (its least and most alike: a profile's range is lost when it is set). A laser's,
  a mill's and a lathe's are shown to the person and written nowhere a machine reads: there is no laser or CAM file the studio
  makes, so nothing checks them against the machine (a power over what its tube does, a feed its spindle cannot take) and the
  build folder's files do not carry them. A print profile a setting names is checked against the slicer only while the slicer is
  installed. The window's form saves a whole setting; an agent's change shows in it at once and a change typed and not saved is
  lost when another arrives. The source is said, not checked: "tested" is the person's word. No setting has been run on a real
  machine here.
- Workshop: machines and calibration (brief 174): a machine is a few numbers — no bed shape other than a box, no margin for a
  skirt, clamps or a laser's frame (a part that only just fits is said to fit), a box turned by quarter turns only (not laid
  across a bed's diagonal), and nothing of speeds, temperatures, tools, spindle or a laser's power. "Upright" is a warning: the
  studio cannot tell whether a part can really be printed standing. The fit is told with the build, not as a design issue, so
  an agent's change is not answered with it at once — it reads get_build_plan or get_workshop. A calibration is one number
  for holes and one for outsides in the slicer (their mean): a slicer that takes more is not served, small holes are off by
  more than the mean, and nothing applies it — no file is compensated, and no check yet asks whether a toleranced hole would
  come out within its limits. Only printers are calibrated (a laser has its kerf as a number, typed in). The gauge is one
  size, for FDM; it does not measure Z, bridging, overhangs or flow. Nothing checks an agent's estimate against anything. The
  workshop is per computer and is not exported with a project; it has no Undo. Machines are not chosen per part — a shop's
  parts all go to one machine — and a workshop with two printers does not split the parts between them. The Workshop dialog
  was tried in an isolated web sandbox with events sent from the page, at 1280 px, not in the owner's Electron window;
  "Save the gauge" was tried through MCP and the tests, not through the desktop's save dialog. No gauge has been printed.
- Shops and process rules (brief 174): the rules are text for people and agents; only four are checks, and those look at
  what the part *says* (its tolerances, threads, steps and stock), not at its solid — walls, overhangs, bridges, corner
  radii, pocket depths, bend distances and hole sizes that no tolerance or step names are not measured (the kernel would
  have to: roadmap item 19, gap 2). A heat-set insert is a step in words and a hole modelled at the insert's size: it is
  not a part of the catalogue, so it is not on the shopping list and its screw mates onto the hole, not into a thread. The
  insert table is one maker's. Nothing estimates print time, filament length, machining time or cost; a shop has no
  capacity or queue; parts are not nested on a sheet or arranged on a bed. Bench tools are named only where the design
  types them (taps from threads, reamers from fits, drills from named holes): a press, a soldering iron or a countersink
  are in the step's words.
- Circuit boards in Make (briefs 174, 214): "Test" is a checklist from the rails and test points — no expected voltages (a rail's
  name is all it knows), no currents, no functional test, no programmed self-test, and nothing records that a board was
  ordered, soldered or tested (the dots say what is *ready*, not what was *done*). How a part is mounted is told from its
  pads and its category: a module is assumed to sit on headers. The parts list and positions are still our own CSV. The
  fabrication files in the build folder are the quick ones; KiCad's full package with its checks is written from the PCB
  place. With KiCad missing, a board that needs it stops the export of the make step (the steps before it are written). The guide
  of what goes where draws courtyards, silkscreen outlines and pads from the footprint — not the part's 3D body, its silkscreen
  marks (pin names, polarity bars) or the copper —, does not zoom or pan, and marks a polarised part only by its pad 1; a box
  ticked is kept in this computer's browser, not with the project, and the HTML page keeps none. It was looked at in an offscreen
  window, not printed on paper; nobody has soldered a board from it.
- Assembly steps (briefs 174, 214): written by agents — the window shows them and has no editor; a step's picture is its parts
  where they stand in the robot, from one angle (front-right, a little above), at the pose the robot stands in — no exploded
  view, no arrows, no zoom or turning (the sub-assembly and each part open by themselves in a window to be turned) —; no torque
  or thread-locker fields (they are words in the text), no sub-steps, and they are not played as an animation of the model.
  Which step is shown is kept while the window is open, not with the project; nothing is ticked off as done. Nothing checks that a step can be reached once the earlier ones are done, or that the screws a
  step needs are named (fasteners are listed in the kits, not held to a step). The derived order follows the hierarchy,
  which is not always the order of building (the hexapod's cover is a child of its body and so comes before its legs).
  The guide is a text file, not a PDF. The hexapod's twelve steps were written from the model, not from a build.
- Apps by platform (brief 174): the three platforms are labels — the studio does not build an Android or iOS app, run a
  web server or deploy anywhere by itself: a build or a deploy is the app's own script on this computer. There is no
  target to choose (which server, which phone), no credentials store, no log kept of a deploy, and still one job at a
  time. The example server and phone apps of the sandbox are not in the sample: the hexapod has only its remote.
- Build: no prices, shops or order links (the catalogue has none — the list says what and
  how many, not where); no 3MF among the make files (each part's drawing, and a laser-cut part's DXF outline, are
  written since brief 137); the board's assembly files are our
  own CSV, not a given house's template (JLCPCB's BOM / CPL columns); a compiled program
  goes into the export only when it was compiled in this session from the code it has now
  — Export does not compile; the window learns of an export an agent made only when the
  place is opened again; the folder chosen is not remembered across restarts; uploading
  through a programmer that is not a USB cable, and any maker's tool, were not tried — no
  catalogue controller needs one; the PDF list and printing were looked at as a picture
  (ImageMagick) and in a web sandbox, not printed on paper, and not in the owner's
  Electron window; nothing tracks what has been done (bought, printed, ordered, soldered).

- Apps & tools (extensions, brief 133): **agents add and change them; the window only runs and
  removes** — there is no dialog to make one, to edit its buttons or to add a file by hand. Its
  files are not listed or edited in the Code place (the Project place shows them, read only; a
  JavaScript or HTML file is shown without colours), have no language server, and are **not in
  the undo history**: Undo brings back what an extension is, not an older version of a file. An
  extension that is taken out leaves its folder in the project folder until somebody deletes it
  (or the agent passes `deleteFiles`); files in that folder which the extension does not list are
  never touched, so they can lie beside the listed ones. **One job at a time**: a control panel
  left open blocks Run, Deploy and every other button until it is stopped. A program's window is
  the program's own — it is not embedded in the studio, and the studio does not know when it is
  ready. An extension gets the project folder (`ROBOT_STUDIO_PROJECT`) but no address of the MCP
  server and no say in the design; an agent cannot open one step of Build for the person
  (`set_ui_state` only goes to Build). At most 2000 files per extension and 256 MB for all the
  extensions of a project together (the exported zip has to open again), so an
  operating-system image is not kept in the project — its extension fetches or builds it. The
  build folder takes an extension's files as they are (brief 174), without its picture. `.sh` needs a `sh` on the
  PATH and `.ps1` PowerShell; a batch script is given plain arguments only. The yes that lets an
  extension run is for its folder, not for its content: after it, a changed file runs
  without a new question (an agent's own `run_extension` asks every time). Nothing checks that an extension's description is true. Opening a file
  ("open") needs the desktop app. The hexapod's remote has **never driven a robot** (none is
  built), and its window was not opened in testing (brief 46) — its lines and its key logic were
  run. The place was looked at in an isolated web sandbox with clicks sent by element, not in the
  owner's Electron window; `.js` there ran on Node, in the desktop app it runs on Electron's.
- Physics: standing, a motion (`simulate_motion`) and the live drive in Controls are
  simulated on the robot description (package L2) — **simplified shapes.** A part made here
  collides as the convex hull of its solid, so a concave part (a bracket, a cover, a frame)
  fills its own inside: what sits in it is either in its body (no matter) or a neighbour
  across a joint, or the pair is kept apart for good as overlapping as built — such a pair
  then passes through each other (none on H1 or T2). No convex decomposition (V-HACD,
  CoACD). A tube collides as a solid cylinder, an extrusion as its hull; fasteners and wires
  do not collide and wires have no weight; closed loops are left out (package M2); the
  legacy servos are ideal position actuators with their catalogue stall torque. L3 adds explicit
  rotary actuator models and ideal IMU, joint-encoder and contact sensors. Stepper dynamics,
  backlash and camera simulation remain open;
  a body's inertia is computed in the server's thread (6 ms warm on H1, 32 ms on a robot of
  4,366 parts); the URDF has no exclusions (URDF cannot say them) and its velocity limit is
  10 rad/s where a servo states no speed; nothing of NVIDIA's has read either file yet
  (package L0); the robot is simulated where it is modelled, so a pose
  whose feet are off the ground "falls" by that distance. The live drive always starts
  from the pose all joints call 0, and its worker thread (`sim-worker`) exists only
  after `npm run dev` was restarted — until then it steps in the server's thread.
- The hexapod's cover: only the top is covered (the owner asked for no more), by one shell
  218 × 132 mm — it has not been printed, and a bed smaller than that needs it cut in
  two; it comes off with four screws (no clip or hinge), and it has no opening for a
  switch, a plug or a status light; whether it shades the camera is worked out from the
  model's numbers, not tested; the test of combined poses moves all legs alike (eighteen
  poses), not every leg by itself; the cover collides as the hull of its shell in the MuJoCo
  model, which fills the space under it (all in its own body). In the owner's open project the cover's standoffs are mated onto the
  board's screw holes with `flip` — the board module saved there has no `cover_post`
  ports, which the sample's has; the pose is the same.
- Standard groups:
  `min_bend_radius_mm` is what the wire physics bends a wire by, no more (a hose is not
  simulated as a hose); the Parts place and the BOM are not split by group; the view
  of the groups and what is unfolded in the outline are not remembered across restarts;
  a sub-assembly dragged in the outline keeps its place in every group (it has no group
  of its own).
- Wires as soft rods (brief 207): **wires pass through each other** — a wire is kept out of the solids, not out of other wires,
  so where two cross they are drawn through one another; they do not lie on the ground either. The stiffness is a rule of thumb
  (six times the tightest bend of the kind): a kind carries no stiffness of its own, and a silicone lead and a PVC one of the
  same bend radius lie alike. The chain has a point every 4 mm, so at a bend of 5 mm a wire still turns 46° a point (the tubes
  draw a smooth curve through it) and holds its bend limit within a fifth; 3–10 points of the hexapod's 3,550 are tighter than
  that, where two ties stand closer than the wire between them can loop. A chain at rest is up to 0.7 % longer or shorter than
  its wire. A few wires do not come quite to rest within the rounds they are given (they move 0.1–0.9 mm a step at the end):
  the shape is kept as it is, the same every time. A tie between two joints holds only loosely, and a wire with much to spare
  there still makes a narrow loop. **While a joint is dragged the wires know no solids**: following in the window is the wire
  alone, so a wire can pass through a part until the pose stands still and the server's shape comes (a visible step when the
  two differ); more than 1,500 points of wire moving at once — a motion playing on the whole robot, the physics drive — are
  carried the old way, stretched between their ties; a wire that was never laid yet is drawn along its route. Hidden wires are
  not checked, so `design_feedback` says nothing of a wire an agent lays while the group is hidden. Not measured on the large
  robot of 387 wires (its wires have more points now: slack is points), nor in the owner's Electron window with a real mouse;
  the light theme was not looked at. Wires still have no weight in the MuJoCo model.
- Wires: their physics is a relaxation on a grid, not a simulation in time. The solids
  are grids of 1.5 mm cells, so a wire lying against a part may sit up to about 0.75 mm
  into it (the check allows for that) and very thin features are coarse; wires do not
  touch each other or the ground, have no weight in the MuJoCo model, and no inertia (a
  wire settles, it does not swing). Laying costs about a millisecond a point of wire — the
  hexapod's 39 wires two seconds of one thread, 387 long ones three minutes — shared out
  between up to four threads a portion at a time; what was laid is kept in memory only, not
  across restarts: a restarted app lays every wire again. While a pose is
  changing the wires are not laid at all: they are carried by their ties, so a slack
  wire keeps its shape until the pose is still, and a motion that plays shows them that
  way throughout. A wire's automatic length adds up what each joint it crosses
  needs by itself: with several joints at their ends at once it can still be a few
  millimetres short — with all 18 joints of the hexapod at one end of their travel its
  tibia leads are 2–8 mm short, at the other end they cross the web of the hip bracket
  (the check says so in that pose; not asserted). The check after each change is in the
  pose the robot stands in; a motion is checked on request (`check_wiring` with
  `motion`), joint travel not at all. Not there: flat cable as a kind (every wire is
  drawn round; the camera's ribbon is missing), wires in the parts list (no cut list by
  kind and length), which nets a wire carries, a colour of its own, laying or re-tying a
  route in the window (routes are laid by agents and by the sample's code — the window
  shows, selects, hides, deletes, re-sizes, re-lengthens and settles a wire), dashes
  that run or any other animation of a wire (nothing is animated yet; the dashed look of
  briefs 70 and 71 was replaced by solid tubes, brief 72), ends of a tube that are closed
  (they are open: they sit in a plug or a part), a wire thinner than a pixel that stays
  visible when the view is far away. Wires made
  before brief 58 keep their ids (the owner's hexapod has CB1–CB23; new ones are W…).
  The wires were looked at in an isolated web sandbox, not in the owner's Electron window.
- Settling a wire mends a route, it does not design one: it adds ties where the line the
  wire was laid along is in a solid in the pose the robot stands in, each on the solid it
  ran through; it does not shorten a detour, tidy wires into a harness or look at other
  poses, and in a place shut in on every side it gives up and says what is left. A wire
  whose route is clear but which still lies in a solid (too much slack, too little
  length) is not mended by it: that takes a tie or another length.
- How the robot is drawn (brief 135): **Realistic is a lit view, not a renderer** — one key light with a soft shadow map (2048 px, blurred), ambient occlusion in screen space, reflections of a studio made of light panels; no ray tracing, no reflections of the robot in the floor or in itself, no depth of field, and it is only as detailed as the model (catalogue parts are still simple shapes). It draws the scene three times (shadows, colour, normals) and was not measured: on the hexapod it was fluent in the sandbox, a much larger robot or a weak GPU may not be. Its ambient-occlusion pass overrides a method three keeps to itself (`SolidAO` in `three/Studio.tsx`): look at the realistic display after upgrading three. The Home page's picture of a robot is taken without it. **Wireframe** is see-through: there is no style that hides the lines behind a body. A catalogue part's edges are worked out from its simple shapes (turns sharper than 30°), not from an exact solid; the wires are their tubes drawn flat and faint, not centre lines. **Isometric** is the parallel projection from where the view stands — there is no button for the corner view or for top / front / side (the axes gizmo turns the view); dragging a joint by its body, the Shift-drag of a limb and the gizmo's handles were not tried by hand in it. The Details panel's picture of a part, the Parts place's preview and the PCB's 3D board keep their own look; the styles have no keys; the bar's icons are not in control mode (it draws what was chosen). Looked at in an isolated web sandbox with events sent from the page — not in the owner's Electron window, and `capture_view` of a realistic view was not taken there.
- The view cube (brief 190): no small cube kept in a corner of the view (the axes stay there; the cube is on Ctrl held, Ctrl+Space
  and in the bar's dropdown); with something selected Ctrl is the selection's and holding it brings no cube; no way round its regions with the keyboard (Ctrl+1 … 8 and the menu's items are the keys); its size is a share of
  the view, not the robot's, and it stands round the point the view looks at, which after a pan is not the robot's middle; the
  wheel over the large cube's faces does not zoom; it rolls nothing — the view keeps +Z up, so from straight above it turns only
  about the vertical, and a drag down from there does nothing, as the orbit. Tried with events sent from the page in a sandbox,
  not with a real mouse in the owner's window.
- The keys of the 3D view (brief 144): not SolidWorks' Alt+arrows (turn in the plane of the screen: the view keeps +Z
  up, so it cannot roll), Ctrl+B / Ctrl+R (the studio rebuilds and redraws by
  itself), Enter (repeat the last command), the selection filters, nor the keys of sketches and drawings (the window has
  none). The keys cannot be changed by the person. Paste puts the copies beside the originals, not at the pointer, and
  copies neither the mates nor the wiring between the copied parts (a sub-assembly copied whole keeps its mates); what
  was copied stays in the window that copied it — another window or program does not get it. Tab hides parts, not wires
  (they are one mesh); Shift+Tab shows each part as an Undo step of its own. Normal To knows a picked face only while
  Pick faces is on. Tried with key events sent from the page in a sandbox — not with a keyboard in the owner's Electron
  window, and not in a browser tab where Chrome keeps keys of its own (Ctrl+1 … 8 switch its tabs).
- Standard fasteners (roadmap item 20): **sizes, not strength** — no property classes or materials (8.8, 12.9, A2-70), and
  nothing checks a screw's load, its preload, how far its thread engages or whether it is long enough for what it clamps: a
  screw that is too long is found only as a clash. Not there: fine and inch threads, threads under M1.6 and over M24; pan,
  cheese and raised heads, Torx and cross drives, low socket heads (DIN 7984, DIN 6912), flanged screws and nuts, shoulder
  screws, self-tapping screws; all-metal lock nuts, square, cap and wing nuts, heat-set inserts (a made part's route names an
  insert in words) and T-nuts; spring and serrated washers; E-clips, spring pins, taper pins, split pins, keys; standoffs as
  a library (the catalogue's M3 ones are written by hand). A set screw's point is its family's name and a drawn taper: the
  dimensions of the point itself are not held, and ISO 4027 / 4029 rest on the table of ISO 4026. A part is drawn at one size
  — a head at its largest, a washer at its nominal thickness — with no tolerances, no thread form, no hexagon in the socket
  (a round hole), no lugs or gap on a retaining ring; a ring's load capacity is not held; mass is estimated, in steel. **The
  third reading does not cover everything** (section 2b; `library/mechanical/fasteners/README.md`): the head and socket of
  eight sizes of ISO 4762, ISO 4017 M3.5, six sizes of ISO 4032 / 4035, rings over 150 mm, the nominal lengths of ISO 8734 and
  the thread table are the transcriptions' alone; the scanned standards were read by eye from page images, their length
  ranges as stepped lines; the editions read are not the newest for ISO 4017 and ISO 10642; and for retaining rings the third
  reading is two makers' catalogues, not the text of DIN 471 / 472. Nothing proposes the counterbore or countersink a screw
  needs, puts a washer under a head, picks the length for a stack or adds the fasteners of a joint in one step — an agent
  places each and mates it. In the window there are no filter fields for thread and length (agents have `find_fastener`),
  the Add list stops at 250 rows, and the catalogue's 117 popular fasteners make its list long. The LGPL share of the tables
  is bundled into the app like the other libraries (brief 148, open point 4). Looked at in an isolated web sandbox with
  clicks by element — not in the owner's Electron window.
- The library browser and the dimension drawing (brief 149): the drawing is a **catalogue sketch, not a manufacturing drawing** — nominal sizes, no tolerances, no thread form, no chamfers or radii; it
  writes the sizes that tell one part of a table from the next (not a countersunk head's angle, a socket's width and depth, a bearing's chamfer, a ring's lugs), and for a part no table
  describes only its overall sizes; it is drawn from the simple shapes, so it is as detailed as they are (no balls or cage in a bearing, a tapered bearing as rings, a round socket).
  No drawing for a part built beside its axis or of turned pieces — rod ends, pillow blocks, motors, boards, extrusions — and no second side view. A standard board component shows its
  footprint without sizes written on it. The drawing is not saved as a file from the window (an agent gets its SVG), and is not in the Details panel, the Parts place or the Project
  place. In the 3D picture a part under about 10 mm stays small (the shared preview frames no closer than a 30 mm sphere; the Parts place, whose preview it is, is being reworked by
  another agent). A group shows 250 rows at most (a search narrows it), one group is open at a time, and there are still no filter fields (bore, thread, length). A group of board
  components lists one typical value per package: any other value is made in Schematic → Add or with `standard_component`. The browser is in the Robot place's Add dialog only (the
  Schematic's Add keeps its own picker). An agent cannot open a library in the person's Add dialog. Looked at in a hidden offscreen window with clicks sent by element, 1280 × 800,
  both themes — not in the owner's Electron window, not in a narrow window, and not with a real mouse.
- Standard bearings and library packages (brief 148): of mechanical libraries there are bearings and fasteners (the bullet
  above) — no keys, belts, pulleys, gears, springs or seals yet. Of bearings, not there: inch sizes; bores over 200 mm; 15° and 25° angular contact; spherical roller,
  four-point, double-direction thrust and mounted (pillow block) units beyond the catalogue's KP08; tapered bores, snap-ring
  grooves, clearance and precision classes, cages — a maker's suffix is understood and ignored. Whether a size is made
  shielded or sealed is taken from one catalogue (NSK's); the 64, 67 and 160 series are open only for that reason, and the
  5200 / 3200 series too. Load ratings, speeds and masses are **one maker's figures** (named in each part) and nothing
  computes a bearing's life or checks a load against a rating. A shielded cylindrical, needle or tapered bearing does not
  exist here; a BK's ratings are its HK's. A bearing is rings in its envelope: no balls, no cage, no chamfers — the realistic
  view shows a ring. A rod end's shank is a plain cylinder and its female body a guess at 1.5 × the thread; a square flange
  has no holes drawn. Linear bushings are THK's alone, written with UU on THK's note that seals are ordered so. No fit is
  proposed for a bearing's seat (set_tolerances has to be told), and nothing checks a housing bore or a shaft against the
  bearing mated into it. The search is by words and designations: no filter fields for bore or type in the Add dialog (agents
  have `find_bearing`), the list stops at 250 rows, and a part of the library is not in the Parts place. **Packages**: no
  address is built in — there is nowhere they are published yet, so the Libraries dialog starts with no source; **never
  fetched from a real https address** (a source on this computer, in tests and a sandbox); no signature or checksum — a
  package is trusted as far as its form and its parts check out, and its *numbers* are not checked against anything; no
  dependencies between packages, no downgrade, no automatic check for updates (sources are read when the dialog opens); a
  new *type* of part needs the app, so a package cannot bring fasteners until the app makes them; an added electrical package
  can extend the three families only. Packages are per computer (the data folder), not per project: a project opened
  elsewhere has its own copies of the parts it uses, but cannot add more of that library there. Removing a library while
  another window has its Add dialog open is not tried. The makers' catalogues carry notices against reproduction: whether
  their ratings ship is an open point for the owner (brief 148). Looked at in an isolated web sandbox with clicks by
  element, at 1280 px in both themes — not in the owner's Electron window, and not in a narrow window.
- Standard board components (brief 134): the library holds resistors, capacitors and inductors only — no LEDs, diodes,
  transistors, crystals, fuses, ferrite beads, potentiometers or connectors, and no mechanical library yet. It does not
  know whether a maker sells a combination (10 µF / 50 V X7R in 0402 passes), nor an inductor's current, a capacitor's
  ripple or ESR, temperature ranges or prices: a standard part is generic and says so. Ratings are listed for resistors
  only. The 0201 size and DIN 0411 are left out (section 2b, `library/README.md`); one lead pitch per axial size; the
  heights of beads, drums and chip inductors and the voltages offered for discs and beads are typical, not read from a
  datasheet. **The 3D body is drawn from the package's dimensions** (KiCad's STEP model is recorded by name, not
  shown or exported), and it is counted among the board's unverified bodies. **The silkscreen** reaches the 2D board
  and the native KiCad export, not the 3D board, the locally written Gerbers, or a polarity mark of our own. The local
  Gerber writer flashes a rounded land as a plain rectangle (the native KiCad package has the rounding). Pads are
  the footprint's own: there is no density level to choose, no hand-solder variant, no paste reduction, no thermal
  relief. A standard part cannot be re-valued in place (another value is another part: add it and remove the old one)
  and is not in the Robot place's Add dialog, the Parts place or the PCB's tray search — only the Schematic's Add and
  the agents' tools make one. Its small picture is on the sheet and in the picker, not in the Details panel, the
  parts list or the KiCad export. Nothing checks a capacitor's rated voltage against the net it sits on, or that a
  polarised one is the right way round. A footprint with more than two pads cannot be converted yet. The Add dialog
  and the sheet were looked at in an isolated web sandbox in the dark theme at one width; the light theme and a narrow
  window were not looked at. No board with these parts has been routed by Freerouting or the native router, and none
  has been made.
- Turning symbols (brief 138): two-terminal standard symbols and, since brief 166 (S3c), connectors turn — a module's box,
  a motor and a battery keep upright (a box's pins can stand on its four sides instead); a box is mirrored left for right
  only (brief 150: no turn, no top-to-bottom mirror), a motor or a battery not at all. A lying symbol's writing is stacked under it (designator above,
  value, two caption lines and the picture below), which takes more room than Altium's one line. In KiCad the turned
  symbol is exported as it is drawn, but its reference and value are placed by the converter, not where the sheet
  writes them. Several selected symbols turn each about itself, not as a group. R was not tried in the
  middle of a drag. The reference hexapod's sheets show no turned symbol yet (its resistor R1 still stands). A wired
  pin that comes to rest on another net's wire by a turn or a drag is left on its own net — it *looks* joined without
  a dot, and since brief 150 the sheet marks it and `get_schematic_sheet` lists it as a finding.
- Tabs and switches (briefs 140, 142): the app's tabs (`ui/Tabs`) are used by the Details panel and the Schematic's Add dialog only — the PCB's dialogs (Manufacture, Board setup), the parts panel of the pills (InsightPanel) and the Code place's popups still draw tab rows of their own (the last two now with the raised look of a switch). The raised look was given to every switch found by its selected style (segments, dock tools, toggled icon buttons, chips, the PCB's view switch and canvas tools, the System Overview's filter, the tolerance classes, the Problems window's scope); a switch drawn some other way may still have the old pale fill. The Robot Add dialog's catalogue cards, list rows and tree rows keep their selection colour: they are selections, not switches. The picker was looked at in an isolated web sandbox with clicks by element, both themes at 1100 px and in a 640 px window; not in the owner's Electron window.
- Brief 166, what its first step left open (the rest of the list is `docs/schematic-feature-plan.md`, S2 and S3): **notes** are
  plain text in one size and the mono font — no bold, sizes, colours, links or pictures; their box is estimated from the
  characters, a note is not copied with symbols, not selected by a box or with others, not in the PDF/SVG of the window's own
  drawings (only in what KiCad exports) and not on the device views; KiCad gets the frame as a rectangle, not a text box. **The
  wire with corners** keeps its corners only when it ends on a pin — ended on a wire or a label, the run is routed; once stored,
  each corner is a bend that can be dragged (S2). **Connect to** lists at most eight supplies, and only for a
  pin on no net: joining a wired pin to another net is done by connecting the two (it merges them, as Altium's power port
  would). There are still no power ports or net labels as objects of their own, no buses, no 45° wires.
  **Change value** is for standard resistors, capacitors and inductors; a
  catalogue part has no "another value" (a swap over MCP takes any module of the same kind). **Align** moves by the symbols'
  bodies, snapped to the grid, so edges of symbols whose bodies are off the grid line up to within half a step; pins it brings
  onto a pin or a wire are not joined (the sheet marks them). **Find** looks at designators, names, values and net names —
  not at pin names or notes. The menus were tried with the Browser pane's clicks in a sandbox, not with a real mouse in the
  owner's Electron window.
- Brief 166's step S3g left open (brief 179): a part's boxes stay on its page — a box cannot go to another page; in KiCad a split part is one
  symbol with several boxes, not KiCad's units (U1A, U1B), and the boxes' names are not written there; a box cannot turn (boxes never
  do) nor be mirrored alone; a schematic opened from KiCad gets its units in a row, not where KiCad placed them; the component editor
  (S3e) does not split — Sub-components… does, for any box; no unit of KiCad's alternate (De Morgan) drawings.
- Brief 166's step S3f left open: a placed block is a copy — no link back to the kept block, so changing the block reaches no project
  it was placed in, and a placed block cannot be updated from it (Altium's device sheets, KiCad's linked blocks); blocks are kept on
  this computer, not in a project's package and not shared from a library address; notes, lines, buses, frames and directives of
  the page are not saved with a block (only symbols, connections and drawn wires); a symbol edit (S3c) of a catalogue module is not
  carried; a block placed at a point is put there as Ctrl+V puts a paste, not moved clear of what lies there (placed with no point,
  it goes right of the page). A block holds one page's worth: no hierarchy of blocks inside blocks. KiCad's design block libraries
  (.kicad_blocks) are neither read nor written.
- Brief 166's step S3e left open: a component is a box of its pins — no graphics of its own (a gate, a transistor's shape, an arrow
  inside), no hidden or stacked pins, no units; its footprint is one of KiCad's libraries' or the project's own `fp-lib-table`'s,
  never drawn here from nothing (no pad editor, no footprint wizard), and a pad with no pin is left off the board (give it a pin);
  a pin's number is its id, so renumbering a wired pin takes it off its net; a component is the project's own — not kept in the
  person's library across projects from the window (an agent's `define_module` scope "library" does that); no 3D body but a
  block, no picture of its own until one is given (Picture and title…). The pasted list is read line by line — a table across two
  columns of a datasheet (pins 1–8 beside 9–16) is read as it is laid out, not by number.
- Brief 166's step S3d left open: a chip of several units is one box — its units cannot be placed apart (an op-amp's A on one
  page, its B on another), and a part's alternate (De Morgan) drawing is not read. A KiCad footprint is taken only when every pad
  is one the studio's model has: a custom pad, a slot, an offset drill or a pad turned by an odd angle is refused, and the part
  keeps its symbol without pads; its 3D body is a block of the footprint's size, not KiCad's STEP model. Opening a `.kicad_sch`
  takes the connections, the symbols and their places, not the drawing: wires, junctions, where labels stand, text, graphics,
  buses and the title block are not taken over (the studio draws each net again), nor net classes, ERC settings or the board
  (`.kicad_pcb`); a symbol's mirror and a box's turn are not taken; parts without pins (mounting holes, logos, fiducials) are left
  out and named. A project's own symbols are read from the schematic's copy, and footprints from its `fp-lib-table` only: the
  person's global footprint table (`easyeda2kicad:` …) is not read, so those parts have no pads. A design is opened once, as a
  copy: nothing goes back to KiCad, and opening it again makes another project. KiCad 9 or newer must be installed. The Open
  dialog's KiCad choice was not tried in the desktop app (the web sandbox has no file dialog); `open_project` takes the same path.
- Brief 166's step S3c left open: the **symbol editor** arranges the pins a module has — it does not add, rename or remove
  pins, change a pin's kind, or draw a symbol from nothing (agents define a module with `define_module`); pins are moved with
  ↑ ↓ and a side, not dragged on the preview. Top and bottom pins are evenly spaced from the middle, not placed one by one;
  no gaps or groups within a side. A box is still never turned (its writing would stand on end); a device's drawing neither.
- Brief 166's step S3b left open: a **bus** is one group of nets on one page — no vector buses (D[0..7]) whose members KiCad
  names by number, no bus that leaves a page (a member with pins on other pages keeps its labels in KiCad), no bus between
  sheets, no unfolding of a bus into another one. Its line cannot be dragged (it is drawn again), an entry's place is chosen,
  not set, and the member names at the entries are written where there is room by the bus, not kept off other writing. A
  member's wire is routed by the sheet: it cannot be drawn by hand while the net is on a bus. **45° wires** are drawn by
  hand only — the router's own runs stay square —; a slanted segment is not dragged across itself, and two wires that cross
  on a slant are drawn without a hop.
