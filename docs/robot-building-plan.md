# Any robot, from the simplest to the most complex: what there is, what is missing, and the agents that build it (brief 217)

Date: 2026-11-20. Basis: `main` at 56d2d7f; AGENTS.md section 6 as kept to 2026-11-19; the code, read where this plan
leans on it; NVIDIA's own documentation, read on 2026-11-20 (section 7 names every page). Nothing here is built by
this document: it is the audit and the plan the owner asked for, written so that one agent can be started on each
work package of section 4.

How to read it: section 1 is the measure (five classes of robot); section 2 the audit of the four areas the owner
named — code, mechanical design, schematic and PCB, build — and of what they stand on; section 3 the new area,
learning (training, fine-tuning and reinforcement learning on NVIDIA's stack); section 4 the work packages; section 5
their order; section 6 what only the owner can decide.

Words used for a state: **Have** — built and tested (AGENTS.md section 6 has the row); **Thin** — there, but only
for hobby-class robots; **Missing** — not there.

---

## 1. The measure: five classes of robot

| Class | Examples | What it adds to the class before |
| --- | --- | --- |
| **R1 Simple** | A two-wheel rover, a line follower, a pan-tilt head, a three-servo arm | One microcontroller board, hobby servos or DC motors, a printed or laser-cut frame, a few motions |
| **R2 Hobby multi-joint** | Hexapod H1, Tripod T2, a servo quadruped, a 5–6 axis desk arm | 10–20 joints, a carrier board, a second computer with a camera, a gait in firmware |
| **R3 Mobile and ROS-class** | A differential or mecanum base with lidar and a depth camera, a mobile manipulator | A Linux computer running ROS 2, navigation and perception, brushless wheels with drivers, a designed surface-mount board |
| **R4 Dynamic** | A quadruped on quasi-direct-drive actuators, a wheeled-legged robot, a fast arm | Brushless actuators with reducers and field-oriented drivers on CAN, torque control at 0.5–1 kHz, a learned locomotion policy, loads that decide the structure |
| **R5 Humanoid class** | A biped, a full humanoid with hands, 20–40 and more joints | Closed-loop ankles and waists, distributed boards and a harness, whole-body control, a vision-language-action model on a Jetson Thor-class computer, the full manufacturing package |

Where the software stands: **R1 and R2 can be designed end to end in software today** (H1 and T2 are R2; no robot
designed here has been built). R3 waits mainly for code (ROS 2, running programs on the robot's computer, a live
link) and for the parts library. R4 and R5 wait for mechanisms, actuators, structure, simulation that can be
trusted, and learning.

What each class needs, and its state (● needed, ○ useful):

| Capability | R1 | R2 | R3 | R4 | R5 | State |
| --- | :-: | :-: | :-: | :-: | :-: | --- |
| Solids, mates, open-chain joints, interference, joint travel | ● | ● | ● | ● | ● | Have |
| Standard bearings and fasteners, found by designation | ○ | ● | ● | ● | ● | Have |
| Making data, drawings, exports by process, slicing, G-code simulation | ● | ● | ● | ● | ● | Have (nothing made yet) |
| Schematic at component level, KiCad-grade PCB with pours, pairs, 1–10 layers | ○ | ● | ● | ● | ● | Have |
| Arduino-class firmware built and uploaded, pin map from the wiring | ● | ● | ○ | ○ | ○ | Have (never on a real board) |
| Motions as keyframes, physics drive, controls | ● | ● | ○ | ○ | ○ | Have |
| Wheels as a drive: differential, mecanum, steering; a base that is driven by speed | ● | ○ | ● | ○ | ○ | Have in simulation (M1a, P1) |
| Programs on the robot's Linux computer: run, logs, packages, containers | | ● | ● | ● | ● | Thin (copy only) |
| ROS 2: description, ros2_control, launch, build on the robot | | | ● | ● | ● | Missing |
| A live link to the real robot: commands, telemetry, tuning | ○ | ● | ● | ● | ● | Missing |
| Buses as typed things (CAN, RS-485, EtherCAT), power and energy budget | | ○ | ● | ● | ● | Missing |
| Brushless actuators, reducers, FOC drivers, encoders, force sensors in the library | | | ● | ● | ● | Missing |
| STM32-class toolchains and debug probes | | | ○ | ● | ● | Missing |
| Ball, universal and coupled joints; closed loops | | ○ | ○ | ● | ● | Missing (spike passed) |
| Linked and mirrored sub-assemblies; parameters across parts | | ○ | ● | ● | ● | Missing |
| Simulation with real shapes, self-contact, actuator and sensor models | | ○ | ● | ● | ● | Missing (boxes on the ground) |
| Stress, deflection, bolted joints, bearing life | | | ○ | ● | ● | Missing |
| AI compute boards (Jetson class) as typed parts with their limits | | ○ | ● | ● | ● | Missing |
| A robot description for other simulators (URDF, MJCF with meshes, USD) | | ○ | ● | ● | ● | Thin (MJCF of boxes; the import into Isaac was never tried) |
| Reinforcement learning on NVIDIA's stack, the policy brought back and deployed | | ○ | ○ | ● | ● | Missing |
| Fine-tuning a foundation model (GR00T) on the robot's own data | | | | ○ | ● | Missing |
| High-speed board design (impedance, blind and buried vias) for a module carrier | | | ○ | ● | ● | Missing |
| Harness: multi-core cables, connectors with pin maps, a cut list | | ○ | ● | ● | ● | Thin (single wires) |
| Requirements captured and checked; a release review | ○ | ○ | ● | ● | ● | Missing |
| Proof: a robot made from the output, working | ● | ● | ● | ● | ● | Missing |

---

## 2. The audit

AGENTS.md section 6 is the full record ("Built and verified", "Not built yet"); this is its reading against the
five classes. Each missing thing has an id (G…); every work package of section 4 says which of them it answers.

### 2.1 Code

**Have.** The Code place is a JetBrains-style IDE on Monaco with clangd's whole protocol for C and C++; Python is
coloured, run on this computer and copied to a Linux controller over SSH. Firmware is built and uploaded through
arduino-cli with a guided Program flow (AVR and ESP32 compile here; the reference firmware builds). The pin map is
generated from the wiring. A serial monitor exists. Motions point at the code that does them; controls and
connections are records; extensions run PC-side programs made for one robot. Eight programmable boards are in the
catalogue: Arduino Uno and Nano, ESP32 (two variants), Pico, Raspberry Pi 4 and Zero 2 W (two variants).

**Missing.**

| Id | What | Needed from |
| --- | --- | --- |
| GC1 | Toolchains beyond arduino-cli: PlatformIO or ESP-IDF, STM32 (arm-none-eabi with CMake, or Zephyr), debug probes (OpenOCD, pyOCD, probe-rs), an RTOS project shape | R4 |
| GC2 | The robot's Linux computer as a target: start and stop a program there, its output, packages and virtual environments, a service that starts at boot, containers; a Python language server | R2 |
| GC3 | ROS 2: a workspace per robot computer, the robot description and ros2_control generated from the design, launch files, a build on the robot, topics seen from the studio | R3 |
| GC4 | Code generated from the model: kinematics, joint and channel tables, bus configuration, motion tables. **Built in part (C4, 2026-11-20):** joint, channel, device, limb and motion tables as files of every controller. Open: kinematics as generated functions, bus configuration | R2 |
| GC5 | How the programs of all boards relate, as one flow (brief 15), with the messages between them typed | R3 |
| GC6 | A live link: commands really sent over a connection; telemetry, plots, parameters tuned on the running robot, logs recorded | R2 |
| GC7 | Firmware run against the simulator | R4 |
| GC8 | Control design: PID and FOC tuning, state estimation, a gait or trajectory driven by a speed command | R3 |
| GC9 | Proof: an upload, a serial monitor and a deploy against real hardware | R1 |

### 2.2 Mechanical design

**Have.** Real B-rep solids from a feature list on Open CASCADE (box, cylinder, extrude, revolve, sphere, hole,
fillet, chamfer, shell, booleans, sub-bodies, STEP import), eight templates, mass and inertia from the solid. Robot →
sub-assemblies → parts in five groups; mates that hold; revolute and prismatic joints with limits and actuators;
forward kinematics and numeric inverse kinematics of a limb; exact interference, joint travel and motion sweeps after
every change; wires as soft rods kept out of the solids. Libraries: 2,460 bearings and 1,607 fasteners made from the
standards' tables, as packages. How a part is made as typed data; drawings dimensioned from the solid, with an
editor; process rules and four checks. The 3D view stays fluid at 4,366 parts.

**Missing.**

| Id | What | Needed from |
| --- | --- | --- |
| GM1 | Joint kinds beyond revolute and prismatic: ball, universal, screw; couplings — gears, belts, differentials, a joint that mimics another; wheels as a drive | R1 (wheels), R4 |
| GM2 | Closed loops: four-bars, parallel ankles, a joint driven by a linear actuator. The OndselSolver spike passed; nothing of it is in the product, and the physics model drops the joint that closes a loop | R4 |
| GM3 | Linked and mirrored sub-assemblies: a leg defined once | R3 |
| GM4 | Parameters and relations across parts; constrained sketches (the PlaneGCS spike passed) | R3 |
| GM5 | Feature depth: patterns, mirror, sweep, loft, rib, draft, free-form shells; sheet metal with a flat pattern; a feature editor for people | R3 |
| GM6 | Structure: stress and deflection of a part under the loads the simulation finds, bolted joints, bearing life, a safety factor per part | R4 |
| GM7 | Manufacturability measured on the solid: walls, overhangs, tool radius and reach, bend distances | R2 |
| GM8 | Actuation for larger robots as library data: brushless and quasi-direct-drive actuators, harmonic, planetary and cycloidal reducers, linear actuators, belts, pulleys, gears | R3 |
| GM9 | Whole-body kinematics: centre of mass, support polygon, several limbs at once, reach of an arm; clearance as a checked rule | R3 |
| GM10 | Drawings a workshop needs beyond today's: geometric tolerances and datums, detail views, assembly drawings and exploded views | R3 |

### 2.3 Schematic and PCB

**Have.** One net graph behind schematic, board and pin map; several boards with pages; KiCad's 20,000 library
symbols, components defined from nothing, sub-components, design blocks, buses as drawing, KiCad's ERC on the
sheet, an electrical review of eight rules, a page written by an agent in one call. On the board: KiCad 10's own
Push and Shove, differential pairs and tuning, pours, keepouts, teardrops, stitching, net classes, scoped rules,
stacks of 1 to 10 layers, silkscreen and mask, a free outline, the rule check on the board, Gerber, ODB++, IPC-2581
and IPC-D-356, Freerouting, the board in 3D and in the robot. Standard resistors, capacitors and inductors with
KiCad's footprints. An agent's whole board session passes as a test.

**Missing.** The PCB's own remaining list is `docs/pcb-altium-plan.md` (phases P2–P4) and
`docs/pcb-feature-coverage.md`; the schematic's is `docs/schematic-agent-plan.md` (steps C and D). What a robot
needs beyond them:

| Id | What | Needed from |
| --- | --- | --- |
| GE1 | Semiconductors and connectors as a standard library: packages with more than two pads (SOT-23, SOIC, QFN, LGA), exact bodies, connectors with their mates | R3 |
| GE2 | Buses as typed things: CAN, RS-485, EtherCAT, I²C addresses, termination, how many nodes a bus carries; checks on them | R3 |
| GE3 | Power as a system: a budget per rail with duty, battery life, a battery-management board, current a track and a connector may carry (IPC-2152), heat | R3 |
| GE4 | High-speed design: a stack with computed impedance, blind, buried and micro vias — what a carrier for a Jetson module needs (USB 3, PCIe, CSI) | R4 |
| GE5 | Circuit simulation (ngspice) | R4 |
| GE6 | Opening boards people bring: KiCad's `.kicad_pcb`, and through KiCad's importers Altium and Eagle (`docs/pcb-kicad-plan.md`, IMP1–IMP2) | R3 |
| GE7 | Reference circuits for robots as design blocks: a field-oriented motor driver, a CAN node, a power stage, an IMU node — each a real, checked circuit | R4 |
| GE8 | The harness: multi-core cables, connectors with pin maps, the nets a wire carries, a cut list, a harness drawing | R3 |
| GE9 | Proof: a board made, assembled and working | R2 |

### 2.4 Build

**Have.** Five steps read from the design — Buy, Make, Program, Assemble, Apps and tools — with the shopping list,
the shops and routes, the bench work, each circuit board in a window of its own with a guide of what goes where,
written assembly steps with pictures. A workshop of the person's machines with calibration and a setting per
material; slicing by PrusaSlicer (and OrcaSlicer as an add-on); a sliced file handed to the printer; G-code
simulated; exports by process; add-ons as a standard.

**Missing.**

| Id | What | Needed from |
| --- | --- | --- |
| GB1 | Proof: a part printed, a board ordered, a firmware uploaded, a robot assembled and compared with its simulation. The largest unknown of the whole product | R1 |
| GB2 | Files a laser and a mill run from: kerf and nesting for a laser, a toolpath hand-off for a mill and a lathe; their material settings are shown today and written nowhere | R2 |
| GB3 | Cost and sourcing: supplier numbers, prices, stock, a cost roll-up | R1 |
| GB4 | What has been done: bought, made, soldered, tested — ticked and kept with the project | R2 |
| GB5 | Bring-up with expected values, and calibration of the finished robot (servo trims, IMU, camera) that flows back into firmware and simulation | R2 |
| GB6 | Setting up a robot computer: a system image, JetPack on a Jetson. The maker's own tool does the flashing (brief 98); the studio guides and checks | R3 |
| GB7 | An installer for the app on Windows | R1 |
| GB8 | Exploded views and an animation of each assembly step; several pieces on one print plate | R2 |

### 2.5 What the four stand on

| Id | What | State |
| --- | --- | --- |
| GS1 | The physics model: `core/mjcf.ts` wrote every part as a box of its size that touched the ground only; parts passed through each other | **Built (L2, 2026-11-20):** the robot description — inertia from the kernel, hulls and simple shapes, rounded feet, self-contact; URDF and MJCF with meshes. Open: convex decomposition of concave parts |
| GS2 | Actuators in simulation | **Built in L3:** typed output torque and speed, control mode, reflected rotor inertia, command delay and fit of gains from a recorded position step. Legacy catalogue-only models are assumed. Backlash and electrical, thermal and hardware calibration remain open. |
| GS3 | Sensors in simulation: IMU, encoders, contact, cameras, lidar | **Built in part (L3):** ideal IMU, joint encoders and foot-contact force in MuJoCo, declared on the project and available to agents and the window. Cameras, lidar and sensor noise are open. |
| GS4 | Terrain, balance, energy use | Missing |
| GA1 | Requirements captured and checked: payload, reach, speed, mass, runtime, budget. A design is checked for being consistent, not for meeting what was asked | Missing |
| GA2 | A release review a design must pass: drawn, simulated, sourced, checked | Missing |
| GA3 | Building at scale through MCP: transactions, repeated structures, several agents with claims | Thin |
| GP1 | Other classes designed here through MCP only: a rover, an arm, a quadruped, a humanoid lower body | Missing |

---

## 3. Learning: training, fine-tuning and reinforcement learning on NVIDIA's stack

The owner's brief: an agent brings in an AI board and the studio knows its limits; the robot is programmed for it;
the design is connected to NVIDIA's training simulator; training, fine-tuning and above all reinforcement learning
are integrated. **Robot Studio does not do the learning**: it hands the robot to NVIDIA's system, starts and
follows the run — from a command line, without a person clicking through another program — and brings the result
back.

### 3.1 What NVIDIA provides today (read on 2026-11-20)

- **Isaac Lab 3.0** is the training framework. Its documentation's `main` is the 3.x line; the newest release note
  read is v3.0.0-beta2.patch1, while the install page already names `isaaclab==3.0.0` — whether 3.0.0 is the
  general release has to be settled by installing it (package L0). The line before it is 2.3.2 on Isaac Sim 5.1.
- **It runs without Isaac Sim.** "Isaac Lab installs Newton by default. The standard installation runs without
  Isaac Sim." Newton (Apache-2.0, a Linux Foundation project of Disney Research, Google DeepMind and NVIDIA, still a
  beta) uses MuJoCo Warp as its main solver. Isaac Sim with PhysX is an optional backend
  (`physics=isaacsim_physx`), needed for RTX rendering and cameras.
