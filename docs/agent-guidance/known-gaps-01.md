### Not built yet (do not present these as existing)

- L3 models are rotary and their identified response covers an unsaturated position step at the recording fixture's inertia. Linear transmissions, measured backlash, thermal effects, hardware calibration and torque commands in the app's pose controls remain open. The sensor channels are ideal. Camera, lidar, noise models and automatic links into training observations are open. Isaac Lab configuration was verified offline on an in-memory stage.

- Wheeled bases (M1a and P1): the proof is in MuJoCo on flat ground. Motor and steering responses have no hardware calibration. The mecanum roller profile and mass distribution are approximate and travel with MJCF. URDF retains the wheel envelope. Linked mechanical steering, suspension and running a drive on hardware remain open.

- The AI place (brief 220): **nothing trains, fine-tunes or converts a model yet** (a model is run here only as a trial: the next bullet) — the place manages models that were made
  elsewhere, and offers none of those steps until they are built (`docs/ai-place-plan.md`, AI3 – AI8); so there are no runs, datasets,
  versions or evaluations in a project, and a model's memory need is what somebody states, else the size of its weights taken as the
  least: what a trial measures here is not taken for it. **Read**: ONNX and safetensors only; GGUF, TensorFlow Lite, PyTorch and TensorRT files are kept and
  deployed unread; one file of a real exporter was read — spike L0's H1 policy (LEAPP 0.7.2, PyTorch 2.11.0), by hand in a sandbox —
  while the ONNX files of the tests are written by hand, byte for byte as ONNX lays them out. An ONNX model with control flow
  or sequence and map types is read for its tensors only. **Size**: all the models of a project together at most 768 MB (the
  one-file export); a model of gigabytes needs a store outside the project, which is not built. **Hugging Face**: public models
  only (no token, so no gated or private model); the search is the hub's own, the most downloaded first, twenty hits, no paging;
  **no file has been downloaded from the real hub** — search and a repository's file list were read from it, the download was
  tested against a stand-in; a download cannot be resumed; no other hub. **Deployment** is the model's files copied beside the
  code: nothing installs a runtime on the device, builds a TensorRT engine there or checks the file arrived; for a microcontroller
  the interface names the file, but a model is not turned into a C array for TensorFlow Lite Micro, so nothing loads it there yet.
  The place has no selection of its own for a note to the agent (a note written there is about the place), a model is not shown
  in the Project place beyond its files' names, and which model is open is this window's alone (an agent cannot show one). The
  desktop's file dialog was not tried (the sandbox is a browser: a path was typed); the place was looked at in an offscreen window.
- Playing a policy (brief 220, package AI3 — its second part): **the studio's simulation, not a proof** — simplified collision shapes, flat
  ground, the servos as ideal position actuators with the catalogue's stall torque (the stiffness and damping a policy gives are ignored),
  no noise or delay on what it senses, nothing pushing the robot; a policy that walks here has not walked a real robot, and H1's servos
  sat at their stall torque at peaks, which a real servo does not do for long. **One exporter**: LEAPP's description (0.7.2, as Isaac
  Lab's `leapp export` writes it), a pipeline of one model, read by a reader of part of YAML; a policy exported another way (a bare ONNX
  from RSL-RL or Stable-Baselines, a script of one's own) has no wiring and cannot be played — nothing in the window writes one by hand.
  **What a policy may read**: the body's velocity, turn rate and orientation, the velocity it is told, joint positions and speeds, its own
  last action — not a height scan, contacts, gravity in the body's frame, a clock or a gait phase, a camera, or any other command (a pose,
  a height, a gait); one that reads anything else is refused. **What it may give**: joint position targets. Joints are matched by name
  only; "forward" is the robot's +X as it is modelled and the body is the robot's root body — neither can be set. A run is not kept with
  the model (the session only) and is no step of the strip; it is played in the server's own thread (its robot built and compiled there,
  some tens of milliseconds at a stretch), one play of a model at a time. **Live**: keys only, six of them, at one speed and one turning
  rate — no gamepad, no stick; the policy is not a control (a key linked with `set_control`, or a command over a connection, cannot give
  it, and it is in no list of what the robot can be told); an agent cannot start it for the person (the drive is the window's: agents have
  `simulate_policy`); which policy drives is that window's own state, so Watch it walk from a window that does not hold the Robot place
  opens control mode there with the linked keys, and Policy has to be chosen; holding the robot with the mouse while a policy drives was
  not tried. **On the robot nothing runs it yet**: `robot_ai.py` names the model and its tensors, but the loop that reads the IMU and the
  servos, feeds the policy as the simulation does and sends its answer is not generated — nor the body's linear velocity, which a real
  robot has to estimate —, and nothing checks that a real controller feeds it in these units. The real H1 policy was played by hand in a
  sandbox (it is not in the repository); the tests use a policy written by hand; no sliding joint was played; not looked at in the owner's
  window, and the keys were real key events sent to an offscreen window, not a keyboard.
