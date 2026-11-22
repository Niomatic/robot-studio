## 6b. Roadmap (owner's brief → work, in order)

Each item is done through the path in section 4: schema → command → MCP tool → UI →
check → status. Do not start an item by building its UI.

The roadmap below grew feature by feature. What the goal (section 0) still waits for is
measured in `docs/progress-report.html`; at its first evaluation (2026-11-14) the largest
gaps were, in this order: technical drawings and tolerances (brief 86 — a first version
was built the same day: item 11 below), mechanisms a humanoid needs (closed loops, more kinds of joint, linked and
mirrored sub-assemblies, parameters across parts), actuators and components for large
robots, dynamics and control for balance, and proof on real hardware (nothing designed
here has been built).

The owner's order (brief 20): **mechanical and 3D first**, on open-source cores (brief 21).

1. **Firmware build / upload with a guided Program flow** — *done 2026-11-13* (brief 16);
   upload still needs a run against a real board.
2. **Assembly hierarchy** — *done 2026-11-13* (brief 11, 12): sub-assemblies, drill-in,
   group move, deep copy, buy / make BOM. Linked instances are not built.
3. **Real CAD kernel** (brief 20, 21; section 2b) — *a to d done 2026-11-13*:
   a. ✔ Open CASCADE through `replicad`, in a worker thread behind `KernelApi`;
   b. ✔ geometry as a feature list, templates re-expressed on it;
   c. ✔ STEP import (geometry only);
   d. ✔ STEP and STL export — 3MF still open;
   e. ✔ volume, centre of mass, mass and inertia tensor come from the solids; real
      interference on the solids replaced the bounding boxes — a clearance (minimum
      distance) check is still open (`measureDistanceBetween` exists in the kernel);
   f. ◐ faces and edges are measured by the kernel and given to agents (`get_faces`);
      faces of made parts are picked in the 3D view and become mounting points —
      **still open:** edge picking in the window, picking on catalog parts, mating
      straight from two picked faces, sketching on a picked face;
   g. ☐ a feature editor for people (sketch → extrude, fillet … in the UI), and STEP
      models for the standard-part catalog.