- **It is driven from a command line**, on Windows 11 and Linux, Python 3.12, through `uv`:
  - train: `uv run isaaclab train --rl_library rsl_rl --task <TASK> physics=newton_mjwarp`
    (with Isaac Sim: `uv run --extra isaacsim isaaclab train … physics=isaacsim_physx`); `--num_envs`,
    `--max_iterations`, `--seed`, `--checkpoint latest`; headless unless `--viz` is given;
  - checkpoints and TensorBoard logs under `logs/rsl_rl/`;
  - play: `uv run isaaclab play --rl_library rsl_rl --task <TASK> --checkpoint latest --viz newton_gl`;
  - a project of one's own: `uv run isaaclab --new --non_interactive --project_path … --name … --workflow …
    --rl_library rsl_rl`, then `uv sync` and `uv run isaaclab list_envs`;
  - libraries: RSL-RL (the default), skrl, RL-Games, Stable-Baselines3.
- **A custom robot enters as URDF or MJCF** and is converted to USD by Isaac Lab's own tools:
  `uv run --extra importers isaaclab -p scripts/tools/convert_urdf.py <robot.urdf> <out_dir> --merge_joints
  --joint_stiffness 0.0 --joint_damping 0.0 --joint_target_type none`, and `convert_mjcf.py`. In code a robot is an
  `ArticulationCfg` with its USD (or URDF) and its **actuator models**: implicit PD, ideal PD, a DC motor with a
  stall torque and a no-load speed, a delayed PD, an actuator network.
- **A trained policy is exported with LEAPP** ("Lightweight Export Annotations for Policy Pipelines"):
  `uv run --extra leapp isaaclab leapp export --rl_library rsl_rl --task <TASK> physics=newton_mjwarp` writes the
  policy as `.onnx` (or `.pt`), a `.yaml` that says how it is wired and at what rate it runs, and a `.safetensors`
  of its initial state.
- **On the robot**, Isaac ROS Deploy runs that bundle (ONNX through Triton) on ROS 2 Lyrical with JetPack 7.2, on
  Jetson Thor and Orin; "bring your own embodiment" asks for a URDF, a simulator asset, and a ros2_control hardware
  interface written against the robot's own motor SDK.
- **Hardware for training.** Isaac Lab on Newton: an NVIDIA GPU of the Turing generation or newer, driver 595.97 or
  newer on Windows. Isaac Sim 6.2: Windows 11 or Ubuntu 22.04 / 24.04, at least an RTX 4080 with 16 GB, 32 GB of
  RAM; the Omniverse licence has to be accepted by the person (`OMNI_KIT_ACCEPT_EULA`). **This computer** has an
  RTX 4090 (24 GB), driver 610.88, 128 GB of RAM, Windows 11 Pro and Python 3.12: it can train locally on either
  backend. `uv` is not installed.
- **Foundation models: Isaac GR00T N1.7** (code Apache-2.0, weights under NVIDIA's Open Model License; base
  `nvidia/GR00T-N1.7-3B`). Fine-tuning for a new robot needs a dataset in LeRobot's format with a modality
  description of the robot's states, actions and cameras, an embodiment tag (`NEW_EMBODIMENT`), and one or more
  GPUs with 40 GB or more — a remote machine, not this one. Inference needs 16 GB: a Jetson AGX Thor (about 28 Hz
  with TensorRT) or AGX Orin. The repository says LeRobot v2 with `meta/modality.json`; the LeRobot route says v3:
  to be settled when it is built.
- **AI computers.** Jetson Orin Nano Super developer kit (8 GB, 67 TOPS, 7–25 W); Orin NX 8 / 16 GB (69.6 × 45 mm,
  260-pin SO-DIMM, 10–25 W); AGX Orin 32 / 64 GB (100 × 87 mm, 699-pin, 15–60 W); Jetson T4000 (64 GB, 40–70 W)
  and T5000 (128 GB, 40–130 W, 100 × 87 mm, 699-pin) with the AGX Thor developer kit; T3000 and T2000 are announced
  for the first quarter of 2027. NVIDIA's pages disagree with each other on some Orin figures: each number that
  goes into the catalogue is read from the module's datasheet, not from this list.
- **Alternatives of the same shape**, for a trainer other than NVIDIA's: mjlab (Isaac Lab's API on MuJoCo Warp,
  `uv run train <Task>`), MuJoCo Playground (PyTorch on MuJoCo Warp). Both Apache-2.0, both need an NVIDIA GPU to
  train.

### 3.2 What follows for the design

1. **One robot description, many writers.** Today's `buildMjcf` goes from the project straight to XML. Between
   them comes a neutral description of the robot as a simulator needs it — links with inertia, visual and collision
   shapes; joints with axis, limits, friction, armature; actuators with their model; sensors with their frames —
   and from it the writers: MJCF (our own MuJoCo, Newton), URDF (Isaac Lab's converter, ROS 2, ros2_control). USD
   is never written here: Isaac Lab's converter makes it (AGENTS.md section 2b already says so).
2. **The same description improves our own simulation.** Real shapes, self-contact and actuator models are what
   GS1–GS3 miss; training needs exactly them. They are built once, in the description, and both gain.
3. **The first backend is Newton, kit-less.** It is one `uv` command, runs on Windows, needs no Omniverse licence
   and no 16 GB of video memory, and its solver is the MuJoCo family the studio already simulates with — which
   makes a policy trained there checkable in our own MuJoCo. Isaac Sim with PhysX is the second, for cameras and
   for the tasks Newton does not carry yet.
4. **A trained policy is project data, checked here before it moves a robot.** The exported ONNX is run inside the
   studio against our own physics (ONNX Runtime, an open-source core) — a second simulator's opinion, and what
   lets a person drive the policy with the keys in control mode.
5. **The run can be somewhere else.** The same commands run on this computer, on a Linux machine over SSH, or in
   NVIDIA's kit-less container. Fine-tuning GR00T is remote by its size.
6. **By principle 9, three layers.** Universal and light, in the app: the robot description and its writers, the
   policy as data, running a policy against our physics, the contract a trainer plugs into, the job that follows a
   run. One maker's and heavy, an official add-on: `addons/isaac-lab` — its commands, its project generator, its
   log reader, LEAPP. Programs fetched after the person's yes, pinned: `uv`, Isaac Lab, Isaac Sim. A second
   trainer (mjlab) is a second add-on against the same contract.

### 3.3 The pipeline

```
 design in Robot Studio
   │  robot description (links, joints, actuators, sensors)            core/robotModel
   ├─► MJCF with meshes ─► our MuJoCo: stand, motion, drive, policy     core/mjcf, server/sim
   └─► URDF with meshes ─► sim package (a folder)                       core/urdf
           │  convert_urdf.py (Isaac Lab)                               add-on
           ▼
       training project (an Isaac Lab external project: the robot's
       ArticulationCfg, a task from a template, the agent's edits)       learning/tasks/<id>/
           │  uv run isaaclab train …   — local · SSH · container        server/training + add-on
           ▼
       run: reward and episode curves, checkpoints, a video              a background job
           │  uv run isaaclab leapp export …
           ▼
       policy bundle: .onnx + .yaml + provenance                         learning/policies/<id>/
           ├─► played in our MuJoCo, driven from control mode            server/sim + onnxruntime
           ├─► checked against the board that will run it                core checks
           └─► deployed: a runtime on the robot's computer               code/<controller>/ (generated)
```

### 3.4 The data model

- **A compute profile on a module** (`ModuleDef.compute`): processor and cores, memory, the accelerator and what
  its maker states for it (a figure with its unit and basis — "67 INT8 TOPS", "2070 TFLOPS FP4 sparse" — never
  converted), power from idle to peak, supply voltage, the operating system it ships with, its interfaces counted
  (CSI lanes, CAN, Ethernet, USB, PCIe, M.2), for a module its connector and size. Each figure with its source.
- **A learning task** (`Project.learning.tasks`): what is learned (a template: walk at a commanded speed, reach a
  pose, balance, follow a motion designed here), the observations and actions by joint name, the control rate, the
  trainer and backend, and the folder of its training project.
- **A training run**: a record of a job — where it ran, the versions, the seed, the commands, the curves, where its
  checkpoints are. Checkpoints and logs are large and stay outside the package.
- **A policy** (`Project.learning.policies`): the bundle's files (assets of the package), its observation and
  action layout, its rate, what it was trained on (the description's hash, so a policy says when the robot changed
  under it), the computer it runs on, and how it did in our own physics.
- **In the package**: a standard folder `learning/` — `tasks/<id>/` (source files, edited in the Code place),
  `policies/<id>/` (assets). The description and the sim package are derived and written on demand.
- **A control can be a policy**: "walk" linked to a policy with a commanded speed, beside a motion, a motor or a
  command (brief 80 said a control is more general than a motion).

### 3.5 What an agent does, in MCP terms

`list_compute_boards` and a module's compute profile → `check_compute_budget` (does the board carry the policy, the
cameras, the buses, on this battery) → `export_robot_description` (URDF or MJCF, with what was left out) →
`get_trainer` / `install_trainer` (the person's yes) → `create_learning_task` (from a template, then edited as
code) → `start_training` (pending at once, polled; the person's yes for a remote machine) → `get_training_run`
(curves, a finding when the reward does not move) → `export_policy` → `simulate_policy` (our physics: distance,
falls, servo load, like `simulate_motion`) → `deploy_policy` (the person's yes every time: it moves hardware).

### 3.6 What Robot Studio does not do

It implements no learning algorithm, no physics for training and no USD writer; it does not replace Isaac Sim's
window; it does not install JetPack. It never accepts a licence on the person's behalf, never sends a design to a
machine the person did not name, and never starts a policy on hardware without the person's yes.

### 3.7 Risks, said before they are found

- Isaac Lab 3.0 and Newton are new: flags and file layouts move between releases. The add-on pins one release and
  its tests run the real program, as the slicer's do.
- A policy trained on a model that is wrong about the actuators does not transfer. Hobby servos have an inner
  controller nobody documents: their model has to be identified from a real servo (package L3), or the policy is a
  simulation result and is said to be.
- Closed loops do not fit URDF; a humanoid's parallel ankle needs MJCF equality constraints or an equivalent
  serial joint for training (depends on M2).
- No robot designed here has been built: every sim-to-real claim stays open until B1.

---

## 4. Work packages — one agent each

Each package is the whole path of AGENTS.md section 4: schema → command → MCP tool → window → check → status, with
tests, in its own worktree, merged by section 7. **Owns** names what the package may create or rewrite; shared
files (`core/types.ts`, the command and MCP registries, `server/http.ts`, `core/package/pack.ts`, AGENTS.md) get
additive lines only, written after the last rebase. A package that needs a mock-up (a new surface in the window)
makes it first. "Done when" is the acceptance gate; an unmet gate stays open in "Not built yet".

### Track L — learning

Since brief 220 (2026-11-20) the AI side has a place of its own, and `docs/ai-place-plan.md` is its design: the packages L4 – L9
below are carried on there as AI3 – AI8, which is their current scope. L0 – L3 stand as written.

| Id | Package | Answers | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| **L0** | **Spike: the whole chain once, by hand** (a gate, no product code) | — | `spikes/learning/` | — | On this computer: `uv` and Isaac Lab installed in a scratch folder (the owner's yes for the downloads); a stock task trained and exported; H1 written by hand as URDF with meshes, converted, loaded, a walking task trained for an hour on Newton; the ONNX run in Node with onnxruntime-node inside an Electron process. Written down: the exact versions, commands, file layouts, times, what broke. Settles: is 3.0.0 the general release, do URDF meshes load as STL, does LEAPP's YAML carry joint order and scales — **spike passed 2026-11-20** (`spikes/learning/README.md`, with the recommendations for L2, L4, L5 and L6): 3.0.0 is the general release (2026-10-20); installed kit-less with uv 0.13.9 in `D:\RS-L0` (≈ 4.4 GB, 11 min); Cartpole trained (62 s) and exported with LEAPP; H1 by hand as URDF with binary STL converted unchanged (11 s) and a walk at a commanded speed trained 72 min on Newton with 4096 robots — learned in about 10, walking at 0.148 m/s for 0.15, though not in a tripod gait; L2's own URDF converts and trains as well; LEAPP's YAML carries joint names and order, each input's meaning, gains, rate and feedback state, the scales and offsets being inside the ONNX; the ONNX runs in Electron's main process (≈ 0.09 ms a step) and a worker thread (≈ 0.05 ms). Not run: Isaac Sim with PhysX (the owner left it out), the policy in our own MuJoCo, a run over SSH |
| **L1** | **AI compute boards as typed parts** — *built 2026-11-20* (AGENTS.md section 6, "AI computers"; what is left out: "Not built yet") | the compute rows of section 1 | `core/compute.ts`, `core/catalog/compute/`, `mcp/computeTools.ts`, a Details block | — | The compute profile on a module, validated; Jetson Orin Nano Super, Orin NX, AGX Orin, T4000, T5000 and their developer kits, Raspberry Pi 5 with an AI HAT, each figure from its datasheet with the source; pins of the 40-pin headers; `list_compute_boards`, `check_compute_budget` (power on its rail, cameras against CSI, CAN nodes against ports, the memory a policy states against the board's); the checks in the design rules; an agent adds one to a robot and is told what does not fit |
| **L2** | **The robot description, and its writers** | GS1 | `core/robotModel/` (description, inertia, collision), `core/urdf.ts`, `core/mjcf.ts` rewritten on it, `server/sim/` mesh loading, `mcp/physicsTools.ts` | — | One description from a project: bodies from rigid groups with mass, centre and inertia tensor (the kernel's for made parts), visual meshes from the kernel, collision as the modules' own primitives and convex hulls, feet as rounded shapes; MJCF with meshes and self-contact (neighbours excluded); URDF with meshes in a folder; `export_robot_description`; H1 and T2 stand and walk in our MuJoCo on the new model within the old test's bounds; URDF checked by a second reader (MuJoCo's own URDF import) — **built 2026-11-20**: `core/robotModel/`, `core/urdf.ts`, `core/mjcf.ts`, `server/sim/PhysicsShapes.ts`, `export_robot_description`; H1 walks 476 mm and turns 112.6° (bounds 400–520, > 90), T2 within its bounds, a leg driven into the body stops against it, the URDF read back by MuJoCo with the same bodies, joints and mass; step times in AGENTS.md section 2b. Not done: convex decomposition (a concave part fills its inside). Checked by NVIDIA's converter in L0 (2026-11-20): the URDF converts unchanged and H1's walk trains on it |
| **L3** | **Actuator and sensor models** | GS2, GS3 | `core/actuators.ts`, `core/sensors.ts`, `core/robotModel/`, `addons/isaac-lab` | L2 | **Built 2026-11-21.** Typed rotary models on modules and installation overrides cover output ratings, reducer, inertia, mode, delay and optional gains. Native MuJoCo and generated Isaac Lab configurations carry them. A recorded position step can fit gains and delay, and missing models create findings. Declared IMUs, encoders and foot-contact sensors are read in MuJoCo and through MCP. The installed Isaac Lab authored an in-memory Newton stage with the generated actuator settings. Full training, hardware calibration, torque commands in the app's pose controls and attaching the new sensors to training observations remain open. |
| **L4** | **The trainer contract, and Isaac Lab as an add-on** | learning | `core/learning/`, `server/training/` (jobs, local and SSH runners, log reader), `addons/isaac-lab/`, host contract 3 in `server/addons/host.ts`, `mcp/trainingTools.ts`, Settings → Training | L0 | A trainer is a kind of thing an add-on brings; the add-on installs the pinned Isaac Lab (the person's yes), probes the GPU and driver, converts the description, runs `train`, reads progress from the logs, exports with LEAPP; runs are jobs with curves, stoppable, local or over SSH; tested against the real program where an environment variable names it, and against a stand-in otherwise |
| **L5** | **Learning tasks from the robot** | learning | `core/learning/tasks/`, the add-on's project generator, `learning/` in `core/package/pack.ts` | L2, L3, L4 | `create_learning_task` writes an Isaac Lab project for this robot: its `ArticulationCfg` from the description and actuator models, a task from a template (walk at a commanded speed on flat ground; reach; balance; follow a motion designed here), observations and actions by joint name; the files open in the Code place and an agent edits them; H1 walks by a policy trained from the generated task with no hand edit |
| **L6** | **Policies as project data, played here** | learning, GS4 (terrain) | `core/learning/policy.ts`, `server/sim/PolicyDrive.ts`, `mcp/policyTools.ts`, control mode's link to a policy | L2, L4 | A policy bundle imported into the package with its provenance; run in our MuJoCo by ONNX Runtime at its own rate — `simulate_policy` answers like `simulate_motion`; a control links to it with a commanded speed and the keys drive it in control mode; a policy whose robot changed since training says so |
| **L7** | **Deployment to the robot's computer** | learning | `core/learning/deploy/`, generated runtime under `code/<controller>/`, Build → Program | L6, C2 | For a Linux computer without ROS: a generated Python runtime (ONNX Runtime, TensorRT on a Jetson) that reads the robot's sensors and writes joint targets through its real bus, with limits, a watchdog and a stop; deployed and started with the person's yes. For ROS 2 (after C3): the three packages Isaac ROS Deploy asks for, generated. Proved on a stand-in computer; on hardware when B1 has one |
| **L8** | **Datasets and fine-tuning a foundation model** | learning | `core/learning/dataset.ts`, the add-on's GR00T part, `mcp/datasetTools.ts` | L4, L6, C6 | A LeRobot dataset recorded from the simulator and, through the live link, from the robot; the modality description generated from the design; a fine-tuning run started on a remote machine and followed; the checkpoint checked against the compute board; never on this computer's 24 GB |
| **L9** | **The window: where training lives** — *decided by the owner (brief 220): a place of its own, AI, built 2026-11-20 as package AI1 of `docs/ai-place-plan.md`; what follows is the earlier proposal* | learning | `docs/learning-mockup.html`, `features/learning/` | L4, L6 | No new place in the top bar (brief 78). Proposed: policies beside motions in Motion; a task's files and its Train action in Code (the toolbar follows the file, brief 126) with a Training tool window of curves; the trainer and remote machines in Settings. The owner sees the mock-up before it is built |

### Track M — mechanics

| Id | Package | Answers | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| **M1a** | **Wheels and bases** | GM1 (wheels) | `core/drivebase.ts`, joint type `continuous`, catalogue wheels' contact, controls for a base | L2 (a wheel rolls on its real shape) | **Built 2026-11-21.** Unlimited joints and physical wheel drives in MuJoCo. Differential, four-wheel 45° mecanum and individually steered layouts resolve from mates and motor data. Configure the layout or apply speed in Robot Controls, and configure, inspect or simulate through MCP. P1 drives. Mecanum uses approximate passive roller profiles, and motor/steering parameters and terrain remain simulation estimates. No real hardware was run. |
| **M1b** | **More joints and couplings** | GM1 | `core/joints.ts` kinds, `core/couplings.ts`, the 3D drag for them | L2 | Ball, universal and screw joints; a joint that follows another by a ratio (gears, belts, a differential); written into the description; interference and travel checks hold for them |
| **M2** | **Closed loops** | GM2 | `core/loops/`, the OndselSolver binding from `spikes/constraints`, MJCF equality constraints | M1b | A part held by two mates is solved; a four-bar, a parallel ankle and a joint driven by a linear actuator move correctly in the window, in travel checks and in our physics |
| **M3** | **Linked and mirrored sub-assemblies** | GM3 | `core/instances.ts`, commands, the outline | — | A sub-assembly defined once and placed many times, mirrored where asked; an edit of the definition changes every instance; H1's six legs become one definition with the same tests passing |
| **M4** | **Parameters and constrained sketches** | GM4 | `core/parameters.ts`, `core/sketch/` on PlaneGCS, solid features that read them | — | A project's named parameters with expressions; a feature's dimension is a parameter; a sketch with constraints solved; one number changed and the mating parts follow |
| **M5** | **Feature depth** | GM5 | `server/kernel/evaluate.ts` features, `core/solid.ts` | M4 | Patterns, mirror, sweep, loft, rib, draft; sheet metal with bends and a flat pattern written as DXF; each with a kernel test against a hand calculation |
| **M6** | **Structure** | GM6 | `core/structure/`, `server/fea/` behind an interface, `mcp/structureTools.ts` | L2 | Loads on a part taken from the physics run; stress and deflection by an open-source solver chosen by a spike (CalculiX with Gmsh is the first candidate), behind our interface; a safety factor per made part as a finding; bolted joints and bearing life by formula |
| **M7** | **Manufacturability on the solid** | GM7 | `server/solids/` measures, `core/processChecks.ts` | — | Wall thickness, overhang and bridge, inside-corner radius, pocket depth, hole against sheet, bend distance — measured by the kernel and held to the shop's rules, as findings an agent is answered with |
| **M8** | **Actuation library** | GM8 | `library/mechanical/actuators/`, `…/transmission/`, `core/library/` readers | L3 | Brushless actuators, reducers, linear actuators, belts, pulleys and gears as packages of tables, each row from a named catalogue, with the actuator model of L3; found by designation and by need (torque, speed, mass) |
| **M9** | **Whole-body kinematics** | GM9, GS4 (balance) | `core/wholeBody.ts`, `mcp/kinematicsTools.ts` | M1b | Centre of mass and support polygon in a pose and over a motion; several limbs solved together; the reach of an arm as a volume; clearance as a rule |
| **M10** | **Drawings beyond one part** | GM10, GB8 | `core/drawing/` geometric tolerances and detail views, `core/drawing/assembly/` | — | Geometric tolerances with datums on a part's sheet; detail and auxiliary views; an assembly drawing with an exploded view, balloons and a parts table for every sub-assembly; the exploded view also shown, step by step, in Build → Assemble |

### Track E — electronics

| Id | Package | Answers | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| **E1** | **Semiconductor and connector library** | GE1 | `library/electrical/` families, the footprint converter for many pads | — | SOT-23, SOIC, TSSOP, QFN, LGA and the common connector families as standards with KiCad's converted footprints and exact bodies; a board with them is clean in KiCad's DRC |
| **E2** | **Buses and the power budget** | GE2, GE3, GS4 (energy) | `core/buses.ts`, `core/powerBudget.ts`, rules in `core/electricalReview/rules/` | — | CAN, RS-485, I²C, SPI and EtherCAT as typed nets with nodes, addresses and termination; findings for a clash or a missing terminator; a budget per rail with duty, peak and battery life from the motions |
| **E3** | **High-speed stacks** | GE4 | the stack's impedance in `core/pcbStack.ts`, via spans, `server/kicad` | — | Impedance of a track computed by an open-source field solver chosen by a spike; blind, buried and micro vias through KiCad; a rule that holds a pair to its impedance |
| **E4** | **Opening boards people bring** | GE6 | `docs/pcb-kicad-plan.md` IMP1, IMP2 | — | A `.kicad_pcb` opened losslessly; Altium and Eagle through KiCad's importers |
| **E5** | **Robot reference circuits** | GE7 | `samples/blocks/` design blocks, their tests | E1, E2 | A field-oriented driver for a brushless actuator, a CAN node, a battery input with protection, an IMU node — real circuits from named reference designs, each passing ERC, the electrical review and DRC |
| **E6** | **The harness** | GE8 | `core/harness.ts`, wire kinds, Build's cut list | — | A cable of several conductors, a flat cable, connectors with pin maps; the nets each wire carries; a cut list with connectors in Buy; a harness drawing |
| **E7** | **Circuit simulation** | GE5 | `server/spice/` on ngspice behind an interface | E1 | A page simulated: an operating point and a transient, for the parts that carry a model; said plainly for those that do not |

### Track C — code

| Id | Package | Answers | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| **C1** | **More toolchains** | GC1 | `server/firmware/` toolchain interface, PlatformIO adapter, a debug-probe adapter | — | A controller names its toolchain; an STM32 and an ESP-IDF project build; flashing through a probe is a guided step; tested with the real tools where installed |
| **C2** | **The robot's computer as a target** | GC2, GB6 | `server/python/RunService` remote half, `core/deploy.ts`, a Python language server | — | Start, stop and follow a program on the robot's computer over SSH; a virtual environment made there from the project's requirements; a service installed; completion and checks for Python. a guided set-up of a new robot computer — its system image, JetPack on a Jetson by NVIDIA's own tool — with a check that it took. Proved against a Linux machine or container on this computer |
| **C3** | **ROS 2** | GC3 | `core/ros/`, generated packages under `code/<controller>/`, `mcp/rosTools.ts` | L2, C2 | From the design: the description package, a ros2_control configuration with a hardware-interface skeleton for the robot's bus, a bring-up launch; built with colcon on the target; topics listed from the studio |
| **C4** | **Code from the model** | GC4 | `core/codegen/` | — | Kinematics, joint and channel tables, bus configuration and motion tables generated as files a controller includes, regenerated when the design changes; H1's firmware uses them and still builds — **built 2026-11-20** (brief 219): `core/codegen/` (names, chain, drive, model, robotFile, motionsFile), `get_code_model`; `robot_model.h` / `.py` and `robot_motions.h` / `.py` for every controller, each joint's drive read from the wiring, the tree held to L2's description by a test; H1's firmware on it builds for ESP32 (929,416 bytes, no warning) and a sketch that reads every table compiles as C and as C++ for ESP32 and AVR. Not done: kinematics as generated functions, bus configuration (an address per part waits for E2), T2's firmware |
| **C5** | **The live link** | GC6 | `server/link/`, `core/telemetry.ts`, a tool window | C2 | A control really sent over a connection (serial, UDP); values coming back plotted and recorded; a parameter changed on the running robot; nothing sent without the person having opened the link |
| **C6** | **Firmware against the simulator** | GC7 | `server/sim/` bridge, a build target | L2, C4 | A controller's program built for the host and run against our physics through its own bus layer; H1's gait walks in simulation as its firmware commands it |
| **C7** | **The system flow** | GC5 | `core/systemFlow.ts`, a view in Code | C4 | Every board's program and the messages between them as one typed graph, drawn; a message nobody sends or reads is a finding |
| **C8** | **Control design** | GC8 | `core/control/`, a motion kind driven by a speed command, `mcp/controlDesignTools.ts` | L2, L3 | A gait or trajectory generator as a motion that takes a commanded speed, played in our physics and written into the firmware by C4; a joint's PID tuned against its actuator model with the step response shown; a state-estimator template for an IMU; each compared in simulation with what it replaces |

### Track B — build, and proof

| Id | Package | Answers | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| **B1** | **Make H1** (the owner's hands, an agent beside) | GB1, GC9, GE9 | `docs/verification/` | — | Its parts printed on the owner's printer, its board ordered, its firmware uploaded, the robot assembled by the written steps and walked; every place where the output was wrong fixed in the software and written down |
| **B2** | **Files a laser and a mill run from** | GB2, GB8 (plate) | `core/cam/`, an add-on per CAM core | — | Kerf and nesting for laser parts; a toolpath hand-off for milled parts through an open-source CAM chosen by a spike; the material settings carried into them; several pieces arranged on one print plate |
| **B3** | **Cost and sourcing** | GB3 | `core/sourcing.ts`, Buy | — | Supplier numbers and prices on catalogue and library parts where a source states them; a cost roll-up; the owner decides whether a supplier's interface is called |
| **B4** | **Progress of a build, bring-up and calibration** | GB4, GB5 | `core/buildProgress.ts`, Build | C5 | What was bought, made, soldered and tested kept with the project; bring-up steps with expected values; servo trims and sensor calibration measured and written back to firmware and model |
| **B5** | **An installer** | GB7 | `electron-builder` configuration, add-ons carried | — | A Windows installer that installs, opens a project and carries the official add-ons |

### Track A — the agent interface, and Track P — proof robots

A proof robot is a test of the tools, as small as proves them (brief 220, AGENTS.md principle 10): none is designed as work of its
own, and a P package is done when the tools it exercises are shown complete, not when a robot looks finished.

| Id | Package | Answers | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| **A1** | **Requirements and a release review** | GA1, GA2 | `core/requirements.ts`, `core/release.ts`, MCP tools | — | Payload, reach, speed, mass, runtime and budget stated on a project and checked against the design and its simulation; a review that lists what a design still owes before it is called ready |
| **A2** | **Scale and several agents** | GA3 | `server/store.ts` transactions, claims | — | A batch of commands as one step that holds or fails whole; an agent's claim on a sub-assembly or a board that another agent is told about |
| **P1** | **A rover, through MCP only** (R1) | GP1 | `src/core/samples/rover/` | M1a | **Built 2026-11-21.** A six-part proof assembled by MCP from a small brief, archived and reopened, then driven straight and around a turn in MuJoCo. Results and one CAD port-validation follow-up are in `src/core/samples/rover/BRIEF.md`. The proof stays in the test fixture. No hardware was made. |
| **P2** | **A six-axis arm** (R2–R3) | GP1 | `src/core/samples/arm/` | M9 | The same, with reach and payload as requirements |
| **P3** | **A learned walk** (R2 → R4) | GP1 | `src/core/samples/` | L5, L6 | H1, then a 12-joint quadruped, walking by a policy trained through the studio; compared with the firmware gait in our physics |
| **P4** | **A humanoid lower body** (R5) | GP1 | `src/core/samples/biped/` | M2, M3, M8, L5 | Twelve joints with closed-loop ankles on brushless actuators, a Jetson for its policy, standing and stepping in simulation — the list of what R5 still needs |

---

## 5. The order

A working group is one integrator and three agents (the rule of `docs/implementation-plan.md`). Packages in a wave do
not share files; a wave starts when the gate before it is passed.

| Wave | Packages | Why now |
| --- | --- | --- |
| **0** | **L0**, **L1**, **L2**, **M1a** | L0 is the gate for everything in learning and costs a day. L1 and M1a touch nothing else. L2 is the base of learning *and* of a simulation that can be trusted |
| **1** | **L3**, **L4**, **C2**, **M3**, **A1** | The trainer and the actuator models on top of L0 and L2; the robot's computer as a target is what deployment and ROS need |
| **2** | **L5**, **L6**, **L9**, **C4**, **E2**, **P1** | The first policy trained from a generated task and played here — brief 217's centre. The rover proves R1 |
| **3** | **L7**, **C5**, **C3**, **M1b**, **M4**, **E1**, **P3** | Out to the robot; ROS 2; the mechanisms and parts R3 needs |
| **4** | **M2**, **M8**, **E5**, **C1**, **C8**, **M6**, **M7**, **E6**, **P2** | R4: closed loops, real actuators and their drivers, structure |
| **5** | **L8**, **E3**, **C6**, **C7**, **M5**, **M9**, **M10**, **E4**, **E7**, **B2–B5**, **A2**, **P4** | R5 and the long tail |
| any time | **B1** | It needs the owner's printer and an order, not an agent's wave — and it is the largest unknown |

Where it stands (2026-11-21): wave 0 is complete in software (**L0**, **L1**, **L2**, **M1a**).
**P1** proved the drive with an MCP-only rover. **C4**, **AI1–AI3**, the local training
foundation of **AI4** and the learning-task half of **AI5** are built as recorded in their
rows and `docs/ai-place-plan.md`. **L3** adds actuator models, calibration fit and simulated sensors.
**C2** is next. The physical proof in **B1** needs the owner.

How an agent is started on a package: a fresh session in its own worktree with this brief — *"Read AGENTS.md and
`docs/robot-building-plan.md`. You are the executor of package ‹id›. Its row is your scope, its dependencies and
your acceptance gate; section 3 is the design it belongs to. Work by AGENTS.md sections 4, 7 and 8; when the gate is
passed, merge by section 7 and bring the plan's row and AGENTS.md section 6 up to date."*

---

## 6. What only the owner can decide

1. **Downloads for L0**: `uv`, Isaac Lab (and, for the second backend, Isaac Sim with its licence) on this
   computer — a yes is needed before the spike. *Answered 2026-11-20: yes to uv, Isaac Lab with its `leapp`,
   `importers` and `video` extras, and onnxruntime-node; Isaac Sim (6.34 GiB and its licence) left out.*
2. **Where training runs besides this computer**: a second machine or a cloud GPU for long runs and for GR00T's 40 GB.
3. **Isaac Lab as an add-on** (this plan's reading of principle 9) or inside the app.
4. **Where training lives in the window** (package L9's proposal: Motion, Code and Settings — no new place).
5. **The first robot to be made** (B1): H1 as it is, or the simpler rover of P1 first.
6. **Suppliers** (B3): whether prices are typed in from catalogues or fetched from a supplier's interface.
7. Open points this plan inherits unchanged: stepper or servo legs (brief 10), the general tolerance class when
   nobody chooses (brief 86), pinning a project's library (brief 90), where libraries and add-ons are published.

---

## 7. Sources read on 2026-11-20

- Isaac Lab: [installation](https://isaac-sim.github.io/IsaacLab/main/source/isaaclab/installation.html),
  [release notes](https://isaac-sim.github.io/IsaacLab/main/source/refs/release_notes.html),
  [running RL training](https://isaac-sim.github.io/IsaacLab/main/source/how-to/run_rl_training.html),
  [RL libraries](https://isaac-sim.github.io/IsaacLab/main/source/concepts/reinforcement_learning.html),
  [importing a new asset](https://isaac-sim.github.io/IsaacLab/main/source/how-to/import_new_asset.html),
  [template generator](https://isaac-sim.github.io/IsaacLab/main/source/developer-tools/template_generator.html),
  [actuators](https://isaac-sim.github.io/IsaacLab/main/source/concepts/actuators.html),
  [articulation configuration](https://isaac-sim.github.io/IsaacLab/main/source/how-to/write_articulation_cfg.html),
  [task workflows](https://isaac-sim.github.io/IsaacLab/main/source/concepts/task_workflows.html),
  [exporting policies with LEAPP](https://isaac-sim.github.io/IsaacLab/main/source/policy_deployment/05_leapp/exporting_policies_with_leapp.html),
  [deploying exported policies](https://isaac-sim.github.io/IsaacLab/main/source/policy_deployment/05_leapp/deploying_exported_policies_with_leapp.html),
  [imitation learning](https://isaac-sim.github.io/IsaacLab/main/source/features/imitation-learning/teleop_imitation.html),
  [development update](https://github.com/isaac-sim/IsaacLab/discussions/4339).
- Isaac Sim 6.2: [requirements](https://docs.isaacsim.omniverse.nvidia.com/latest/installation/requirements.html),
  [Python install](https://docs.isaacsim.omniverse.nvidia.com/latest/installation/install_python.html).
- [Newton](https://github.com/newton-physics/newton), [MuJoCo Warp](https://github.com/google-deepmind/mujoco_warp),
  [mjlab](https://github.com/mujocolab/mjlab), [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground).
- [Isaac GR00T](https://github.com/NVIDIA/Isaac-GR00T),
  [GR00T 1.7 in LeRobot](https://huggingface.co/blog/nvidia/nvidia-isaac-teleop-and-gr00t17-in-lerobot).
- Isaac ROS: [landing page](https://nvidia-isaac-ros.github.io/),
  [Isaac ROS Deploy](https://nvidia-isaac-ros.github.io/repositories_and_packages/isaac_ros_deploy/index.html),
  [bring your own embodiment](https://nvidia-isaac-ros.github.io/repositories_and_packages/isaac_ros_deploy/how_to_guides/bring_your_own_embodiment.html).
- Jetson: [modules](https://developer.nvidia.com/embedded/jetson-modules),
  [Jetson Thor](https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-thor/),
  [Jetson Orin](https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-orin/),
  [Orin Nano Super developer kit](https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-orin/nano-super-developer-kit/),
  [T3000 and T2000](https://blogs.nvidia.com/blog/2026/07/15/jetson-thor-robotics-edge-ai-agent/).

What was not verified here, and is the spike's to settle: whether Isaac Lab 3.0.0 is the general release; the mesh
formats its URDF converter takes; what LEAPP's YAML holds beyond the rate; the LeRobot version GR00T's fine-tuning
takes; every Jetson figure against its datasheet. Nothing of section 3 was run. *The spike L0 settled the first three
on 2026-11-20 (`spikes/learning/README.md`): yes, 3.0.0 is the general release; binary STL loads as it is; the YAML
carries joint names and order, every input's meaning, gains, the rate and feedback state, not the scales. The LeRobot
version is L8's; the Jetson figures are L1's.*