- Training runs (brief 220, package AI4): **Isaac Lab is not installed by the studio** — it is found where the spike laid it out
  (`ROBOT_STUDIO_ISAACLAB`, else `<tools>/isaac-lab`: uv, the 3.0.0 clone, a project whose `.venv` was made by hand); a project whose
  environment is not made is refused, never built. **Isaac Sim / PhysX was not run** (offered as a choice, said to need Isaac Sim). Runs
  are on this computer only: no SSH, container or cloud runner. Progress is read from stdout, not from TensorBoard's event files; metrics
  are the numbers of each iteration's block, 24 at most a run. No resume, no checkpoints as versions of a model (AI8), no datasets or tasks generated
  from the robot (AI5), no fine-tuning (AI6), no evaluation, no queue of runs (several run at once, each on its own). A run's live state
  is in memory: Robot Studio closed while a run ran leaves the program running and the record "Cut off" until a record is written beside
  its log — which only the studio writes; an orphaned program is not found again or stopped — nor one that outlives the kill of a stopped run, which the run lets go of after 5 s. The log is read whole for its tail. The
  window shows no checkpoint files, no hardware use (GPU, memory), no estimate of time left; a folder is typed, or chosen with the
  desktop's dialog. The script trainer runs an executable only (no `.cmd` or `.bat` without `cmd /c`), and trusts the command it is given
  — an agent's run waits for the person's yes. The H1 run proved the chain (3 iterations, 64 environments); nothing longer was run, and
  nothing of the policy it made was judged. Looked at in an offscreen viewer, not in the owner's window.
- Learning tasks (brief 220, package AI5 — its first half): **one kind of task, by one trainer** — Isaac Lab's walk at a commanded
  velocity on flat ground; no reach, balance, manipulation or vision task, no other trainer writes tasks. **No gait, reward or terrain is
  designed**: the walk is Isaac Lab's own velocity-tracking task with a template's numbers (commands from the footprint's span, tracking
  widths half of them, the spike's PPO), and a policy finds a gait of its own — the spike's H1 walked on two diagonal legs, not its tripod.
  The servo model is the studio's assumption, not an identified servo (package L3). **No datasets** (AI5's second half): no recorded
  episodes, labelled pictures or hub datasets. Isaac Lab must be laid out as the spike laid it out, its clone's environment made with the
  `leapp` and `importers` extras; a task runs with that Python only (no project of its own, no other machine). Feet are the bodies whose
  part touches the ground as the robot stands: a robot standing on its body, or on wheels, gets none, and the walk refuses it. A task's
  code is edited by agents and read in the window (no editor there; the Project place lists its files). A task written for one design
  and run after its links changed is refused, not mended. The task's robot is written with the parts' looks (megabytes of STL) every time
  the design changed. Only the 3-iteration run was made; nothing of the policy was judged; Isaac Sim was not run. Looked at in an
  offscreen viewer, not in the owner's window.
