## 3. Architecture

```
eda/           The EDA core's own package folder (pinned tscircuit set). See section 2b.
addons/        The official add-ons (briefs 200, 202): part of the project, each a folder with its manifest addon.json and its
               code as plain .mjs — all of them here, none running until a person adds it in Settings → Add-ons, then loaded from
               this folder, in place. bambu-lab/ (a Bambu Lab printer's link: FTP over TLS, MQTT, its notices, its AMS);
               orcaslicer/ (OrcaSlicer as a slicer: index.mjs its driver — the only file that starts the program —, profiles.mjs
               its profile files read; the program itself a pinned download named in the manifest); isaac-lab/ (Isaac Lab as a trainer:
               index.mjs names a run's programs — uv run isaaclab train, then leapp export, or for a task of the project the robot's conversion and
               its run_task.py with the clone's Python — and reads RSL-RL's lines; task.mjs writes a walk task from the robot's brief). README.md is the standard;
               index.json lists them. Sealed by `npm run addons` (scripts/addons/seal.mjs), kept byte for byte.
runtimes/      Runtimes the studio runs things with, each pinned exactly in a folder of its own and reached by path, as eda/ is. onnx/:
               ONNX Runtime (package.json pins onnxruntime-node; run.mjs is the only door — a process of its own that loads one
               model, calls it and says what came out and what it cost; prune.mjs keeps this computer's binaries). Installed by
               the root postinstall (package AI3).
library/       The standard libraries that ship with the app, each a package with its manifest library.json (briefs 134,
               148): electrical/ (families of resistors, capacitors, inductors as data; footprints converted from KiCad) and
               mechanical/bearings/ (rolling bearings as tables: a row is a bearing) and mechanical/fasteners/ (screws,
               nuts, washers, retaining rings and pins as tables: a row is a size, made in its standard's lengths;
               CROSSCHECK.md there says where the readings differ). index.json lists them: the folder can be published
               as it stands.
samples/       The sample robots, each a project package (section 6d). Written by `npm run samples`, never by hand.
src/
  core/        Pure TypeScript. No Electron, no DOM, no Node APIs. Shared by everything.
    types.ts        Project / ModuleDef / Assembly / PartInstance / Net / Mate / Pcb … (the schema)
    commands.ts     applyCommand(project, command) → new project   (the ONLY mutation path)
    commands/       one file per domain (assemblies.ts is the model) + shared.ts helpers; assemblySteps.ts (how the
                    robot is put together, the whole sequence at once — brief 174); drawing.ts (a made part's drawing:
                    its sheet, items, its own dimensions hidden or moved — each in the drawing's own history, brief 212); schematicCopy.ts copies
                    symbols as a piece of circuit (brief 150); schematicNotes.ts (a page's notes), schematicAlign.ts
                    (symbols aligned and distributed), partSwap.ts (a part given another module in place) (brief 166);
                    schematicPage.ts (a page's frame and the title block, its lines, arrows and rectangles) (brief 166, S2);
                    schematicErc.ts (how strict KiCad's check is) (brief 166, S3); schematicCopy.ts also repeats as channels;
                    kicadPart.ts (a part of a module the command brings, defined and added as one step) (brief 166, S3d);
                    it also holds component.define (a component defined or changed, its symbol edit put away, a part placed) (S3e);
                    designBlock.ts (a design block placed: its modules defined or kept apart, its parts, nets and wires) (S3f);
                    schematicWrite.ts (a page written in one step: removals, parts by module with keys or by designator, connections,
                    no-connect flags, placement by connections — the commands it is made of, one Undo step) (brief 196)
    assembly.ts     questions about the robot → sub-assembly → part tree
                    (the parts inside a sub-assembly as one set; the hierarchy a part or a sub-assembly sits in, brief 175)
    versioning/     Source Control by engineering area (brief 271): areas (a package path's area: mechanical, electronics,
                    code, ai, library, project, and their totals), graph (a commit graph's lanes, forks and merges, pure)
    share.ts        structural sharing of plain data (brief 175): a project told with the objects of the one before wherever
                    nothing changed (shared), and a copy that shares nothing, several times faster than structuredClone (clonePlain)
    settings.ts     the settings of the studio (brief 180): one table — key, page, heading, what it changes, its kind, its
                    default, the person's or this computer's, whether a project may set it —, checking, and the value in
                    effect (default → the person's → the project's)
    boardModule.ts  a circuit board as it stands in the robot (brief 181): the module its PCB makes (boardSpec — outline, thickness,
                    drills, hole and site ports, pure and quick), where a placed component stands on it (sitePose), which boards
                    are no longer as their PCBs are (staleBoards), a board with components that is not in the robot (an issue), what
                    each board in the robot carries — one component with it (boardCarriers, brief 189)
    wireLay.ts      laying wires through poses, and testing them against the solids, as one job on plain data — what a
                    worker thread is handed (brief 175)
    geometry.ts     declarative primitives → bounds
    math.ts         transforms (mm, degrees, Z-up)
    mate.ts         port-to-port mating maths
    checks.ts       design rule checks (electrical + mechanical)
    bom.ts          bill of materials
    pinmap.ts       firmware pin map generated from the nets
    sketch.ts       a controller's files as a compilable sketch; compiler message parser
    codegen/        the files Robot Studio writes for a controller from the design (package C4): names (which files, in which
                    language, what each follows — no generator imported, so a command can refuse a write), chain (the joints as
                    a kinematic tree at rest: parents, axes, limbs with their link lengths and tips), drive (how a controller
                    reaches each joint and device through the wiring: a pin of its own, a channel of a driver, or why not),
                    model (the robot as one controller drives it), robotFile and motionsFile (that as C or Python), emit
                    (numbers, names and strings both languages read), checks (a driven joint no controller reaches), index
                    (GENERATORS, generatedSource, generatedFiles, withGenerated: what the sketch, the run folder, the build
                    folder, MCP and the Code place take the files from)
    ai/             the robot's AI models (brief 220): types (a model: what it is, where it came from, its files, what was
                    read from them, the computer it runs on), inspect (what a file says of itself — an ONNX graph's inputs,
                    outputs and weights read through a window, a safetensors header; no library), models (names, limits,
                    a file's format by its name, a model checked whole, what it asks of its computer: modelNeeds for the
                    compute budget), checks (weights kept in a file it lacks), trial (trying a model here, package AI3: how it
                    is called, what a runtime answers, the measurement kept with the model, a runtime's state; durations and
                    rates in words), yamlLite (the part of YAML an exporter's description uses, read without a library), wiring (a
                    policy's wiring as its exporter wrote it — LEAPP's YAML: what each input and output is, the joints in order, the
                    rate, what is fed back; joints matched to the robot's by name; policiesFor: the models that can drive this robot),
                    policy (planPolicy; observe: what a controller on the robot would sense, as the policy's inputs; act: its answer as
                    joint targets — units and order, pure), policyRun (a play: what it was told and what it did, in words),
                    tasks (a learning task, package AI5: its record, its files' paths checked, the design's hash, how it stands
                    against the design), robotBrief (the robot as a trainer is told of it: links and joints by the URDF's names,
                    base, feet, drivers with the assumed servo, how it stands);
                    commands/ai.ts sets and removes one;
                    codegen/aiFile.ts is what code is given of them (robot_ai.py / robot_ai.h)
    codeLinks.ts    what a controller's source file is to the robot: the pins it names, the motion
                    steps that point into it, the controls that reach its board (brief 116)
    codeSearch.ts   Find in Files: text or a regular expression across the controllers' files
    deploy.ts       where a Linux controller's files go (user@host, folder, port), checked; the ssh / tar commands
    programFlow.ts  the guided "Program" steps and port choice (shared by UI and MCP)
    schematic.ts    schematic symbol layout (with the band for a part's picture, brief 114), Tidy
    schematicScope.ts which parts a page or a device view draws, and where
    schematicRouting.ts orthogonal routing of a net's pins (pin to pin, around symbols; started from
                    runs drawn by hand), trunks merged, junction dots
    schematicDrawing.ts a sheet as drawn: its symbols, each net as wires or labels, the runs pin to pin,
                    hops where wires of two nets cross — what the window draws and get_schematic_sheet tells
    schematicWires.ts wires drawn by hand (brief 114): runs pin to pin through bend points, by net id —
                    validation, pruning, the orthogonal line through the bend points
    schematicConnect.ts a pin that rests on a pin or a wire is connected to it (brief 136): what a symbol's pins touch
                    where it stands (one symbol or several moved together), whether a new symbol's place touches
                    nothing, and what a sheet shows that it is not (sheetFindings, brief 150)
    symbols.ts      the standard symbols as strokes and pins; a symbol turned in quarter turns (brief 138)
    schematicEdits.ts when a schematic sheet or a part's electrical side last changed: stamped after every
                    command on what its drawing shows (brief 106)
    schematicNear.ts where a symbol given no place goes, by what it connects to on its page (brief 196): between the two signals it
                    joins, out from the one pin it hangs on, a decoupling capacitor upright by the rail pin it serves; clear of
                    symbols, pins, wires and labels
    compute.ts      the compute profile of a module (brief 217, L1): what a computer is, processor, memory, the accelerator and the
                    performance its maker states (unit and basis, never converted), power, interfaces counted, a module's connector —
                    checked in the module gate; a stated need (ComputeNeed); figures compared only in their own unit and basis
    computeBudget.ts a computer's budget: the rails that feed it and what they give, what is mounted on it, the cameras and CAN
                    devices joined to it, what is to run on it — worked out once; computeRules/ — one rule per file —, COMPUTE_RULES;
                    computeIssues for the design checks
    rules.ts        the one pattern of every list of checks (brief 196): Rule (id, title, what, check), runRules — errors first,
                    counted, a rule that fails reported without stopping the others
    electricalReview/ what the design means electrically (brief 196, B): types, view (every net's kind, voltage from its sources or
                    its name, its sources and loads; every part's role — chip, bought board, resistor … — and logic level), pullups
                    (a signal's pull-ups, an I²C line), rules/ — one per file —, index (ELECTRICAL_RULES, reviewElectrical, railFacts)
    sheetReview/    how a schematic page reads (brief 196): types (SheetView, SheetIssue, SheetRule), view (a page as the window
                    draws it), geometry (bodies, extents, runs, a label's box), rules/ — one check per file —, index (SHEET_RULES,
                    reviewSheet, the page's numbers)
    schematicNotes.ts the notes of a page (brief 166): text beside the circuit, its frame, its box on the sheet, checked
    schematicShapes.ts lines, arrows and rectangles of a page (brief 166, S2): two points each, an arrow's head, checked
    schematicFrame.ts a page's frame of a paper size and the title block (brief 166, S2): its geometry, zones, placed round
                    what a page draws, checked
    schematicErc.ts KiCad's electrical rule check as people read it (brief 166, S2): a violation with its pins, its rule in
                    words, which schematic a result is of (its key), violations grouped by rule
    schematicErcSettings.ts how strict that check is (brief 166, S3): each rule's severity, KiCad's pin conflicts map, KiCad's
                    defaults, what the KiCad project file says of them
    schematicSymbolEdits.ts how this project draws a module's box (brief 166, S3c): each pin's side and order, applied by
                    the project's lookup to the same module object for the same edit
    kicadSexpr.ts   KiCad's s-expressions read as a tree (brief 166, S3d): a node's child, children, numbers, property
    kicadLibrary.ts a symbol of KiCad's libraries as a module (pins with their numbers, names, kinds and sides; units in one
                    box; Device R / C / L as the studio's symbols) and a footprint as pads; footprint filters, ranked
    schematicUnits.ts a box drawn as sub-components (brief 166, S3g, brief 179): which one each pin is in, a first split at a click
                    (supplies apart, ports by the letters their names begin with); the layout of a part in a bundle is schematic.ts's
    componentSpec.ts a component defined from nothing (brief 166, S3e): its pins by number with names, kinds and sides, a pasted
                    pin list read, the module it is (pads joined by number), read back to edit, which modules edit as one
    designBlocks.ts  a design block (brief 166, S3f): symbols kept with the connections among them, their drawn wires and supplies
                    by name, the modules a project may lack; read and checked from a file; said in a few numbers
    kicadSchematic.ts a schematic drawn in KiCad as a project (brief 166, S3d): kicad-cli's netlist and the sheet files read,
                    pages, parts under their references at their places, nets — from text, so it runs in a worker
    schematicBuses.ts a page's buses (brief 166, S3b): their shape, pruned with their nets, where a member's 45° entry
                    meets the line (each at a place of its own), what KiCad's group bus label says
    schematicDirectives.ts a net's directives (brief 166, S3): a differential pair's halves read from names, partners ranked,
                    a pair or a length added to or taken from the board's routing rules, the words a tag on the wire says
    schematicExport.ts what the schematic is exported as (brief 120): the formats, what each is for, the
                    file each writes, the export's name
    pcb.ts          pads in board coordinates, open connections (ratsnest), fabrication rules
    pcbTeardrops.ts teardrops as a board setting: KiCad's parameters, checked (brief 151)
    pcbStitching.ts via stitching: the spec, its marked free vias, what the native job is given (brief 151)
    pcbGraphics.ts  the silkscreen and the mask (brief 155): graphics on four layers (a mask graphic is an opening),
                    checked; the mask settings; a graphic's box, move and words; silkscreen too fine to print; a graphic on a
                    side the stack makes no silkscreen or mask for
    pcbStack.ts     the stack layer by layer (brief 156): 1–10 copper layers with weight, use and display colour, the
                    dielectrics, each side's mask and ink; resolved from the four old fields when a board says nothing more
                    (so its identity is unchanged), checked, merged with a patch, written out whole for an editor
    pcbOutline.ts   the board's shape (brief 159): rounded corners, an outline of its own inside its box, cutouts; checked,
                    as rings for drawing, circuit-json and 3D; onBoard; each corner of an outline of its own rounded by its own
                    radius, an outline drawn anywhere fitted to the box of its cut (brief 161)
    pcbMove.ts      everything on a board moved by one offset: what an outline drawn anywhere does to it (brief 161)
    pcbPadOverrides.ts a pad's own solder mask and paste (brief 159): by part and pad number, checked, patched, in words
    pcbDrawing.ts   the fabrication drawing (brief 159): the outline dimensioned and the notes of what the board says;
                    which graphics are the generator's
    pcbScopedRules.ts rules scoped to nets, two net classes, layers or an area (brief 159): checked to tighten, in words;
                    hasNativeRules (whether KiCad's rules must judge an edit)
    pcbAlign.ts     aligning and distributing components by their courtyards (brief 159); a placed part's box
    pcbZoneLabels.ts where a region writes its net (brief 168): an island's point farthest from its edges (polylabel)
    pcbDrcCopper.ts which of the board's tracks, vias and pads a KiCad violation names, by position, net and layer (briefs 158, 170)
    pcbDrc.ts       KiCad's rule check as people read it (brief 158): a violation, its rule in words, its items and their
                    kind and layer, what it measured; which board a result is of (its key), violations grouped by rule
    boardCircuit.ts the board as a routing job and as circuit-json (for the EDA core)
    boardFiles.ts   the board's parts list and positions as CSV
    templates.ts    parametric mechanical part templates
    joints.ts       joints = mates that keep one freedom; forward kinematics (poseAt); kinematics (what each joint carries,
                    worked out once for a robot) and posedParts (only the parts a pose moves — and, from the pose before,
                    only what the joints that changed carry, every other part keeping its object)
    motion.ts       motions = joints over time: keyframes, interpolation, sampling, speeds
    motionChecks.ts what is wrong with a motion without simulating it (limits, speed, loop)
    ik.ts           inverse kinematics of one limb, solved numerically on the robot's joints
    controls.ts     controls (what the robot can be told: a motion, one motor, stop, a command a board
                    handles) and connections (how commands reach it): names, what each does in words
    annotations.ts  notes the person writes for the agent (brief 204): a note, what it is about (its target), its status, what
                    every answer of an agent carries while notes are queued; commands/annotations.ts adds, edits, removes them
                    and takes them for the agent — no Undo step (ProjectStore.dispatch)
    annotationContext.ts what an agent is told of a note's target (brief 209): one sentence, and the particulars of what was
                    picked — a part's module, group, place, specifications, pins and nets; a connection's pins; a track; code
                    with the lines round it — from the project as it is when the note is sent
    extensions.ts   extensions (brief 133): the apps and tools made for one robot — their names, what starts
                    a file (a script by its interpreter, a program as it is), what a button does in words;
                    their files are on disk in the project folder, never in the project document
    flow.ts         a motion told as a flow (briefs 38, 197): its lanes, the actions live at a time (one a lane), how far
                    through one is, overlaps refused, the code an action points at
    groups.ts       the five standard groups (brief 48): what each is, the group of a part, the
                    check that a kind of wire says how it bends
    drive.ts        a frame of the robot driven in the physics engine; the robot at rest (atRest); a point held (DriveGrab);
                    how it moves (DriveMotion: what a policy is fed); how far it went between two frames (travelled)
    elastic.ts      the elastic band a person holds the robot by (brief 198): its stiffness, damping and limit, the force
    motionTrace.ts  the trace of a motion (brief 199): the tips of the limbs it moves, their paths over a run, a path read at a time
    routes.ts       the route of a wire: places on other parts, in order, and the line laid
                    through them (straight runs, corners as arcs)
    wires.ts        a wire as a thing of its own (brief 58): what its kind looks like, how long it
                    is (given, or what its route needs over the travel of the joints it crosses),
                    its facts, what is wrong with it as laid
    wirePhysics.ts  a wire as a soft rod (brief 207): a chain that keeps its length, resists bending (an implicit
                    step: smooth through its ties), bends no tighter than it may, hangs, is held at its ties — with the
                    direction it runs in there — and kept out of the solids (how it lies in a pose; without solids: how a
                    window follows a pose); buildChain: slack as more points, the points held beside each tie
    distanceField.ts a solid as a grid of distances to its surface: what a wire is pushed out of
    meshField.ts    a point against a solid's mesh: inside or not, how far, the nearest surface
    wireClash.ts    a wire against the solids: where it runs through one (its ends excepted:
                    they are connections), and mending a roughly laid route (settle)
    constraints.ts  mates hold: what holds a part, and the one way it can still move
    interference.ts which pairs to test, relative poses, how a clash is worded (no kernel)
    diagnostics.ts  issue identity, what appeared / was resolved, the diagnostics log
    jobs.ts         a background job as the window and agents are told about it (brief 154)
    solidShape.ts   any module as a feature list (catalog shapes → solids)
    facePort.ts     a face of a solid in words, and as a mounting point (port)
    robotModel/     the robot as a simulator needs it (package L2): types (bodies, inertials, shapes, joints, meshes —
                    SI), build (bodies from rigid groups, joints, feet, what was left out), inertia (a part's mass,
                    centre and tensor from the kernel or its simple shapes; combined), collision (a part's own
                    shapes, hulls, rounded feet), hull (support points in 98 directions → three's ConvexHull), stl,
                    names (safeName, and a joint's name in the description — jointModelName: one rule for the builder
                    and for whoever matches a policy's joints, without loading the builder)
    actuators.ts    rotary motor profiles and catalogue rating conversion (L3)
    actuatorStep.ts fits a recorded servo step under its stated load inertia
    sensors.ts      project-declared simulated IMUs, encoders and contact zones (L3)
    drivebase.ts    drive layout from wheel and steering mates, chassis speed to wheel and steering targets (M1a)
    mjcf.ts         the description as MJCF with its mesh files; the pairs that overlap as built kept apart
    urdf.ts         the description as URDF with its mesh files (Isaac Lab's converter, ROS 2)
    samples/hexapod the reference robot, built by code (section 6c)
    build/          what it takes to build the robot (briefs 94–99, 174, 214): plan (the five steps — buy, make,
                    program, assemble, apps — read from the design), make (the made parts by shop and material,
                    each with its route; the bench work after the machines and its tools), boards (every board,
                    made in the make step: what is soldered on and how, its rails and test points, its controllers;
                    its three phases; the bring-up checklist), boardGuide (what goes where on a board: the board as a
                    map of its parts, each side as it is looked at, as SVG; the parts in the order they are soldered;
                    assembly-guide.html — brief 214), assembly (the order the sub-assemblies give, alike ones as one stage with their
                    kits; the written steps resolved), program (how each controller is programmed: built in,
                    copied, or the maker's tool), status (each step and each phase of a board in words), layout
                    (the build folder, file by file; the step a file of an older folder belongs to now — stepNow), machines (the made parts against the workshop: each shop's machine, the
                    parts that do not fit it, its calibrations), shopping (the list as CSV, PDF and a page to print), pdf
                    (A4 text and rules in Helvetica), readme (the words that go with the files: README, the
                    assembly guide, a board's bring-up, the bench work)
    shops.ts        the shop a made part goes to (brief 174): the machine its shape comes from — a process, and for
                    a machined part the first step of its route (milled or turned)
    processGuides.ts the rules a part is designed by, per shop (brief 174): 3D printing, laser, milling, turning,
                    sheet metal — rules with ids, the heat-set insert table, sources; what the window shows under a
                    shop and get_process_guide gives an agent
    processChecks.ts what a made part asks of its shop that the shop cannot do: a thread tapped into a print, a fit no
                    step makes, class f on a print, a hole a laser cannot cut
    workshop.ts     the person's workshop (brief 174): a machine — printer, laser, mill, lathe — with what it holds,
                    validated; which machine a shop's parts are made on; whether a box fits it (flat, only upright,
                    not at all); a printer's calibration per material and what it comes to for the slicer
    materialSettings.ts how a machine works each material (brief 208): the fields each kind of machine holds for a material
                    (MATERIAL_FIELDS), a setting validated, the one a part takes (its sheet's thickness, else the material's), what
                    a printer's setting tells the slicer (FilamentSettings), the setting in words
    gauge.ts        the calibration gauge: its holes and pegs, where each sits, and the plate as a feature list
    gcode/          G-code as the machine runs it (brief 211): parse (a printer's or a mill's program, one pass over its bytes: every
                    move a segment with its time, feature, layer, tool and a bead's size; arcs cut into short pieces; the slicer's
                    own time by its progress marks), playback (the move and the layer at a time; a line of the file), summary (what an
                    agent is told: layers, extents, time, features, findings against the machine)
    printing.ts     a printed part's settings as numbers (brief 183): the face on the bed, layers, walls, infill, supports —
                    validated, in words; a box and a binary STL turned onto the bed
    slicing.ts      the words to and from the slicers: what a slicer is (SlicerSpec: its name, one compensation number or two, the
                    bed plates it names, the pinned program it runs) — PrusaSlicer, the app's own, and those the added add-ons
                    bring, put in effect (setAddonSlicers; slicerSpecs, slicerName, bedPlates, coreOf) —, a printer's profiles by
                    name, the printers of a vendor bundle, a part's settings as PrusaSlicer's options, a calibration as one XY
                    number with what stays off or as two, the time and filament a sliced file states, a slice as the window and
                    agents are told of it
        printerLink.ts  how a sliced file reaches a printer: a kind of link as data (PrinterLinkSpec: what it is, how its printer is reached,
                    the key it asks for, the fields it holds) — the app's own kinds (folder, PrusaLink, OctoPrint, Moonraker) and
                    those the installed add-ons bring, put in effect (setAddonLinks); a link held to its kind's fields and to the
                    local network; a stored link of a kind whose add-on is not installed, kept
    addons.ts       add-ons, the pure half (briefs 200, 202): the manifest and a source's index, validated; what an add-on brings
                    as data (AddonProvides: kinds of printer link; slicers, each with the pinned program it runs, held to https, a
                    size and a SHA-256); what the window and agents are told (AddonsState); the links and slicers in effect
    discovery.ts    the printers of the local network (brief 185): the multicast DNS question, and the answers read —
                                        the kind of interface, its name, where it answers (a printer that answers as PrusaLink and as OctoPrint counted
                    once). A printer that shows itself its maker's own way is found by its add-on
    package/        the project as a package (section 6d, docs/project-format.md): format (the manifest, paths,
                    how JSON is written), pack (project → files: the layout of the standard), unpack (files →
                    project, by what each file holds), folders (what each standard folder is, in words)
    windows.ts      the windows of the studio (brief 115; a board as it is made, brief 214): what a window of its own shows (a place, or one
                    source file), the name of that view, and in which window a place is shown
    robotView.ts    how the robot is drawn in the 3D view (brief 135): the projection and the display style —
                    window state, cleaned of anything that is not one of them
    making.ts       how a made part is made (brief 137): the kinds of step of a route, the forms of stock,
                    manufacturing data validated as a whole, and what a part leaves unsaid (no material,
                    no route, no stock, a thread no step cuts, a sheet that is not as thick as the part)
    solid.ts        the feature list a solid is made of (schema + validation, no kernel)
    meshCodec.ts    binary mesh format shared by the server and the 3D view
    mesh3mf.ts      a binary STL as a 3MF package: each vertex once, triangles without area left out (brief 212)
    drawing/        the manufacturing drawing of a made part, pure: tolerance (ISO 2768-1 classes,
                    ISO 286 classes as limits, validation), views (which views and from where, where
                    the section is cut), bores (holes and bosses out of the kernel's cylindrical
                    faces; which tolerance finds which), holes (the hole table), layout + sheet +
                    titleBlock + dimension + hatch (the A3 sheet as marks), svg / pdf / dxf (the sheet
                    as a file), outline (the flat DXF and SVG a laser cuts by), checks (a made part without a
                    general tolerance), thread (metric threads: coarse pitch and tap drill); and brief 212: setup
                    (what a person or an agent lays over a drawing — paper, scale, views left out or moved, the
                    hole mode, its own dimensions hidden or moved, items: dimensions, notes, centre marks, lines,
                    shapes — checked), placed (a view as it stands on the sheet: sheet ↔ view ↔ part), annotations
                    (the marks of an ordinate set, an aligned or angular dimension, a leader), annotate (the
                    drawing's own dimensions: ordinates of every face and hole from each view's datum corner,
                    call-outs, radii, chamfers, overall sizes, placed where nothing else stands — a moved one keeps
                    its old place for the others), items (an item drawn and measured; one whose points left the
                    geometry marked), snap (the points of a view a dimension stands on)
    library/        the standard board components (brief 134): electrical (the families and converted footprints of
                    library/electrical, typed), values (IEC 60063 series; "4k7", "100n" read and written), standard
                    (a choice of package, value and rating ↔ its id "std.r.0603.10k.1pct" ↔ its module — made from
                    the id, never listed), body (the 3D body from a package's dimensions), picture (the same as an SVG);
                    and the libraries as packages (brief 148): packages (the format: manifest, index, the packages in
                    effect), assemble (a package from its manifest and files, checked for form), builtin (the packages of
                    library/, built in), check (every part a package makes through the module gate; the address of a
                    source), bearingData (a series of bearings as data, validated), bearings (every bearing as a part: by
                    id, by designation as makers write it, by the room there is), fastenerData (a family of fasteners
                    as data, validated; the thread table), fasteners (every fastener as a part: by id, by its standard
                    or kind and its size as people write it, by need), browse (brief 149: a library as it is looked
                    through — its groups, the parts of a group or of a search a page at a time, the library a part comes
                    from), partDrawing (the dimension drawing of a part from its own data: a view along its axis and one
                    onto its end, its sizes under their letters — marks of drawing/), index (libraryModule: where every
                    lookup of a module ends; the catalogue searched together with the libraries)
    catalog/        built-in module library (motors, electronics, hardware; its bearings and fasteners are the libraries'
                    popular sizes — only what no standard's table holds, such as standoffs, is written by hand; compute/: the
                    computers with a compute profile — Jetson kits and modules, a Pi 5, its AI HATs —, every figure with its source)
  server/      Node only (no Electron imports). Owns the live project.
    store.ts        ProjectStore: state, undo/redo, autosave into the project's package, user library
    package/        the package on disk: PackageFolder (reads a folder, writes the files that changed),
                    locate (by what a file holds: a project.rsproj, a folder, a .robotstudio export or an older file → the folder),
                    archive (a plain zip, written and read)
    http.ts         HTTP server on 127.0.0.1: POST /mcp (agents) + WS /ui (the UI)
    mcp.ts          MCP tool definitions — thin wrappers over commands/queries
    mcp/            one tool file per domain (firmwareTools.ts is the model to follow)
                    standardTools.ts: list_standard_components, standard_component
                    projectLibraryTools.ts: list_project_modules, update_module, remove_module; pcbHoleTools.ts:
                    set_pcb_mounting_hole, remove_pcb_mounting_holes (brief 170)
                    kicadLibraryTools.ts: search_kicad_symbols, get_kicad_symbol, add_kicad_symbol (brief 166, S3d)
                    componentTools.ts: search_kicad_footprints, define_component (brief 166, S3e)
                    schematicWriteTools.ts: write_schematic_page, review_schematic_sheet (brief 196); electricalReviewTools.ts:
                    review_electrical (brief 196, B)
                    computeTools.ts: list_compute_boards, check_compute_budget, and the compute schema define_module takes (brief 217, L1)
                    designBlockTools.ts: list_design_blocks, get_design_block, save_design_block, place_design_block,
                    remove_design_block (brief 166, S3f)
                    bearingTools.ts: list_standard_bearings, find_bearing; fastenerTools.ts: list_standard_fasteners,
                    find_fastener; libraryTools.ts: list_libraries, install_library; libraryBrowseTools.ts: get_library,
                    list_library_parts, get_dimension_drawing (and what get_module says of a part's library)
                    addonTools.ts: list_addons, install_addon, remove_addon (brief 200)
                    annotationTools.ts: list_annotations, acknowledge_annotations (brief 204); mcp.ts adds the queued notes to every answer
                    aiTools.ts: list_ai_models, import_ai_model, set_ai_model, reread_ai_model, remove_ai_model, search_model_hub,
                    get_hub_model, download_hub_model (brief 220), get_ai_runtime, run_ai_model (package AI3)
    Approvals.ts    agent requests that wait for the user's yes/no
    windows/        WindowService: which places and files are in a window of their own (every connected
                    window says what it shows), where a place is shown when somebody asks for it, opening /
                    closing / putting back a window through the shell's hooks (section 5d)
    diagnostics/    DiagnosticsService (runs the analyzers after every change — keeping the answer of each whose
                    inputs did not change, Analyzer.depends — as a background job, logs, tells
                    agents) and its analyzers: RuleAnalyzer, InterferenceAnalyzer (kernel),
                    JointSweepAnalyzer (every joint through its travel). New analyses are
                    added here as an Analyzer. MotionSweep plays a motion through the
                    solids on request (check_motion). BoardAnalyzer: the board's copper
                    against the fabrication rules. ToleranceAnalyzer: a tolerance that no
                    longer finds its hole on the solid.
    samples/        SampleService: the packages of `samples/`, opened as copies; the generator that writes the
                    hexapod's package from its code (shipped.test.ts checks the two agree)
    recent/         RecentProjects: the projects opened lately (recent.json in the data folder),
                    what each holds (read from its package without opening it), opening and
                    forgetting one; Thumbnails: a picture per project (thumbs/ in the data
                    folder) — the Home page's data
    settings/       SettingsService: the person's own settings for every project (settings.json in the data folder, brief
                    180) — checked whole, written whole, told to the windows; the one place that will hand them to an account
    wires/          WireService: how the wires lie in a pose (laid by physics, taken there in
                    stages) — worked out once per wire for what its shape depends on, and kept
                    (brief 69) — that against the kernel's meshes of the parts (check), their
                    shapes for the window (the ones laid so far: it asks again for the rest), and
                    mending a route (settle); WireQueue: the wires waiting to be laid or measured —
                    a portion of about a second at a time on the compute threads, a wire asked for
                    by name first, what nobody wants any more dropped; WireAnalyzer in
                    diagnostics/ reports what it finds after every change — not while the wires are hidden (brief 207)
    sim/            SimEngine: MuJoCo. The only file that may import @mujoco/mujoco. It compiles a model with its
                    meshes, finds bodies that overlap as built and keeps them apart, finds a held part's body.
                    PhysicsShapes: the kernel's hull of each made part and every part's surface, kept per mesh.
                    DriveService: the robot driven live (Controls → Physics) — ticks the
                    engine, sends frames to the window, and may hand the joints to a pilot (DrivePilot: a policy,
                    asked once for each of its own steps); DriveApi + worker + DriveClient run
                    it in a worker thread (`sim-worker`), in the server's thread without one.
    eda/            the EDA core (tscircuit) behind EdaApi: sidecar (loads eda/index.mjs),
                    route (board → autorouter → our copper), Eda (check / Gerber / KiCad),
                    worker + EdaClient. The only folder that knows which packages answer.
    board/          BoardService: autoroute, design-rule check, fabrication and KiCad export
                    BoardFiles: a board in each format it is made from — Gerber and drills, ODB++, IPC-2581, IPC-D-356, the
                    KiCad project (KicadService.release, KiCad's own CLI), the assembly files (brief 212)
                    BoardRobot: the boards in the robot kept as their PCBs are (brief 181) — built by the kernel as a background
                    job once no window shows the PCB place, or when asked; stored without an Undo step (ProjectStore.amend)
    kicad/boardGraphics.ts the board's silkscreen, mask openings and mask settings written into every native board
                    (nativeFootprintBundle), in KiCad 10's own words, with a stable UUID per graphic
    zones/          KiCad's own fill: provider (a private native board, the fixed pcbnew bridge — zones, keepouts,
                    teardrop parameters, free stitching vias, the stitching grid —, kicad-cli refill and DRC),
                    ZoneFillService (one fill or stitching job at a time, committed only to an unchanged board)
    kicad/          KiCad 10 headless (KicadService: ERC, DRC with parity, the fabrication package).
                    KicadLibraries: KiCad's symbol and footprint libraries where KiCad installs them, indexed once in the
                    background, searched; a footprint read from a KiCad project's fp-lib-table or KiCad's (brief 166, S3d);
                    KicadSchematicImport: a .kicad_sch opened — kicad-cli's netlist, the sheet files, built in the compute worker.
                    components: a component defined from nothing as it would be — its footprint read, what does not fit said —
                    and saved as one step (brief 166, S3e); KicadLibraries also searches KiCad's footprints.
                    schematic: the project as .kicad_sch pages; sheetWires (a page's drawn nets
                    as KiCad wires, junctions and a naming label), sheetNotes (what a page draws beside the circuit — notes, lines, arrows, rectangles — and its title block, as KiCad
                    items), sheetBuses (a page's buses and bus entries and its group bus labels, put into the page), ErcService (KiCad's ERC of the whole schematic as a job, kept, told to the windows), sheetPictures (a part's picture as
                    a sheet image); carrierSchematic (the carrier's mating contacts, for parity);
                    schematicExport (the Export dialog's job: a new folder in the destination, the
                    KiCad schematic, and what kicad-cli draws from it)
    blocks/         DesignBlocks: the design blocks kept on this computer, one JSON file each in the data folder's blocks/; saving
                    the open project's symbols as one, placing one (brief 166, S3f). The only code that touches those files.
    threads/        WorkerHost + serve: a heavy engine in a worker thread (kernel, EDA, physics, compute):
                    one request at a time, its time limit running from when the worker starts on it; a
                    request that runs too long fails alone, those waiting go on with a fresh worker
    jobs/           Jobs (brief 154): the server's background work — keyed jobs that supersede or queue, debounced,
                    with progress and a way to stop them; broadcast to the windows ("jobs"), listed over MCP
    compute/        ComputeApi: pure computations too heavy for the server's thread (a wire's distance field, wires laid
                    and measured a portion at a time, a KiCad schematic built as a project), in worker threads
                    (`compute-worker`: up to four for the wires, let go when idle), in the calling thread without one
    kernel/         Open CASCADE behind KernelApi: occt (loader), evaluate (features →
                    shape), Kernel (build / export), drawing (views by hidden-line removal,
                    sections, how far each cylindrical face runs), worker + KernelClient
                    (worker thread). The only folder that may import replicad.
    solids/         SolidService: derives and caches solids, serves meshes by hash,
                    STEP import, STEP / STL export. DrawingService: the drawing of a part
                    (kernel views → the core's sheet), written as SVG / PDF / DXF, and the
                    flat outline of a sheet part (DXF, SVG); a dimension asked for by what it measures, found on the
                    view's geometry and measured there (brief 212). SolidService also writes a printed part as 3MF
    slicer/         The slicers behind SlicerService (briefs 183, 185, 202): releases (PrusaSlicer's pinned download), SlicerLocator
                    and SlicerInstaller (any slicer, by the program its spec names; to disk as it arrives, unpacked only when size
                    and SHA-256 match), program (what a slicer is to the service — vendors, printers, choices, slice — and the job
                    of a slice in no slicer's words: the part's settings, the calibration's numbers, the plate), PrusaSlicer (the
                    app's own, and the only file that starts it: profile queries in a prepared data folder, a slice, the generic
                    profile), SlicerService (the slicers in effect — PrusaSlicer and those the added add-ons bring, asked of
                    AddonService and looked for again when they change —, install and slices as jobs, a printer's profiles found
                    and checked in the slicer they name, results kept until the app closes)
        printer/        PrinterService: the current slice of a part handed to its printer — copied into a folder, uploaded to
                    PrusaLink, OctoPrint or Moonraker on the local network, or handed to the driver an add-on brings for its kind
                    of link; the key a printer asks for kept in printer-keys.json of the data folder, never sent to a window or an
                    agent; standInCert (a throwaway certificate for the tests' TLS stand-ins); discover (asks the local network by
                    multicast DNS who is a printer, and each installed add-on that finds its maker's printers)
    addons/         AddonService (briefs 200, 202): what is offered (the project's own folder of add-ons, the addresses the person
                    added), adding — an official add-on used in place, only its id written down (_own.json); one of an address
                    fetched, every file held to its manifest's size and SHA-256, written beside and swapped in, the old version
                    back when the new one cannot be loaded —, loading (every file held to its manifest again, the module imported,
                    activate(host) called, its drivers — printer links, slicers — held to what its manifest declares) and taking
                    out; host.ts is the host contract (version 2): the only way an add-on's code reaches the studio. The only
                    code that loads an add-on
    gcode/          GcodeService (brief 211): the G-code files the window and agents may simulate — a part's slice, a file the person
                    picked —, each registered under a token the window fetches it by (/gcode/<token>); what a program does worked
                    out in the compute worker
    workshop/       WorkshopService (brief 174): the machines of this computer's workshop and a printer's calibrations,
                    kept in workshop.json of the data folder (replaced, never edited in place; emits "change"); the
                    calibration gauge as an STL through the kernel
    build/          BuildService: writes the build folder, one folder per step — the shopping list, made
                    parts through the kernel and the bench work, every board through the EDA core with its
                    assembly guide and bring-up checklist, the controllers' sketches and compiled programs, the
                    robot's assembly guide,
                    the apps' files — only into a folder it made, removing only what its own manifest
                    (build.json) says it wrote
    serial/         SerialMonitor: arduino-cli's `monitor` on the port the person chose; agents read only
    python/         RunService (the Run console: a Python file run here, a Linux controller deployed over
                    SSH, a program of an extension), interpreters (the computer's Pythons), sourceTree (a
                    controller's files in a run folder), hosted (a program started so that its console is
                    hidden and its own windows show; ending it with everything it started)
    library/        LibraryService: the library packages a person added — sources (addresses of an index), what each
                    offers, fetching a package, checking it whole, keeping it in the data folder (library/packages) and
                    putting it in effect (brief 148). The only code that reaches the network for a library.
    training/       TrainingService (package AI4): the trainers in effect and whether this computer can train with each, a run as a
                    background job — each program a trainer names started, its lines logged (ai/runs/<id>/log.txt) and read by the
                    trainer, the whole tree stopped, its model brought in through ModelService, its record written beside its log and
                    taken back in —; scriptTrainer (the app's own trainer: a command in its folder, followed by its JSON lines);
                    TaskService (package AI5: a learning task written by its trainer's add-on from the robot's brief, its files
                    and the robot's URDF written into ai/tasks/<id>/, read and written one file at a time, written again keeping
                    edits, made ready for a run). The only code that touches a task's files
    ai/             ModelService (a model's files in the project's ai/models/<id>/: brought in, hashed, read, recorded;
                    what goes beside a controller's code on Run and Deploy) and ModelHub (Hugging Face: search, a
                    repository's files at a revision, a download as a job checked against the hub's sizes and checksums).
                    The only code that touches those files or asks the hub. runtime/ (package AI3): InferenceRuntime (what a
                    runtime is to the studio: the formats it runs, whether it can run here, a run), OnnxRuntime (ONNX Runtime of
                    runtimes/onnx, a process a run — the only file that starts it), ModelTrials (a trial as a background job,
                    the whole result until the app closes, the measurement kept with the model as no Undo step), PolicyPlayer (a
                    policy played on the robot in the physics by its wiring: a run with numbers as a background job — simulate —,
                    and the pilot of the live drive — fly, steer, release)
    extensions/     ExtensionService: an extension's files in the project folder (taken in as texts, files,
                    a folder or a zip — checked before anything is written), what is on disk, and pressing a
                    button: asked once for each extension of a project on this computer
                    (trusted-extensions.json in the data folder). The only code that touches those files.
    language/       clangd behind LanguageService: ClangdClient, LanguageWorkspace (source mirrors),
                    CompilationDatabase, requests (kind → LSP request), results (LSP → our shapes),
                    applyRename (one Undo step)
    firmware/       arduino-cli: releases (pinned downloads), CliLocator, CliInstaller,
                    ArduinoCli (process wrapper), SketchWorkspace, CompileOutput,
                    FirmwareService (orchestration only)
  main/        Electron shell: starts the server, opens the windows, native dialogs. windows.ts: the main
               window and one for each place or file taken out of it (the same page, loaded with what it
               shows in its address); layout.ts: which windows were out and where, kept in windows.json
               of the data folder, and the geometry of putting a window on a screen (pure, tested). voiceTyping.ts:
               Windows voice typing opened on a note being spoken (Win+H, pressed through PowerShell; brief 204).
  renderer/    React UI. A *client* of the server over WebSocket. Holds no authority.
    src/app/        App (the window's composition — the main window's, and a window of its own's),
                    workspaces.ts (the nine places, and control mode), shortcuts.ts
    src/state/      store.ts (zustand), api.ts (the WebSocket client; reads from the address what this
                    window shows), popups.ts (a window of its own in a plain browser, where no shell makes one),
                    settings.ts (useSetting / settingNow: a setting as it is in effect here; setting the person's or the project's)
    src/shell/      BackgroundWork (the server's background work: in the bar at the foot of PCB and Code, in the
                    corner elsewhere; every job on a click, brief 154), TopBar (project, the places by name, pills, theme; barRows — one row or two, by the room measured), WindowBar (the bar of a window of
                    its own), ProjectMenu, Pills (health — or reconnecting, in its place —, agent), InsightPanel (what the pills
                    open: problems, agent activity, parts list), Toasts, ErrorBoundary — the frame around
                    every place
    src/features/   one folder per thing the window does:
      robot/        the 3D view: Assembly3D, RobotDock (its few tools, "Pose", "Details" of what is
                    selected, and what a picked face is), ViewOffset (keeps the robot clear of the
                    outline — never of the Details panel, brief 129), RobotMenu + menuItems (the
                    right-click menu of a part, a sub-assembly or the view; the outline opens it
                    too), mover (what the selection may move),
                    facePick (pick mode: the face under the cursor, the picked face),
                    JointMover (useBodyDrag + bodyTravel: drag a part by its body;
                    JointHandle: the ring), GroupMover, CameraRig, PartObject, Wires (the wires as solid
                    meshes, a bunch of 48 each — written again in place where a wire moved, and only that
                    stretch sent to the graphics card), useWireShapes (asks the server how the wires lie once the pose is
                    still; lets them follow their ties as wires while it changes; asks nothing while none is shown) on
                    wireCarry (a wire carried by its parts — pure —, WireCarrier, which carries a wire again only when its
                    shape or one of its parts is another object, lets the wires that move follow by a few steps of their
                    physics within a budget, and brings them to rest once the pose stands still (brief 207), and heldAfter: what the window holds of the server's wires after an answer — a wire keeps the shape it had, with where its parts stood then, until its new one comes), partsById (the parts of the robot by id, once for a list), Breadcrumb (the bar over the view: where
                    you are in the robot and, behind a line, ViewModes + viewIcons — how it is drawn, brief 135, and where it looks from: the cube's dropdown, brief 192),
                    projection (the view's two cameras: where it stands is told as a direction and a
                    distance, so a view passes from one projection to the other without a jump)
                    keys/ (brief 144): keymap (every key of the 3D view, SolidWorks' among them — the one
                    table the window acts by and the list of keys is drawn from), orient (standard views,
                    turning, moving, Normal To — pure), ViewKeys (in the canvas: eases the camera there; Tab /
                    Shift+Tab under the pointer), robotKeys (what a key does), KeysSheet (the list, ?),
                    OrientIcon, viewBus (a key's camera move on its way to the canvas; where the pointer is)
                    cube/ (brief 190): cubeModel (the view cube — 26 regions, each face cut in nine tiles, drawn from a
                    camera's turn in perspective or parallel; pure), cameraPose (how this window's 3D camera stands, written
                    by CameraPoseSync in the canvas on a frame in which it moved), ViewCube (the cube as SVG: a click looks
                    from a region, a drag turns the view), ViewSelector (large around what the view looks at: Ctrl held, or Ctrl+Space)
                    pose/ (brief 175): PoseLayer (where the parts of a view stand right now — written onto their
                    objects, never rendered: a pose being shown, the gizmo's rigid move), PosePreview (listens to the
                    store and moves the parts; posesAt, shared with the wires: each pose worked out from the one before);
                    RobotWires (the wires following a pose, the only component that renders for one — and of the wires,
                    only those tied to a part that moved are carried or routed again); a `scope` on Assembly3D draws one sub-assembly or one part alone
                    PartCallout + partCalloutModel (pure) (an electrical part selected in the robot called out, standing on where the
                    pose layer has it — standsOf —; its way to the schematic, the PCB, its code, its details; brief 186)
                    batch/ (brief 175): batches (which parts of a view are drawn together — one module, one look — and what
                    a batch's numbers do when its parts come, go or move; pure), PartBatch (a batch in the scene: its
                    InstanceSet, each part told where it stands by the pose layer), hit (the part a hit belongs to: a copy
                    by its number, a part drawn by itself by its object); partEvents (what a click, a double-click and a
                    right-click on a part do, however it is drawn — on what a circuit board carries, the board's: pickedAs, brief 189); PartObject is the part drawn by itself — the one that
                    shows its mounting points, and those whose faces are picked
      wiring/       the schematic: WiringView (composition), wiringModel (the core's drawing of the
                    sheet with the theme's colours), SymbolBox (with a part's picture), NetLines (wires
                    with their hops), NetList, useSymbolDrag; WireEditor + useWireDrag + wireEdit (a
                    selected net's wires dragged segment by segment — pure where it can be, brief 114);
                    SheetNavigator (the groups, boards and sheets), SchematicListPage +
                    schematicListModel (a group or a board as a list — pure) + SheetThumbnail
                    (a sheet in miniature) (brief 106); SchematicMoreMenu ("⋮" at the end of the
                    bar) + SchematicExportDialog (formats, then the destination folder; brief 120);
                    useBoxSelect (a box drawn on the empty sheet selects), useSheetEditing (turn, mirror, copy,
                    paste, duplicate, select all, no-connect flags, labels — and the keys that ask for them),
                    sheetClipboard (what this window copied), sheetMenu + SheetMarks (what is wrong, where) (brief 150);
                    SheetNotes (a page's notes, drawn and dragged), navigatorMenu (the right-click menus of the navigator,
                    the page tabs, the System overview and the list pages), SchematicFind (Ctrl+F), SchematicNoteDialog,
                    SchematicNetDialog (a pin joined to a net by its name), SchematicRenameDialog, SchematicValueDialog
                    (a standard part's value changed in place) (brief 166); SheetFrame (a page's frame and title block),
                    SheetShapes (its lines, arrows, rectangles), SchematicFrameDialog, SchematicErcPanel + schematicErc.css
                    (KiCad's rule check, listed by rule) (brief 166, S2); SchematicErcSettings (its rules and pin map),
                    SheetDirectives (a net's tag on its wire), SchematicLengthDialog, SchematicRepeatDialog (brief 166, S3);
                    SheetBuses (a page's buses, their entries and names), SchematicBusDialog (brief 166, S3b);
                    SchematicSymbolDialog (a box's pins on its four sides, with the box as it will be) (brief 166, S3c);
                    SchematicComponentDialog (one of the project's own components changed whole) (brief 166, S3e);
                    DesignBlockPicker (the blocks kept, searched, the one chosen drawn as it will be placed) +
                    SchematicBlockSaveDialog + designBlocks.css (brief 166, S3f); SchematicUnitsDialog + schematicUnits.css (a box
                    split into sub-components; SymbolBox draws a part's bundle) (brief 166, S3g, brief 179); ElectricalReviewSection (the
                    design review at the top of the Check panel) (brief 196, B)
      code/         the Code place as a JetBrains-style IDE (brief 116): FirmwareView (composition),
                    model/ (pure: keymap — JetBrains' keys, lineAuthors — who changed which line,
                    symbols, match — popup matching), editor/ (Monaco: sources — one model per
                    file, CodeEditor, clangd — the query bridge, providers — every language
                    feature, diagnostics, useDecorations — gutter marks, useSourceModels, keybindings),
                    ide/ (codeStore — tabs, tool windows, bookmarks, history, authors; actions — every
                    action by name; MainToolbar, ToolStripe, ToolWindowFrame, EditorTabs, Breadcrumbs,
                    StatusLine, InspectionWidget, usePlaceKeys), windows/ (one file per tool window),
                    popups/ (Search Everywhere, Recent Files, File Structure, Find in Files, Rename,
                    Keymap), ProgramPanel + BuildOutput (the guided Program flow), code.css;
                    FileWindow (one source file in a window of its own)
      editor/       a sub-assembly or a part edited by itself in a window of its own (brief 175): EditorWindow (the 3D
                    view scoped to it; a part's details pinned beside it), PartDesign (the Shape tab: a template part's
                    dimensions, a feature part's list), editor.css
      windows/      tearOff (dragging a thing out of where it lives makes it a window: a place out of the
                    top bar, a file out of the file list; Shift+click does the same), windows.css
      board/        the PCB: BoardView (composition), BoardSheet (the drawing),
                    BoardToolbar, BoardActions (route / order), PartsTray,
                    useFootprintDrag, useRouting (copper by hand, with vias), boardMenu (the
                    right-click menu of the canvas: Properties are asked for there, brief 129),
                    copperHandles + useCopperPress (copper dragged where it lies with Select, its cursor
                    turned to the track), BoardCopperFields (a track's width, a via's size; brief 152)
                    BoardContext + details/ (the PCB's Details panel, brief 153: boardDetailsModel — tabs,
                    framing, a net's copper, pure —, pcbArt and copperArt — the pictures —, ComponentDetails,
                    CopperDetails, BoardSummary, PlacementFields, pcbDetails.css)
                    graphics/ (brief 155: the silkscreen and the mask — graphicsModel, what a tool draws of its clicks,
                    pure —, useBoardGraphics, BoardGraphicsArtwork on the sheet, BoardGraphicsPanel, BoardGraphicsDrawingBar,
                    graphics.css); three/BoardArtwork3D (the ink and the bare copper of an opening on the 3D board)
                    navigator/ (brief 156: navTreeModel — the nets by kind or net class, the components by kind or side,
                    pure —, NavTree — a group's head and its rows on one line, navTree.css), used by BoardNets, PartsTray and
                    BoardLayers; dialogs/StackupSettings + stackEdit (the stack edited row by row — adding, removing, one or
                    two sides, scaling — pure and tested) + stackEditor.css
                    PickFilter + pickFilter.css (the selection filter: what a click picks)
                    boardRegionPick (the regions under a point, picked by area, in turn — pure), BoardMeasure + measureModel
                    (the measure tool), dialogs/BoardAddDialogs (Add via, mounting hole), dialogs/BoardShape (the board's
                    shape on the Board page; brief 159); details/PadMaskPaste (a pad's own mask and paste),
                    dialogs/ScopedRulesSettings + scopedRules.css (Board setup's Scoped rules), BoardRuleAreas (an area
                    rule as a room), boardBoxSelect (the components a box takes — pure);
                    layers/ (brief 162: BoardLayerPanel — the current layer's own panel —, CopperLayerBody, SideSettings — a
                    silkscreen's ink, a mask's colour, this side only —, layerPanel.css; brief 163: layerView — single layer
                    mode and each layer's eye, pure —, LayerMenu — a layer's right-click menu); graphics/BoardMaskOpenings (a
                    mask shown alone: where it is open); holes/ (brief 164: drillModel — every hole and the drill table, pure —,
                    useBoardHoles — mounting holes picked and dragged —, BoardHoles — the drill map and their handles), and
                    layers/DrillLayerBody (the drill layer's Properties); outline/ (brief 161: outlineModel —
                    the outline as an editor holds it, pure —, useBoardOutline, BoardOutlineHandles on the board,
                    OutlineLayerBody in the panel)
                    SilkMarks (a footprint's silkscreen marks on the board, the Details picture and the library preview; brief 168)
                    three/ComponentCallout + calloutModel (pure) (the selected component called out in 3D; brief 169 — the card is three/Callout)
                    BoardRegionsBar + pcbRegions.css (the regions' state over the board: out of date, Rebuild regions, Auto
                    rebuild; brief 158); details/RegionDetails + regionModel + regionArt (a region's properties on a
                    double-click, with pictures); drc/ (the rule check: BoardDrcPanel, BoardViolations — the marks on the
                    board —, drcOverlayModel — where a violation's mark goes and what the view frames, pure; which copper it names is core/pcbDrcCopper —, drc.css)
      parts/        mechanical design (templates, kernel preview, custom parts)
      outline/      the robot's outline: treeModel (the rows: groups → sub-assemblies → parts,
                    pure), AssemblyTree (composition), GroupRow (with its eye), AssemblyRow,
                    PartRow, useTreeDrop (drag onto a sub-assembly or a group)
      add/          the Add dialog: AddDialog (the four kinds), CatalogPicker + CatalogFilters (groups, kinds and the
                    libraries) + CatalogList + PartRow (one row) + ModuleDetails (the picked part: 3D, or its
                    dimension drawing / footprint, brief 149), LibraryBrowser (one library opened: its groups, each
                    onto its parts; LibraryAbout), NewAssembly, NewDesign, NewControl (a control or a connection),
                    addModule
      inspector/    the sections a thing's details are made of, shared by the Details panel, the
                    Project place and the Add dialog: sections/ (HowMade, Program, WiredTo, Mating,
                    Pins, Wire, Drawing, Specs, Transform …), JointsPanel (every joint's slider),
                    inspector.css — each section loads it itself. The card that opened on a click
                    lived here; it is gone (brief 129)
      details/      the Details panel (brief 129): DetailsPanel (what is selected, when it is asked
                    for — in the 3D views and beside the schematic's stage), DetailsFrame (head,
                    tabs, body), PartDetails + tabs/ (PartOverview, Making — the Build tab — with
                    MakeIt — making it on the workshop's machine, its slice and the printer, brief 201 —,
                    SpecSheet, Wiring, Placement — the Hierarchy tab in the 3D places), PartHero (the part alone in 3D), Moves (a joint as a dial),
                    AssemblyDetails, SelectionDetails, NetDetails (a connection), blocks (block,
                    number tile, meter, group bar), detailsModel (which tabs a part has, what a
                    connection carries, numbers as words — pure), process (a picture and a line
                    per process; what is known of a material), details.css
      libraries/    LibrariesDialog (brief 148): the library packages in effect, the sources, and adding a package of a
      addons/       AddonsBody (briefs 200, 202): the Add-ons page of Settings — what is added, what each source offers (the official ones: Add, nothing downloaded), one button each; addons.css
                    source with one click; libraries.css
      library/      ComponentTabs (the families and the catalogue as one row of the app's tabs, brief 140),
                    StandardPartPicker (one family: kind with its picture, surface-mount and through-hole side by
                    side → package → value and rating; shows the part's picture, symbol and footprint to scale),
                    FootprintPreview, KicadPartPicker (a part of KiCad's libraries: searched, its footprint chosen, the
                    symbol and footprint shown before it is added — brief 166, S3d), ComponentEditor (a component defined
                    from nothing or changed: pins typed or pasted, a footprint of KiCad's searched, the symbol and footprint
                    shown — S3e), useAnswer (asks the server, forgets a stale answer), library.css
      insight/      ChecksPanel, ActivityFeed, BomTable (what the InsightPanel shows)
      motion/       MotionView (the robot + the bar), MotionBar (the transport row), usePlayback (the clock;
                    shows a moment as a preview), motion.css; sequencer/ (brief 197): Sequencer (the gates, the
                    lanes, the poses, the time cursor, the links between them), ActionBlock (one action on its
                    lane), Gate (what starts and ends it), CodeCard (the code behind an action), sequencerModel
                    (the time scale, ticks, where a click lands, the joints' curves — pure), sequencer.css; trace/
                    (brief 199): MotionTrace (the trails in the scene, written in place every frame), traceRibbon
                    (a ribbon facing the eye, fading to its tail — pure)
      controls/     control mode of the Robot place: ControlsView, DeviceViews (keyboard, gamepad),
                    ControlList, useDrive (keys and a gamepad give their controls, as a preview),
                    usePhysics (the Physics switch: the server's drive follows the preview);
                    PolicyPilot (package AI3: a policy of the AI place drives instead of the linked keys — W A S D Q E tell
                    it where to go);
                    ControlOutline + ControlGroup (the controls and the connections as two groups
                    of the robot's outline, which open like the groups above them); grab/ (brief 198):
                    PhysicsGrab (a press on a part holds it by the band; in the canvas), GrabBand (the band,
                    its rings and how hard it pulls), grabModel (thickness, sag, colour — pure), grab.css
      agent/        McpDialog, ApprovalDialog
      build/        the Build place (briefs 94–99, 133, 174, 214): BuildView (composition), BuildPanel (the five
                    steps, each with PictureStrip in its header — a few of its things as small overlapping pictures, then
                    three dots — and the shown one with StepTree under it: its sections as a tree, stepTreeModel (pure, brief
                    216) — or the folder as files: FileTree; the build folder and "Export all"), ScenePicture (parts drawn where
                    they stand: a sub-assembly, an assembly step with where it goes faded round it — stepScene), one sheet
                    per step — SectionFolder (the head of a section: a yellow folder with its picture, brief 205), BuySheet (each part with its picture), MakeSheet (composition: what to do next,
                    the shops, the bench) with make/ (brief 203: makeProgress — the path of the step and what to do now,
                    pure —, MakeNext, ShopSection, PartRow + PartSpec — a part a row, opened on a click —, ExportMenu,
                    BenchSection, ops — a step's icon —, make.css) and ShopRules (a shop's design rules, folded),
                    make/BoardsSection (each circuit board in short with its three phases; it opens the board's window),
                    board/ (brief 214: BoardWindow — a board as it is made, in a window of its own: BoardOrder, BoardGuide
                    — the map and the parts in the order they are soldered, linked by pointing —, BoardTest, boardWindow.css),
                    ProgramSheet (every controller, by the board it sits on, then the bought boards) with ControllerCard
                    (one controller: reuses code/ProgramPanel), AssembleSheet with assemble/ (StepPlayer — the steps one at
                    a time, each with its picture and its parts' pictures —, Kits — each stage drawn built —, assemble.css), AppsSheet (the apps by where they run, the console of what a button
                    started, the question before a first run) —, SheetHead (the head every sheet shares,
                    Fact, Tag), ToolCard (one extension as an app), ToolAvatar (its picture or icon),
                    useBuild, useExtensions (what the server knows of their files; pressing, removing),
                    build.css; workshop/ (brief 174): WorkshopDialog (the machines, the one picked in its tabs),
                    MachineForm, CalibrationForm (the gauge and what the caliper reads), MaterialsForm (how it works each
                    material — brief 208), GaugeArt (the gauge
                    to scale), MachineBar (a shop's machine under its head in Make: does every part fit,
                    what to tell the slicer), MachineArt (the machines drawn: printer, laser, mill, lathe, press brake,
                    board — brief 203), useWorkshop, workshop.css; SlicerForm (a printer's Slicer tab: the slicers in
                                        effect and the add-on that would bring another; install a slicer's program, or its maker, model, nozzle and profiles; the bed plate on it), LinkFields (how files reach it,
                    its key, and whatever fields its kind of link declares — an add-on's too),
                    SliceBar (under a printer in Make: the slicer and profiles, how many parts are sliced, Slice all;
                    SliceLine — a part's time and filament, Show, Send; useSliceOf), useSlicer
      drawing/      a made part's drawing in a window of its own (brief 212): DrawingWindow (composition, keys, print, export),
                    DrawingCanvas (the sheet: pan and zoom, the tools, dragging, previews, the note being written),
                    DrawingToolbar (the tools by group, Print, Export, AI Annotate), DrawingPanel (the sheet's setup and what
                    is picked: a dimension's tolerance, fit, text; a note; the drawing's own dimensions with their eyes),
                    SheetMarks (marks as SVG, grouped by what they belong to), drawingModel (views, picking, what a tool
                    makes of its clicks, what a drag does — pure), print (the sheet at its real size), drawing.css
      toolpath/     the simulation of G-code (brief 211): ToolpathDialog (read, then simulated), toolpath.worker (the file read and
                    interpreted off the page's thread), loadToolpath, pathMesh (every bead or cut an instance of a prism on the
                    graphics card, travels as lines; the shader hides what is not made yet), ToolpathScene (the bed or the stock, the
                    path, the nozzle or the cutter, framing), clock (where it plays, how fast), Transport, Overlays (what the machine
                    is doing, the G-code it is on, the layers), SidePanel, featureColors, openToolpath, toolpath.css
      project/      the Project place: ProjectView (composition), treeModel (the package's files as folders — pure),
                    FileTree, FolderIcon (each standard folder's own icon, brief 110), FilePreview (one file:
                    its overview, or the file itself), SourceView (the file
                    in Monaco: a source file edited, the rest read), codeOutline (what a source file holds —
                    pure), BoardThumb, useProjectFiles; views/ — one overview per kind of file (brief 109):
                    overviewOf (which view a file gets), blocks (the shared page, numbers, blocks, tags),
                    Project, Assembly, Joints, Wires, Motion, Nets, Schematic, Board, Targets, Code,
                    Controls, Connections, Extensions, Asset overviews and ModuleView (a part in 3D beside its sheet)
      home/         the Home page behind "Robot Studio" (brief 102): HomeView (composition),
                    StartActions (new / open / the samples), ContinueCard (the project open now),
                    RecentCard, AgentStrip, useRecent; goHome + snapshot (the picture of the
                    robot taken from the 3D view as the person leaves it), home.css
      ai/           the AI place (brief 220): AiView (composition), ModelList (the models by task, then the training runs); train/
                    (package AI4: useTraining, RunSheet — a run's page —, RunChart — one metric over its steps —, NewRunDialog — the
                    trainers and a recipe drawn from their declarations —, trainingModel, pure; training.css; package AI5: useTasks,
                    TaskSheet — a learning task's page —, NewTaskDialog — the kinds the trainers write and their options), aiModel (what is wrong
                    with each, its stages; pure), useModels, TaskIcon, sheet/ (ModelSheet: head, stages, numbers;
                    ModelSignature: inputs → the model → outputs; RunsOn: the computer and the memory meter; InCode: the
                    generated interface; ModelFiles; TryIt: running it on this computer — what it is fed with, what a call costs,
                    what comes out; PlayIt: a policy played on the robot in the physics — the command, the body's path from above,
                    what it did against what it was told), add/ (AddModelDialog: from this computer; HubPicker: Hugging Face), ai.css
      settings/     the Settings place behind the gear (brief 180): SettingsView (the pages on the left, the page, All
                    projects / This project), settingsPages (the pages, in the top bar's order, then what the studio
                    connects to), SettingRow (one setting of the table: its control by kind, where its value comes from),
                    pictures (what a choice does, drawn), blocks (theme, how the robot is drawn, the code as the editor
                    shows it, the build's folders), ToolsPage (the programs on this computer), settings.css; the Workshop,
                    Agents and Libraries pages are the bodies of their dialogs (WorkshopBody, AgentConnection, LibrariesBody)
      annotate/     notes for the agent (brief 204): AnnotateButton (the purple button — in a place's bar, or floating where
                    it has none — and the queue it carries: AI Annotate, a line, the count and the arrow that opens it, brief 210), AnnotationTray (the queue beside it), AnnotationComposer (a note written
                    beside what it is about), AnnotationsDialog (every note), AnnotateLayer (the mode: a click picks, a note opens;
                    what the agent did, as toasts), targets (what a place picked — useAnnotatePlace for a place that keeps its own
                    selection), reveal (back to what a note is about), dictation + NoteMic (speech: the page's own recognition, or
                    Windows voice typing), annotate.css; brief 209: haloRules (what a click on an element of a flat place would
                    pick, as a box or as its own shapes — pure), AnnotateHalo2D (that lit under the pointer, and what an open note
                    is about, breathing), AnnotateScene3D (in a 3D view of the robot: the part under the pointer drawn again in
                    purple, and the leader with its ripple on the part of a note opened from the queue)
    src/ui/         shared controls, stable (useStable: a handler that never changes identity, for memoized drawings),
                    PartKindIcon (the small picture of a kind of hardware — servo, battery, camera …; brief 193),
                    PartThumb + partThumb.css (a small picture of a part in a list: its own picture, a standard component's, or
                    drawn in 3D; brief 203),
                    useSheetView (pan / zoom of a flat drawing), GroupIcon (a
                    standard group's icon in its colour), assemblyLabel ("Robot › Leg 1 › Foot"), Tabs + tabs.css
                    (the app's tabs, brief 140: the Details panel's and the Add dialog's), Spotlight + spotlight.css (the ring round
                    a thing shown from elsewhere on a flat drawing — a symbol, a footprint —, briefs 173, 186)
    src/three/      partPictures.ts (small pictures of parts drawn by one offscreen renderer, one a task, kept for the session; brief 203 —
                    and scenes of parts where they stand, the faded ones with their edges, brief 214),
                    Callout + callout.css (a thing called out in 3D: the leader line, its dot and the card with its buttons — the PCB's
                    components and the robot's parts, briefs 169, 186), scene helpers, kernel meshes, theme.ts (the 3D scene's colours per theme),
                    tubes.ts (many round tubes as one mesh: what the wires are drawn with — on a smooth curve through
                    their points, rings where it bends, ends closed and round (brief 207); a box for every tube, so that
                    where the mesh lies, which stretches of its buffers were written and what a ray meets are told
                    without going through every vertex)
                    instances.ts (one shape drawn many times: an instanced mesh for each kind of material and instanced
                    edge lines, on one shared buffer of matrices — what the parts of a robot are drawn with)
                    display.ts (the materials of a part's look in each display style), Studio.tsx (the
                    realistic display: its lights, its floor, the pass that darkens where surfaces meet)
    src/styles/     tokens.css (the only place colours are defined, once per theme), shell.css (the
                    frame: top bar, floating panels, dock), app.css (the places); new feature styles
                    live beside the feature (inspector.css, controls.css, flow.css)
```