4. **Joints and Motion Studio** (brief 13, 22, 24) on MuJoCo (section 2b):
   a. ✔ joints with limits and actuators on top of mates, forward kinematics, the joint
      travel test, the MuJoCo spike;
   b. ◐ MJCF generation from the project, the `SimEngine`, the standing analysis in
      diagnostics and `export_mjcf` are done; the engine runs in a worker thread (brief
      175); *2026-11-20 (package L2):* ✔ the robot description with inertia from the
      kernel, hulls of the kernel's meshes, part-to-part contact, URDF — **still open:**
      convex decomposition of concave parts, a stepper actuator (a position actuator with
      a quantised, rate-limited set-point) and real servo models (package L3);
   c. ◐ a slider per joint with live preview, and motions as data (keyframes, checks,
      collision test, inverse kinematics, the hexapod's walk — all over MCP) are done —
      and the **Motion place** (play, time line, edit a moment, record a pose, test for
      collisions) are done — **still open:** playback in the simulator, a gait run in
      the simulator before it is flashed, curves per joint on the time line.
   The reference hexapod (section 6c) is the test case for every step.
**The unattended run of the night of 2026-11-13 (briefs 29–34) — order of work.** If
you pick this up half-way, continue from the first item not ticked; tick items here as
they are finished and verified.

   N1. ✔ Mates hold and joints constrain dragging (brief 32) — `core/constraints.ts`,
       `features/robot/{mover,JointMover,useBodyDrag,bodyTravel,JointHandle,GroupMover}`.
       Verified by tests and in a sandbox: dragging a lower leg by its body, and by the
       knee's ring, turned only that joint; a Shift-drag of the foot moved coxa, femur
       and tibia together; the camera stayed still.
   N2. ✔ `core/commands.ts` (556 → 105 lines) and `server/mcp.ts` (692 → 130) split by
       domain; the tool list is byte-identical before and after.
   N3. ✔ UI redesign (brief 31): the mock-up is `docs/ui-mockup.html` (the shell); the
       new shell is built (section 5b), the renderer reorganised, and the Wiring, Board
       and Motion places rebuilt in small files — `docs/wiring.jpg`, `docs/board.jpg`,
       `docs/motion.jpg` show them as built. They were built without a mock-up of their
       own; the owner has not reviewed them yet.
   N4. ✔ Code editor on Monaco, VS Code's editor: `features/code/{monaco.ts,Editor.tsx}`;
       CodeMirror removed.
   N5. ✔ Schematic and PCB on an open-source EDA core (briefs 29, 33): evaluated and
       spiked (section 2b); the **PCB is on tscircuit** — autoroute, design-rule check,
       Gerber / drill / KiCad export, vias in the model, the Board place rebuilt in
       small files, the hexapod's carrier board routed and exportable. The **Wiring
       place is rebuilt** in small files (connected-pins view, connection list with
       highlight, tidy up) and stays home-grown: tscircuit's schematic renderer draws a
       static picture, and a sheet people wire by clicking pins has to be interactive.
       Added 2026-11-14: native KiCad schematic export, standard passive/connector
       vectors and sourced catalog entries, independent board sheets/layouts and
       the system connection overview. Native fabrication still requires review.
   N6. ✔ Verified 2026-11-14: 91 tests, the production build, the read-only smoke
       test, every new place looked at in a sandbox, the owner's window looked at after
       the last restart; committed and pushed.

   What the night did **not** do, in the owner's order of importance: a feature
   editor for people and the rest of face / edge picking (roadmap 3f, 3g); motions in the
   physics engine; several PCBs and the system flow view (briefs 14, 15); a review of
   the Gerbers by a person. (The ESP32 build of the sample's firmware was run the next
   morning, once the owner allowed the board package to be downloaded: it compiles.)

5. **Code structure pass** (brief 18): what is left under "Known debt" in section 8.
   Do it piecewise, with each feature that touches a file.
6. **Multiple PCBs** (brief 14): implemented 2026-11-14 with named board sheets,
   independent layouts, shared cable-net overview and board-scoped native exports.
   Real footprint libraries and physical cable routing remain follow-on work.
   The **system firmware flow view** (brief 15) remains a separate ticket.
7. **Code editor** — *done 2026-11-13*: Monaco. **The Code place as a JetBrains-style IDE**
   (brief 116, `docs/code-ide-plan.md`) — *2026-11-15:* ✔ C1 clangd's protocol and MCP,
   ✔ C2 the frame, ✔ C3 keymap and navigation, ◐ C4 colour (semantic tokens; TextMate
   grammars open), ◐ C5 run (serial monitor; terminal open), ✔ C6 the robot and the agent in
   the code. **Still open:** C7 Python (basedpyright), TextMate grammars, a terminal, split
   editor, call / type hierarchy, Replace in Files, the serial monitor on a real board.
8. **UI pass** (brief 9, 17): minimal, hierarchy-first layout.
10. **Wires that behave like wires** (briefs 56, 58) — *built 2026-11-14:* a wire as a
    chain of points (position-based dynamics) with its own length, pinned at its ties,
    stiff against bending below its bend radius, under gravity, pushed out of the solids
    through a distance grid per shape; laid by the server for the pose the window shows
    and for the diagnostics, which now also say "too short"; laid once per wire for what
    its shape depends on (brief 69), and drawn solid, all wires as one mesh (brief 72).
    *2026-11-19 (brief 207):* a soft rod — bending stiffness, slack as points, ties that hold a direction — that follows a
    dragged joint in the window, drawn on a smooth curve, and out of every calculation while hidden.
    **Still open:** joint travel checked for the wires after every change (the solver runs in worker threads,
    a portion of wires at a time, since 2026-11-19);
    wire against wire (they pass through each other) and against the ground; solids for the wires that follow a dragged
    joint in the window; a stiffness of its own for each kind of wire; weight and drag in the MuJoCo model; flat
    cable as a kind ("from these pins to those, this long" already is all `add_wire`
    needs); a cut list of wire in the parts list; laying a route in the window.
9. **Second redesign** (briefs 35–41): mock-up and build both 2026-11-14 (section 5c) —
   ✔ two themes, ✔ the frame, ✔ the part card and its details, ✔ input links and the
   Controls place, ✔ motions as flows. **Still open** (see "Not built yet"): the inner
   layout of Schematic / PCB / Code, panels that fold in a narrow window, the
   list of motions as a card, an editor for links and flows in the window, Test drive
   on a real robot over Wi-Fi.
11. **Manufacturing drawings** (brief 86) — *first version built 2026-11-14:* typed
    tolerances on a made part (ISO 2768-1 class, ISO 286 fits or limits on holes and
    shafts found by what they are, roughness, finish, revision), views and a section
    from the kernel's hidden-line removal, one A3 sheet per made part with overall sizes,
    a hole table and a title block, written as SVG / PDF / DXF, the flat DXF outline of a
    sheet part, the checks, the MCP tools and the look at the sheet in the part card.
    **Still open**, roughly in the order a workshop would miss them: dimensions of every
    feature (radii, chamfers, slots, distances, threads) placed without overlap;
    tolerances on lengths and geometric tolerances with datums (ISO 1101); detail and
    auxiliary views, a choice of section; fits checked across a mate and tolerance
    stack-up; a check that the process can hold what is asked; 3MF with print settings,
    flat patterns, turning profiles, kerf; assembly drawings with balloons and a parts
    table; an editor for tolerances in the window; a part made from a sheet by a real
    workshop. *2026-11-19 (brief 212):* ✔ every step and hole dimensioned by ordinates from
    each view's datum corner, holes called out, radii and chamfers, placed without overlap where
    there is room, ✔ the paper and scale chosen, views left out or moved, ✔ coverage for agents, ✔ an
    editor in a window of its own with dimensioning, notes, shapes, dragging and hiding, ✔ tolerances
    on a dimension added by hand, ✔ 3MF and an SVG outline. **Still open:** geometric tolerances and
    datum frames, detail and auxiliary views, slots and threads as call-outs, PMI in STEP, a part
    made from one of these sheets by a real workshop.

12. **The Build place** (briefs 94–99) — *mock-up and first version 2026-11-14:* ✔ the
    plan read from the design, ✔ the build folder and Export all, ✔ make files, ✔ board
    files, ✔ shopping list as PDF / CSV / print, ✔ how each controller is programmed, with
    the guided flow. *2026-11-19 (brief 174):* ✔ the five steps in the order of building, ✔ Make by
    shop with routes and bench work, ✔ the rules of each shop for agents and four checks, ✔ every
    board through order / assemble / test / program, ✔ assembly steps and kits, ✔ apps by platform.
    *2026-11-19 (brief 214):* ✔ pictures under each step, ✔ the boards made in Make, in a window of their own with a guide
    of what goes where, ✔ Program a step of its own, ✔ assembly one step at a time with pictures.
    **Still open**, in the order a builder would miss them: the printer (item 21); prices and
    shops; a house's own assembly templates; what has been done, ticked off, kept with the project (the board's boxes are this
    computer's); exploded views and an animation of each step. (The Project place, briefs 90–93, was merged beside it on 2026-11-14.)

13. **The PCB on KiCad** (brief 107) — *planned 2026-11-14; IMP0 passed 2026-11-15:*
    `docs/pcb-kicad-plan.md`. In order: ✔ IMP0 the lossless reader (the generic tree of
    `spikes/kicad-import`, also on two Altium and two Eagle boards; Eagle conversions need a
    layer mapping, which KiCad's CLI cannot take), PCB1 the board
    model mirroring KiCad's objects (after brief 105 is in `main`), IMP1 opening KiCad
    boards and schematics, IMP2 Altium / Eagle / PADS … through `kicad-cli pcb import`,
    LIB1 KiCad's official libraries (SMT), ✔ ZONE1 copper pours filled by KiCad
    (with rule-area keepouts, briefs 117–119; `docs/verification/2026-11-15-pcb-zones.md`), ✔ TD1 KiCad's teardrops and
    ✔ STITCH1 via stitching on KiCad's fill (brief 151), ✔ SILK1 silkscreen and mask openings as native board graphics (brief 155), ✔ STACK1 the stack layer by layer, 1–10 copper layers, a mask and ink per side (brief 156; the rest of the way to Altium is `docs/pcb-altium-plan.md`), ✔ DRC1 KiCad's rule check as a panel and marks on the board, ✔ REPOUR1 regions rebuilt when asked, ✔ OUT1 ODB++, IPC-2581, IPC-D-356, drill map, assembly PDFs (brief 158), ✔ SHAPE1 the board's own outline and cutouts, ✔ MEAS1 a measure tool, ✔ PICK1 regions picked by area, adding by right-click, ✔ TP1 test points, ✔ PAD1 a pad's own mask and paste, ✔ FAB1 the fabrication drawing, ✔ RULE1 scoped rules, ✔ ARR1 arranging components (brief 159), KRT1 "Open
    in KiCad" for its professional editor, PKG1 boards stored as `.kicad_pcb` (owner's call).

14. **The schematic on KiCad** (brief 114) — *audited 2026-11-15:* `docs/schematic-core-audit.md`.
    ✔ wires dragged and stored, hops, pictures on symbols (our sheet, with MCP parity);
    ✔ the drawn wires, junctions and pictures exported to `.kicad_sch` in place of labels at
    every pin, with hop-overs on, and the system sheets plotted to PDF with `--draw-hop-over` in the
    fabrication package (2026-11-15). ✔ KiCad's symbol libraries and reading a `.kicad_sch` (brief 166,
    S3d, 2026-11-18: through KiCad's own netlist, not IMP1's tree). Not started: labels of each kind in
    our model; "Open in KiCad".

15. **Details where the card was** (brief 129) — *2026-11-15:* ✔ Robot and Motion, ✔ Schematic (a part, a
    connection; the sheet no longer jumps on a click), ✔ the PCB's Properties asked for and floating,
    ✔ the old card deleted; *2026-11-17:* ✔ the PCB's Properties told as a part's Details, with tabs and
    pictures (brief 153). **Still open:** details of a board in the System Overview, and `set_ui_state details` so an agent
    can show a person a part's details.

16. **Apps & tools: extensions of a project** (brief 133) — *first version built 2026-11-15:* ✔ the
    model and its commands, ✔ the files in the package (`extensions/`), ✔ taking files in over MCP
    (texts, files, a folder, a zip), ✔ running — hosted, asked once, stoppable —, ✔ the cards in
    Build, ✔ the Project place's view, ✔ one on the reference hexapod. **Still open**, in the order
    they would be missed: an extension's files in the Code place (listed, edited, run there);
    several jobs at once, so a control panel can stay open; making and editing one in the window;
    the MCP address handed to a running extension, so a panel can read the robot it drives; the
    extensions in the build folder; a web page of an extension shown inside the studio.

16. **How the robot is drawn** (brief 135) — *2026-11-15:* ✔ perspective / isometric, ✔ shaded with edges, shaded,
    wireframe, ✔ realistic (studio light, soft shadows, ambient occlusion), ✔ shared window state with MCP parity.
    **Still open:** a hidden-line style, standard views (corner, top, front, side) as buttons, exact models for the
    catalogue so realistic has something to show, the realistic display measured on a large robot, a picture
    exported from it at a chosen size.
17. **The standard library** (brief 134; its mechanical side and the packages are item 20) — *first version 2026-11-15:* ✓ resistors, capacitors, inductors as data with
    converted KiCad footprints, values, pictures, symbols; ✓ surface-mount lands through the PCB pipeline; ✓ MCP tools and
    the picker. **Still open**, in the order a board designer would miss them: LEDs, diodes, transistors and the common
    ICs' packages (SOT-23, SOIC, QFN — footprints with more than two pads), connectors; KiCad's STEP models on the 3D
    board; availability by size (which value exists in which case); re-valuing a part in place; the mechanical library
    (bearings, fasteners) in the same form; a check of rated voltage against the net.
18. **The schematic as an editor** (brief 136) — *2026-11-15:* ✓ touching connects (pin on pin, pin on wire, a wire
    clicked while connecting), ✓ a new symbol never lands touching, ✓ a two-terminal symbol turns in quarter turns
    (brief 138); *2026-11-16 (brief 150):* ✓ a box that selects, several symbols moved together, ✓ copy / paste /
    duplicate with the connections among the copies, ✓ mirror, ✓ no-connect flags, ✓ a net drawn with labels by
    choice, ✓ what the sheet shows that it is not marked on it, with the checks, ✓ Show on the PCB; *2026-11-18 (brief
    166, step S1 of `docs/schematic-feature-plan.md`):* ✓ the right-click adds at the point, ✓ a wire through corners
    clicked, ✓ a pin joined to a supply or a net by name, ✓ notes, ✓ align and distribute, ✓ a standard part's value
    changed in place, ✓ Find, ✓ pages and boards deleted and renamed from the menus; *the same day (step S2):* ✓ KiCad's
    ERC on the sheet, ✓ a page's frame and title block, ✓ lines, arrows and rectangles, ✓ a bend dragged by itself and a
    wire broken into one, ✓ a net's class from its wire, ✓ pages in order; *"Start S3", the same day, in batches — S3a:* ✓ the
    rule check's severities and pin map, ✓ a differential pair and a length set from a wire and written on it, ✓ a circuit
    repeated as channels; *S3b:* ✓ buses, ✓ 45° wires; *S3c:* ✓ the symbol editor with pins on four sides of a box, ✓ turned connectors; *S3d:* ✓ KiCad's symbol
    libraries, ✓ several units of a chip as one box, ✓ opening a `.kicad_sch`; *"continue", 2026-11-19 — S3e:* ✓ a component defined from
    nothing and changed whole; *S3f:* ✓ design blocks kept on this computer and placed in any project; *S3g (brief 179):* ✓ a chip's
    sub-components in a bundle, the footprint in Details; *brief 196:* ✓ the agent's loop, step A of `docs/schematic-agent-plan.md`
    (a page in one call, placement by connections, the page's review as rule modules); ✓ B, the electrical review (eight rules on
    the rails' voltages followed from their supplies). **Still open**: A4 (a page as a picture), C suggestions, D what any board needs (semiconductor symbols, manufacturing data, linked channels, SPICE);
    KiCad's design block libraries, KiCad's own units in the export.

20. **Mechanical libraries, as packages** (brief 148) — *first version 2026-11-16:* ✓ rolling bearings as tables (2,460
    from 1,418 rows), ✓ found by designation and by the room there is, ✓ libraries as packages in one published format, the
    built-in ones included, ✓ sources and adding a package with one click, with MCP parity after the person's yes;
    ✓ fasteners as tables, the same day (1,607 from 393 rows: screws ISO 4762 / 7380-1 / 10642 / 4017, set screws, nuts, lock
    nuts, washers, retaining rings DIN 471 / 472, pins ISO 2338 / 8734) under the catalogue's existing ids — converted from
    bd_warehouse and the FreeCAD Fasteners Workbench and held against the standards' own tables;
    ✓ the libraries looked through in the Add dialog, a part's dimension drawing from its data, and the libraries listed,
    paged and searched over MCP (brief 149).
    **Still open**, in the order a robot designer would miss them: the libraries published at an address (the owner's to
    name) and that address built in; a screw joint as one step — the hole, counterbore or countersink a screw needs, the
    length for what it clamps, its washer and nut — with a check of thread engagement and of a screw that is too long;
    property classes, and a screw's strength against the load on it; keys, E-clips, spring pins, heat-set inserts and
    standoffs as tables; other heads and drives (pan, Torx, low head, flanged); belts, pulleys and gears; a fit proposed for
    a bearing's seat and checked across the mate; bearing life from the load a simulation finds; exact models (balls, cages,
    threads, hexagon sockets) for the realistic view; filter fields in the Add dialog (bore and type; thread and length); the
    rest of the third reading of the fastener tables (the sizes it does not cover, the newest editions); signatures for
    packages once anybody but the owner publishes.

21. **The printer, and the workshop's machines** (brief 174) — *machines and calibration built 2026-11-19, after the Build UI.*
    In order: ✔ machines as profiles of the person's workshop (a printer's bed, nozzle and materials; a laser's bed and
    kerf; a mill's travel) kept per computer, with MCP parity, and every made part checked against the machine it is
    for; ✔ calibration — a gauge part made by the kernel (holes and pegs of standard sizes), printed, measured with a
    caliper and entered per material; a first estimate by the agent from what is known of the printer, marked as
    estimated until measured; hole compensation then a number the Make sheet shows (a check of toleranced holes against
    it is still open); ✔ a slicer core behind
    an interface — PrusaSlicer, the owner's choice (brief 183): a pinned, verified download, run as a job in the
    background, with the part's print settings as numbers as its input; ✔ sending the sliced part to the printer
    (a folder, PrusaLink, OctoPrint, Klipper / Moonraker) after the person's approval, as a job — against a stand-in,
    not yet a real printer. ✔ any printer sliced for without a question, with a generic profile where it names no
    maker's profiles (brief 185). **Still open**, in the order they would be missed: a real printer at the other end;
    ✔ a printer's maker profiles found by themselves from its name and bed, and the printers of the network that announce
    themselves found by multicast DNS (brief 185); further maker profiles fetched from PrusaSlicer's online repository;
    ✔ PrusaLink found, and a Bambu Lab printer found and linked — FTP to its card, a print through its own broker — against
    stand-ins (brief 185); reading a Bambu Lab printer's reports back (did it start, an error, progress, what is in its AMS); several pieces on one plate; ✔ OrcaSlicer as a second core, for Bambu Lab printers and for two compensation numbers (brief 185); ✔ the bed plate said by the person and sliced for, ✔ the AMS's slots on a Bambu Lab printer's link, in its add-on (briefs 185, 200); OrcaSlicer's own project file sent to a Bambu Lab printer; ✔ a layer preview — the G-code of a slice simulated move by move, a printer's and a mill's (brief 211); the sliced mass and time back
    into the parts list; watching a print; ✔ a setting for each material on every machine — and each sheet on a laser or a mill —, a printer's sent to its slicer (brief 208); ☐ the same for a laser's and a mill's files (kerf, nesting, CAM hand-off — which would also carry their material settings).

19. **A robot that can really be made** (brief 137) — the six gaps named to the owner on 2026-11-15, in order:
    ◐ **1 every feature says how it is made** — *first version 2026-11-15:* material grades, stock, the route as
    typed steps with their holes, threads, the checks for what is unsaid, on the drawing and in the build folder.
    ☐ **2 manufacturability checks per process** — what a print, a laser, a mill, a drill can and cannot make
    (walls, overhangs, bed size; hole against sheet thickness, bend radius; corner radius against the tool, deep
    pockets, tool access; a fit against the step that makes it), screws (length, thread engagement, tool access),
    fits across a mate and tolerance stack-up, and the strength of the part itself.
    ☐ **3 drawings a workshop can work from alone** (item 11's open list; assembly drawings).
    ☐ **4 modelling depth for agents** — sketches with arcs and slots (the constrained sketches of the
    `mechanical-design-modeling` branch), patterns, mirror, sheet metal with its flat pattern, parameters shared
    by mating parts, linked copies, closed loops and couplings.
    ☐ **5 complete outputs** — 3MF with print settings, kerf and nesting for a laser, assembly instructions,
    suppliers and prices on the buy list.
    ☐ **6 a real standard-part library** — exact models, more kinds (pins, rings, inserts, belts, gearboxes).
    The measure of all six: the hexapod made from this output.

21. **A fluid Robot place** (brief 175) — *2026-11-19:* ✓ parts drawn once and moved by transform, ✓ structural sharing of
    the project in the window and on the server, ✓ wires and the standing analysis off the server's thread, ✓ a
    sub-assembly or a part edited in a window of its own from its hierarchy, ✓ identical parts drawn as instances, their
    edges too, measured on a robot of 4,366 parts, ✓ a pose that costs what moved: the kinematics on an index and worked
    out from the pose before, the wires' mesh in bunches with boxes, only what moved sent, a ray tried stretch by stretch.
    ✓ the server's wire laying on a robot of hundreds of long wires: a queue of wires, a portion at a time on up to four
    threads, the window given what is laid so far.
    **Still open**, in the order they would be felt: the joint-travel analysis off the server's thread (ten seconds of it
    on that robot at start); laid wires kept across restarts; every joint at once on such a robot
    (the physics drive: every tube built and sent again); only what changed sent to the windows after a command; the design rules and the autosave's packing off
    the server's thread; face picking on batches (it draws every part by itself); different shapes of one material drawn
    together (`BatchedMesh`) for robots with few copies; wires that follow the gizmo while it moves; a feature editor in the
    part's window (item 3g); the same measurements in the owner's window and on a weak GPU.

22. **Settings** (brief 180) — *2026-11-19:* ✓ one table of settings with the person's own and a project's over them, ✓ the
    Settings place behind the gear with pictures of what a choice does, ✓ the Workshop, Agents, Programs and Libraries under the
    line. **Still open**, in the order they would be missed: the person's settings kept on their account once people sign in
    (scope `user` only); settings of Motion and Parts; a printer's settings for slicing when the slicer comes (item 21); paths
        of KiCad and the other programs chosen here; search across the settings.

23. **Add-ons** (brief 200) — *first version 2026-11-19:* ✓ the standard (manifest, index, declared `provides`, host contract 1),
    ✓ offered beside the app and from added addresses, installed with every file held to its checksum, loaded, updated, taken
    out, ✓ the window's page and the link form drawn from what is declared, ✓ agents: list, install after the person's yes,
    remove, ✓ the Bambu Lab printer link as the first add-on. **Still open**, in the order they would be missed: add-ons of other
    publishers fetched from a real address (the official ones need none); the next kinds an add-on can bring, as the machines come — a mill's or a
    laser's controller, a resin printer's file format; heavy add-ons streamed to disk, with binaries; a
    signature, once anybody but the owner publishes; an add-on's own settings and its own page; updates announced by
    themselves. *Brief 202, the same day:* ✓ the official add-ons used in place from the project's folder, ✓ slicers as a kind
    an add-on brings (host contract 2), ✓ the OrcaSlicer adapter moved out as the second add-on. **Then open:** a packaged app
    proved to carry the folder; the OrcaSlicer add-on proposed by itself for a printer PrusaSlicer does not know; a second
    slicer written against the contract.

24. **Any robot, and learning on NVIDIA's stack** (brief 217) — *planned 2026-11-20; L0 passed and L1, L2 and C4 built the same day:*
    `docs/robot-building-plan.md` is the audit against five classes of robot (R1 simple … R5 humanoid) and 47 work packages
    in seven tracks, one agent each, in six waves. Wave 0: ✔ L0 the learning chain run once by hand (Isaac Lab installed,
    H1 as URDF, a walk trained on Newton, the ONNX run in Node) — the gate for the learning track (2026-11-20: passed,
    `spikes/learning/README.md`; Isaac Sim left out by the owner); ✔ L1 AI computers as typed parts with a budget check (2026-11-20: eleven computers, five rules, the Specs block — section 6, "AI computers"); ✔ L2 one robot description with MJCF and
    URDF writers, real shapes and self-contact. ✔ M1a (2026-11-21) continuous wheels, differential, mecanum and steered bases, with P1 driven through MCP. Ahead of its wave, ✔ C4 code
    from the model — joint, channel, device, limb and motion tables as files of every controller (brief 219). Then, in order: ✔ L3 (2026-11-21) actuator models and ideal sensors, L4
    the trainer contract with Isaac Lab as an add-on, L5 learning tasks generated from the robot, L6 policies as project
    data played in our own physics, L7 deployment, L8 datasets and fine-tuning; and beside them the mechanics (closed
    loops, linked sub-assemblies, parameters, structure, actuators), electronics (semiconductors, buses and power,
    high-speed stacks, the harness), code (the robot's computer, ROS 2, code from the model, a live link, more
    toolchains) and build (make H1, CAM files, sourcing, progress and calibration, an installer) packages of the plan.
    When a package is finished its row in the plan and section 6 here are brought up to date in the same change.

25. **The AI place** (brief 220) — *design and first version 2026-11-20:* `docs/ai-place-plan.md`. ✔ AI1 models as project data, read
    from their files, put on a computer, named to its code — and the place itself; ✔ AI2 Hugging Face (search, files, download).
    ◐ AI3 a runtime in the app — *the same day:* an ONNX model run and measured on this computer (ONNX Runtime in `runtimes/onnx`, a
    process a run, `run_ai_model`, Try it here), and a policy played on the robot in our physics from LEAPP's wiring — a run with numbers
    (`simulate_policy`, Play it on the robot) and live in control mode (Policy); **still open of it:** a policy as a control (keys and
    commands linked to it), the robot's own controller loop generated from the wiring, other exporters' wiring and more kinds of input, a
    vision model on pictures, real inputs in the window, a run on the robot's own computer. ◐ AI4 training runs and the trainer contract —
    *the same day:* runs as project data, followed live and stopped, the script trainer in the app, Isaac Lab as an official add-on
    (host contract 3), six MCP tools, the run's page and its dialog; **still open of it:** installing Isaac Lab, a runner over SSH or in a
    container, resume, TensorBoard, a run's checkpoints as versions. ◐ AI5 tasks and datasets — *the same day, its first half:* a learning
    task written from the robot by its trainer's add-on (host contract 4: Isaac Lab's walk), kept as code files of the project, trained
    with the clone's Python, its policy matched to the robot by name; **still open of it:** datasets, more kinds of task, a task's
    terrain, gaits and rewards. **Still open**, in order: AI6 fine-tuning,
    AI7 convert and optimise, AI8 versions and deployment, AI9 more formats and hubs. The learning packages L4 – L9 of item 24 are
    carried on as these.

---