- Trying a model here (brief 220, package AI3 — its first part): **a check that a model loads and answers, not an evaluation.** ONNX only, on this
  computer's processor only: no GPU provider (the Windows build carries DirectML; it is not used), no TensorRT, LiteRT or llama.cpp, and
  nothing is run on the robot's own computer — so no figure here is the robot's, which every answer says. A policy is played in the
  physics since the same day: the bullet above. **A vision model is not run on pictures.** The inputs are made up
  (random, zeros, ones) unless an agent gives them: the window has no way to type, load or record real inputs, and a made-up input can mean
  nothing (a rotation of all zeros is no rotation) — what comes out then only shows that the model answers. The outputs are not compared
  with what the framework that trained it gives. **The numbers are rough**: the median of 20 calls on a machine doing other work, one
  thread, no warm-up beyond the first call, the binding's own overhead included (a call under about 50 µs is mostly that); the memory is
  what the process gained, of which about 24 MB is the runtime's own — for a small model it says nothing —, and it is not taken into the
  compute budget. A run that fails is told in that window and to that agent, and is not kept with the model: the strip does not say "does
  not load". The whole result lives until the app closes; afterwards only its line. A text input, a sequence or a map cannot be fed; a model
  that takes longer than 120 s is stopped; nothing limits the memory a model takes of this computer while it runs. **The folder**: every
  `npm install` of the project now fetches the runtime (some 90 MB to download, 296 MB before it is pruned); a worktree that links
  `node_modules` by junction has to link or install `runtimes/onnx/node_modules` too — without it the block says the runtime is not
  installed and its tests are skipped; that a packaged app carries `runtimes/` is wired and not proved (no installer); not tried on Linux
  or macOS. The real policy was tried by hand in a sandbox, not in a test (it is not in the repository). Looked at in an offscreen viewer
  and over MCP, not in the owner's window.