### Rules that follow from this layout

- `src/core` must stay pure and deterministic. It may import `three` **only for maths**
  (Vector3/Quaternion/Matrix4). No rendering code, no I/O.
- **On disk the project is a package** (section 6d): a folder in the standard layout, named by its manifest
  `project.rsproj` (exported, one `.robotstudio` file, brief 157). Nothing of a project may be kept anywhere else — not in the app's data folder, not
  in the window. `src/core/package/pack.ts` is the one place that says which part of the project goes to
  which file.
- The **server owns the project**. The renderer never mutates its copy; it sends
  `dispatch(command)` and re-renders when the server broadcasts the new project.
  Optimistic local state is allowed only for in-flight gestures (dragging).
- Renderer files import each other through the `@/` alias (`@/state/store`), never by
  relative paths across folders, so a file can move without breaking its users.
- The renderer talks to the server **only** through `src/renderer/src/state/api.ts`
  (WebSocket). There is deliberately no Electron IPC/preload: the same UI runs inside the
  Electron window and in a plain browser tab at `http://localhost:5173`, which is how
  agents preview it.
- **Every window is the same page** (brief 115, section 5d). What a window of its own shows
  is in its address (`?view=place:schematic`, `?view=file:U1:main.ino`), read once in
  `state/api.ts` (`client.view`) and told to the server when the socket connects. In the
  desktop app windows are made by the shell, asked through the server (`window.open` →
  the `openWindow` hook) — never by `window.open` from a page; only a plain browser tab
  opens its own (`state/popups.ts`).
- **One `UiState`, shared by all windows — except the place.** `workspace` is the place of
  the main window; a window of its own keeps the place of its address. Everything else a
  window reports (`ui.update`) is sent on to the other windows. What lives only in the
  renderer's store (a joint being dragged, the selected net, an open panel) is that
  window's alone: if two windows must agree on it, it belongs in `UiState`.
- The MCP endpoint is **stateless Streamable HTTP** on `127.0.0.1` only, with Host/Origin
  checks. Do not bind to `0.0.0.0`, do not add remote access without the owner asking.

### Conventions (also what MCP clients are told)

- Units: **millimetres** and **degrees**. World is **Z-up**, right-handed.
- Rotations are Euler XYZ in degrees.
- Geometry primitives are **centred on their `position`**; cylinder / tube / extrude axis
  is local **+Z**.
- Part ids are reference designators (`U1`, `M2`, `B3`) and never change. Pins are
  addressed as `PART.PIN` (`U1.D13`), mechanical ports as `PART.PORT` (`M1.shaft`).
- Motors: output shaft along +Z, mounting face at z = 0.

---