- Code from the model (brief 219, package C4): **tables, not functions** — the files hold the joints, the tree, the limbs and the
  motions; no forward or inverse kinematics is generated (H1's firmware keeps its own leg IK and reads the model's numbers), no
  interpolation of a motion's table, no bus set-up beyond the list of devices, and of the controls only those a board handles as
  commands. **An address is the module's, not the part's**: two PCA9685 boards both read 0x40, because which address a strap
  sets is not design data (H1 keeps a two-entry address table of its own, keyed by the generated `DEVICE_` names) — typed buses
  (package E2) are where it belongs. **A channel is the number a pin's name ends in** (PWM7 → 7): right for a servo driver,
  not enough for an H-bridge, where the code still has to know what its outputs mean. A joint has one signal: a stepper's step
  and direction, an encoder and a limit switch are not in the model. The tables are plain `static const`: on an AVR they cost
  RAM (no PROGMEM), in every file that includes the header. Nothing checks that a controller's code includes the generated
  files, or that it no longer copies numbers; `robot_motions` is every motion of the robot, on every controller; nothing is
  generated for ROS 2 or an RTOS. A project's own file of a generated name wins, unmarked. T2's firmware was not moved onto it
  (its `poses.h` is still its own generator's). The Python files were read and imported, never run on a Raspberry Pi. In the
  editor a "#815" inside a generated string is drawn with a colour swatch. The fail-safe host test of H1's firmware (MSVC)
  could not run on this machine, as before: the firmware on the generated model was compiled by the ESP32 toolchain only.
  The Robot window works the model out again on every change of the project while it is open (3.8 ms on H1).
- AI computers (brief 217, L1): a profile states what a maker publishes, not what a computer does with a robot's model — nothing estimates a model's memory or rate of work, and nothing checks a computer's heat (no thermal budget, no fan or heat sink of its own). Left out because no document read states them: NVIDIA's order numbers (only distributors list them, and the descriptions say so), the idle power of every Jetson, the Thor module's input voltage, mass and height (its full data sheet, DS-11945-001, could not be read), the mounting holes and the 40-pin header's place on every Jetson kit (their carrier specifications draw them without dimensions), the Orin NX's holes (Figure 5-1 labels none), the Thor kit's mass and its CAN headers' pinout, the AI HATs' own draw (the chips' typical draw is Hailo's), and the camera cable's bend radius (3 mm is a rule of thumb, said). The kits are envelopes of their stated sizes — carrier, module, heat sink —, not their boards; the Pi 5's USB and Ethernet stacks are not drawn. A camera counts for a computer only by a wire between them or by nets — a camera whose ribbon is not modelled (the hexapod's own) counts for none —, and a CAN device only joined to it directly, not through a transceiver on another board. Power is held to a rail's stated current at its nominal voltage: no regulator's efficiency between a battery and a kit, no inrush; a kit's peak is its module's power envelope (the carrier and USB devices draw more, which its basis says), except the Thor kit's enforced 168 W. The Pi 4 and the Pi Zero 2 W have no compute profile. A need is given to `check_compute_budget` call by call: nothing keeps it in the project yet (a policy will, package L6). The Details block shows a profile and does not edit it. Looked at in a web sandbox through the Browser pane, not in the owner's Electron window.
- Notes for the agent (briefs 204, 209): a note is about what the place picked — a part, never a face, a hole or a point on it; in Code the
  caret's line, not a range; a queued note leaves no mark on its item in the views — it is marked only while it is open (the halo, and
  in 3D the leader). The halo (brief 209): no wire is lit in 3D (a click picks one; they are one mesh a bunch), nor a region, a
  graphic or a hole of the PCB, a note, shape or bus of a sheet, a board or group of the System overview, a step of Build, a template
  of Parts; the 3D halo shows the part as the view draws it, its edges not lit; a note open from the dialog has its target lit only
  where the place in front draws it, and the leader is for a part (not a sub-assembly or a wire) in a 3D view. Places that keep a selection of their own and do not say it yet: Build (a step), Parts (a template), the PCB's regions,
  graphics and holes, the schematic's notes, shapes and buses — a note written there is about the place or the part picked.
  **Windows voice typing has never been opened by the app**: pressing Win+H was not tried here, as it would press it on the owner's
  desktop; in a browser the page's own recognition is used (Chrome sends the audio to Google, Edge to Microsoft), and it was not
  spoken to either. The agent is told only in its answers: an agent that calls no tool sees nothing (stateless MCP over HTTP has no
  way to push), and nothing in the window says whether an agent is connected at all beyond the agent pill. Notes are in no Undo: a
  note deleted is gone. The queue, opened beside a top bar, lies over the top of the work (it is closed until asked for, brief 210). Tried in a
  sandbox — an offscreen Electron window with real mouse and keys, and the Browser pane —, not in the owner's window.
- The top bar (brief 39): two rows taken because a pill grew stay two rows after it shrinks, until the window is resized (on purpose: the place under the bar does not jump twice). A window narrower than the places themselves — a browser tab under about 720 px; the desktop window is at least 1120 — lets them run past the right edge. Looked at in an offscreen window with the pills' words set from the page, not in the owner's window.
- Settings (brief 180): **nothing is kept on an account yet** — there is no sign-in; the person's settings are a file on this
  computer, marked `user` or `machine` for when they go to an account. Motion, Parts and Project have no settings of their own,
  so no page; most of what a place could let a person set is still fixed in its code (grid sizes, keys, colours of nets, KiCad's
  paths). The theme and how the robot is drawn are window state beside the settings, not rows of the table: a project cannot set
  them. There is no search across the settings, no import or export of them, and no reset of a whole page. A setting that
  starts a view (the pins a sheet opens with, Physics at the start of control mode) acts when the view opens, not on a view
  that is open. Opening on Home happens when the page loads, not when the server restarts. A folder is chosen with the desktop's
  dialog or typed in a browser; the Build place's own choice of folder is not written back. The settings page is in the main
  window only. Looked at in an isolated sandbox with events sent from the page, not in the owner's window.
- The remaining roadmap gates below. Delivered features are listed under Built
  and verified; executable firmware-flow graphs and hardware validation remain open.
- Manufacturing drawings (briefs 86, 212). **Dimensions**: ordinates of the faces that step the part and of the holes, overall
  sizes, call-outs of holes, radii and chamfers — not slots as slots (their ends are ordinates), not thread call-outs beyond a
  threaded hole's line, not a face that leans (listed as coverage: an agent or a person adds its dimension). The automatic
  placement is a search for free room, not a layout engine: on a crowded small part labels can still touch, and a call-out may go
  outside the frame's room when none is free (it is drawn, and listed). **Tolerances**: on round holes and shafts, and on a
  dimension added by hand (limits or a fit); no geometric tolerances (ISO 1101) or datum frames, no stack-up across mates; ISO 286
  letters d–h, js, k, m, n, p in grades 5–13 up to 500 mm, and of ISO 2768-1 only the linear table. Nothing checks that a class is
  one the process can hold, nor that a hole and its shaft have fits that go together. **Views**: main, plan, side, one section and
  an isometric picture, any but the main left out or moved — no detail or auxiliary views, no broken views, no second section,
  one scale for every view; the section is cut through the hole that matters most, not where a person says. Roughness is written as
  "Ra 3.2", not as the ISO 21920 symbol. **Files**: SVG, PDF and DXF R12; the PDF uses the reader's Helvetica (no embedded font, not
  PDF/A); no flat pattern of a bent part, no turning profile; the laser outline has no kerf allowance. No assembly drawing,
  exploded view or parts table. **The editor** (brief 212): one item is picked at a time (no box selection, no copy and paste, no
  alignment of several), no snapping to where two lines cross or along a line, no layers, no text styles but size and bold, a note
  has no frame; items drawn on the sheet (notes, lines, shapes) stay where they are when the part changes, and a dimension whose
  points left the geometry is marked, not mended; a view cannot be rotated or given a scale of its own; papers above A1 are kept by
  agents only; Print goes through the system's print dialog. It was tried in an offscreen window with real input — not in the
  owner's Electron window, and not printed on paper.
- Exports by process (brief 212): no board house, assembler or Altium Designer has opened the board files here (Altium's
  import of KiCad projects is from its documentation); ODB++ and IPC-2581 were not read by a CAM program; `export_board_files`
  runs no rule check (run_pcb_drc or export_kicad_fabrication do); a 3MF holds the mesh alone — no print settings, colours or
  several objects; the build folder writes a part's formats only, not the slice. No STEP AP242 with its tolerances (PMI).
- Slicers as add-ons, official add-ons in place (brief 202): **the add-on is the adapter, not the slicer** — OrcaSlicer itself
  is still a download of about 202 MB asked for after its add-on is added: two steps for the person, two questions when an agent
  asks. **The studio does not add the OrcaSlicer add-on by itself**: a printer of a maker PrusaSlicer does not ship stays on a
  generic profile until somebody adds it — the Slicer tab offers it and agents are told to ask, nothing more. The installer of a
  slicer's program now takes the release from the add-on's manifest; **that download was not run again in this change** (the
  OrcaSlicer used was the one already on this computer, found through the variable the manifest names). The slicer half of the
  host contract is one driver shape proved by one add-on: no second slicer (Cura, Bambu Studio) has been written against it, and
  the generic profile stays PrusaSlicer's alone. A slicer's code cannot be unloaded, as any add-on's: taken out, it is gone from
  the lists at once and its module stays in memory until the studio restarts. An official add-on is loaded from the project's
  folder: a packaged app has to carry `addons/` in its resources — wired (`src/main/index.ts`), and not proved, since there is
  no installer —; a file of it edited without `npm run addons` is refused; and it has no update of its own — it changes with the
  app. Which add-ons are added is per computer (the data folder), not per project. PrusaSlicer's adapter, PrusaLink, OctoPrint
  and Moonraker stay in the app. Tried in a sandbox with events sent from the page and over MCP, not in the owner's window.
- Add-ons (brief 200): **two kinds of thing so far** — a printer link and, since brief 202, a slicer; a machine controller, a
  file format or a calibration routine are each a key of the standard still to be added, and nothing of a mill or a laser is an
  add-on yet because nothing drives one. **A program, not a sandbox**: an add-on's code runs in the server's own process with its rights —
  the host contract is what it is handed, not what it is held to — and nothing is signed: the checksums guard against a damaged
  file, not against a publisher. Its code cannot be unloaded: taken out or updated, its drivers are replaced at once, but the old
  module stays in memory until the studio restarts. **No address is built in** and none exists: add-ons were added from the
  project's own folder and from a source served on this computer, never from a real https address or a GitHub repository; the
  official ones need no address (brief 202), and there is still no installer to prove the folder ships with a packaged app. An add-on has no dependencies and no native
  binaries (plain `.mjs` only), is read into memory whole (32 MB a file, 128 MB an add-on — a truly heavy one needs to be
  streamed to disk, as a slicer is), cannot depend on another add-on, and has no settings of its own beyond the fields its link
  declares. Sources are read when the Add-ons page opens or on refresh; nothing says by itself that an update is there. The
  window's part of an add-on is the declared fields only: no picture, no page of its own. An agent cannot add a source. What an
  add-on's `find` returns is held to its kind and to the local network, but its `send` is trusted with the printer's key. PrusaSlicer's
  adapter, PrusaLink, OctoPrint and Moonraker are still in the app (said in briefs 200, 202; PrusaSlicer's by the owner's
  test, brief 206 — PrusaLink is one maker's and stays because it is five lines: the owner's decision there). The Add-ons page and the link
  form were tried in a Browser pane with events sent from the page and looked at by their geometry — the pane crops a wide
  window's picture —, not in the owner's Electron window.
- The Bambu Lab add-on's AMS and the bed plate (brief 185, its fifth step): **the AMS slots are typed in**, not read off the
  printer (its broker reports them; nothing listens), so a spool changed at the printer and not in the form feeds the wrong
  filament — the question before a send names the slot so that the person can catch it; one filament a file; slots 1 to 16 as
  plain AMS units number their trays (an AMS HT, an H2D's second nozzle and the external spool's own tray number are not
  handled); a material is matched by its name as the part and the slot write it ("PETG" is not "PETG-CF"). Feeding from the AMS
  is done by the maker's own start G-code: a file from a generic profile is told to the printer with the mapping and does not
  ask the AMS for filament, which the note says. `bed_type` in the print command stays "auto": the plate is the slicer's.
  **The plate** is OrcaSlicer's alone (PrusaSlicer has one bed temperature a filament), one of six names, the same for every
  part of a printer — not chosen per part or per material; nothing checks that the plate said is the plate on the bed; a
  printer whose maker names other plates (a glass bed) has no word for it. None of it has been tried on a printer.
- Slicing with OrcaSlicer (brief 185): **no file sliced with it has been printed**, on a Bambu Lab printer or any other. The **bed plate** is the studio's choice (the profile's own, else Textured PEI, else the first the filament takes) until the
  person says which plate is on the printer (the bullet on the bed plate below). **The AMS** is the Bambu Lab add-on's now (the
  bullet on add-ons below): one filament a file, fed from the slot said to hold the part's material. The file sent is still our own
  wrap of the G-code, not OrcaSlicer's own project file with its thumbnails and slice info. OrcaSlicer says nothing while it
  slices (no progress), and on Windows gives no warnings (its `result.json` is Linux-only): what the Make sheet shows as warnings is
  its error stream. The profile files are read in OrcaSlicer 2.5's format alone: an older OrcaSlicer (JSON trees) or a later
  format is said to be unreadable, and its printers are then not offered. The generic profile is PrusaSlicer's: with OrcaSlicer
  alone installed, a printer without profiles is not sliced. It lays a part on the bed itself (arrange): where on the bed is its
  choice, and a P1S's excluded corner is not kept clear by its command line (its issue #15971). The window installs it on Windows
  x64 only. Which slicer a printer uses is chosen per printer, not per part.
- Slicing (briefs 183, 185): PrusaSlicer, and since the same day OrcaSlicer (the bullet above). A printer without its maker's profiles is sliced with a **generic profile that is
  tuned to nothing**: speeds, accelerations, retraction and cooling are PrusaSlicer's defaults and its filament template's, the
  bed is a rectangle with its origin at the front left, one extruder, 1.75 mm filament unless the template says otherwise — safe
  to try, not what the maker would ship; no file made so has been printed. **Not reached at all**: resin (SLA) printers; printers
  that print only their maker's own format or over their own network protocol (FlashForge …). A Bambu Lab printer is reached
  (its link is built) and, with OrcaSlicer installed, sliced with its maker's own profiles; without OrcaSlicer it gets a generic
  profile's G-code. No such printer has run either. A printer's maker profiles are found only when its name holds the
  model's name as PrusaSlicer writes it and its bed agrees: another spelling, or a printer PrusaSlicer does not ship, stays
  generic (an agent can still choose). Further maker profiles are not fetched from PrusaSlicer's online repository.
  **One piece to a file**: no
  plate of several pieces or parts, no copies, no arranging — six tibias are six prints of one file. **One compensation number**:
  a calibration that wants holes opened and outsides moved by different amounts is met half-way (said, not hidden); which of
  the two to favour cannot be chosen, small holes are off by more than the mean, and nothing compensates a single hole. The
  part's settings are seven numbers — no seam, ironing, variable layers, per-region settings, modifiers, colour changes, or a
  second extruder; anything else is the print profile's. Supports are PrusaSlicer's automatic ones: no painted or placed
  supports. The orientation is one of six faces — no free angle. Nothing checks that the face a part names can really be
  printed that way, or that the supports it says are enough: PrusaSlicer's warnings are passed on, and it warned of none of the
  hexapod's parts. The G-code is simulated since brief 211 (row "G-code simulation"); a result is kept only until the app closes (the file stays).
  The slice does not correct the part's estimated mass (the coxa bracket: 20 g estimated, 37 g sliced with its supports).
  The build folder does not take the G-code. The window installs PrusaSlicer on Windows x64 only (elsewhere it finds one that
  is installed). A printer's profiles are checked when they are saved, not again when PrusaSlicer is replaced by another
  version. PrusaSlicer is AGPL-3.0 and is downloaded by the person, never shipped inside the app. **No part sliced here has
  been printed.**
- G-code simulation (brief 211): **the path, not the material** — a mill's preview draws where the cutter goes, in a stock box worked
  out from the cuts (its top at zero, its bottom at the deepest cut); nothing is taken away, so a gouge, an island left uncut or a
  holder that hits the stock is seen only by looking (CAMotics simulates the stock: GPL, a program of its own, not taken). A cut is
  drawn as a thin tube, not as wide as its cutter. Times are at the commanded feeds without acceleration, except where a slicer's
  progress marks give its own estimate; a mill's rapids at 5000 mm/min, not the machine's. Not interpreted: subprograms and macros
  (O-words, M98/M99, Klipper's and RepRapFirmware's macros), variables and expressions, G5 splines (a straight move to where they
  end), cutter compensation (G41/G42: the programmed path is drawn), tool length and work offsets (G54–G59 are drawn in program
  coordinates), rotation of coordinates, a 4th or 5th axis, Prusa's binary G-code (.bgcode). The machine is taken to start at zero.
  No collision of the nozzle or the holder with what is made, no check of a bead laid in the air. The window holds every move: files
  up to 256 MB are taken, and a print of several million moves has not been tried. "Simulate a G-code file…" needs the desktop app
  and was not tried there (it asks for the file, then takes the same way as an agent's path); agents may simulate only G-code the
  studio wrote. A laser's burn is drawn as a cut. No program of a CAM tool (Fusion 360, FreeCAD) has been tried — hand-written ones only.
- Hand-over to the printer (briefs 183, 185): **never tried against a real printer** — PrusaLink, OctoPrint and Moonraker were
  answered by a stand-in written from their documentation; PrusaLink's own specification names digest authentication, and the
  API key header used here is what PrusaSlicer itself sends — unproven here. **Bambu Lab is built from what open programs do, not
  from a specification**, and against stand-ins: not known are whether its FTP takes a file outside Developer Mode on newer
  firmware (the sources disagree); whether a print began — its broker's reports (`device/<serial>/report`) are not read, so no
  error, "busy" or progress comes back, and a dropped command looks like a sent one (the note says so); whether every model takes
  a 3MF that holds nothing but the G-code (no thumbnails, no slice info); and whether it prints a generic profile's G-code well
  (no Bambu start sequence, no AMS, no bed type, one spool as loaded). The A1's plain-data fallback and the TLS 1.2 cap are as
  bambuddy reports those models, untried; a file is stored in the card's root under the slice's name, replacing one of that name.
  A printer that only its maker's cloud may command is not reached. Not there: Bambu Connect and Prusa Connect or any other
  cloud, a serial or USB cable, Duet, Repetier, FlashForge's and Creality's own protocols; watching a print (progress,
  temperatures, a camera), pausing or stopping one, a queue. Found on the network is only what announces itself — PrusaLink,
  OctoPrint and Moonraker by multicast DNS, a Bambu Lab printer by its notices, which need port 2021 or 1990 not held by its
  maker's own program and a firewall that lets them in; another printer's address is typed. A key or an access code is kept as
  plain text in the data folder of this computer. A folder link copies the file and says nothing of whether the card was then put into the printer.
  The window's "Send and print" asks no second question.
- The Make sheet and part pictures (brief 203): a part's picture is drawn once per module and solid for the session — a reload
  draws them again (a list of fifty parts is fifty renders of a few milliseconds each), and it always looks from the front-right,
  so a flat part seen almost on edge reads thin (the cover line). A bought part's picture is its catalogue shapes, not a photo of
  the product: no product photos ship, only the pictures a project gives its parts. The machines are drawings, the same for every
  printer: no picture of the person's own machine. The path's Files step is done once the make files were written, and does not
  know whether the design changed since. One part of a shop is open at a time; there is no selection of several parts, and Export
  ▾ saves one file at a time (it needs the desktop window; "Export make files" writes them all). Looked at in an offscreen
  Electron window and the Browser pane with events sent from the page — not with a real mouse in the owner's window.
