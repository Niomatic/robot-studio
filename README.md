# Robot Studio

A desktop environment for designing custom robots from **electronic and mechanical
modules** — 3D assembly, schematic, PCB, firmware and mechanical design over one shared
project — with a **built-in MCP server** so AI agents can do the work alongside you.

## Run it (live)

```bash
npm install
```

```bash
npm run dev
```

The Robot Studio window opens. UI changes hot-reload; changes to the core, the server or
the Electron shell restart the app automatically. The same UI is also served at
`http://localhost:5173` for a browser.

For verification while the owner keeps working, leave Vite running and start a
separate Node backend:

```bash
npm run sandbox:web
```

Open the printed web URL in a background browser. This creates no Electron window,
uses a fresh disposable data directory and a separate MCP port (7831 by default),
and builds its workers under `.tools/web-sandbox`, away from the live `out/`.
UI changes still hot-reload; restart this command after backend changes. Native
file dialogs, screenshots of Electron and hardware programming need their own
checks; browser verification does not certify those capabilities.

## Connect an AI agent

While the app is open it serves MCP (Streamable HTTP) on this machine only:

```
http://127.0.0.1:7801/mcp
```

Claude Code picks it up from `.mcp.json` in this folder, or add it yourself:

```bash
claude mcp add --transport http robot-studio http://127.0.0.1:7801/mcp
```

The **MCP** button in the top-right corner of the app lists every tool.

## Building firmware

The Firmware workspace compiles and uploads controller code with `arduino-cli`. If it is
not installed, the *Program flow* under the editor offers to install a pinned,
checksum-verified copy into Robot Studio's own data folder, and then the board package
the controller needs. Uploads started by an agent always ask for your approval first.

## The sample robot

A fresh install opens on **Hexapod H1**, a complete six-legged robot: 18 servos, three
joints per leg, printed plates and brackets, an ESP32 that walks it and a Raspberry Pi
with a camera that steers it — mechanics, wiring, board layout and firmware in one
project. The project menu opens a fresh copy of it at any time. It is designed in code
(`src/core/samples/hexapod`) and checked by the tests, so it is also what the software is
debugged against; `npm run samples` writes it out as the project package the app opens
(`samples/hexapod`).

## A project on disk

A project is a folder with a standard layout — `mechanical/`, `electrical/schematic/`,
`electrical/pcb/`, `code/`, `controls/`, `custom/` (parts designed for the robot),
`library/` (a copy of every standard part it uses), `assets/` — and one manifest, the
project's file `project.rsproj`, that names every file. *Export project…* writes the whole
folder as one `<name>.robotstudio` file (a zip inside); *Open project…* takes a folder's
`project.rsproj` or such a `.robotstudio` file, which it unpacks into a folder of its own. The **Project** place shows the folder with a preview
of each file. The standard is [docs/project-format.md](docs/project-format.md).

![Hexapod H1](docs/hexapod-h1.jpg)

## The circuit board

The **PCB** place holds independent control boards with 2/4/6-layer stacks, real pads,
mounting holes and interactive 3D review. *Route again* uses local Freerouting and
KiCad, retaining requested widths and rejecting native rule violations. *Manufacture*
exports Gerbers, plated/nonplated drills, editable KiCad sources and local libraries,
component models, assembly instructions and engineering/ERC/DRC reports in a portable
ZIP. File generation, process/electrical readiness and physical hardware qualification
are separate; a completed export is not certification or a manufacturing order.

Routing uses [Freerouting](https://github.com/freerouting/freerouting) 2.5.0 (GPL-3.0)
and KiCad 10.0.8's native DSN/SES bridge. The verified runtime is optional and portable;
see [setup and licences](third_party/freerouting/README.md). The reference H1 opens
with exact-request-guarded, native-checked copper even without those tools.
[tscircuit](https://github.com/tscircuit/tscircuit) (MIT), pinned in `eda/`, supplies
interchange checks and writers. Agents use `get_pcb_configuration`, `autoroute_pcb`,
`check_pcb`, `export_kicad_fabrication` and `export_pcb_3d`. Sourced footprint/model
accuracy and acceptance evidence are recorded in [PCB v2 verification](docs/verification/2026-11-14-pcb-v2.md).

The checked H1 prototype outputs are available as a
[fabrication package](docs/verification/pcb-v2/H1-carrier-fabrication.zip),
[STEP assembly](docs/verification/pcb-v2/H1-carrier.step) and
[GLB assembly](docs/verification/pcb-v2/H1-carrier.glb). Read the package's engineering
and assembly conditions before ordering; hardware qualification remains pending.

![The PCB place](docs/verification/pcb-v2-3d-dark.jpg)

The **Schematic** place shows the same connections as a schematic: every part a symbol
with its connected pins, every connection by name in a list — point at one and it
lights up on the sheet.

![The Wiring place](docs/wiring.jpg)

## Motions

A motion is the robot's joints over time: keyframes, with even movement in between. The
sample carries *Walk forward*, one cycle of the firmware's tripod gait. In the **Motion**
place it plays on the robot; *Edit this moment* puts the robot in the pose shown, and
*Record pose* stores the pose you gave it at the time cursor. Agents write motions with
`set_motion`, test them for speed and for collisions with `check_motion`, and show one
with `play_motion`.

![The Motion place](docs/motion.jpg)

In the 3D view a part that hangs on a joint is dragged by its body and moves only as
that joint allows; hold **Shift** and the whole limb follows — drag a foot and the leg
bends to reach.

## Design feedback

After every change Robot Studio analyses the design and keeps one list of issues, in the
**Checks** tab and for agents (`run_checks`, and `design_feedback` in the answer of every
tool that changes something):

- electrical rules: supplies, grounds, conflicting outputs;
- **interference**: parts whose solids occupy the same space, with the volume and place;
- **joint travel**: every joint is moved through its range to find where it jams;
- **physics**: the robot is stood up in MuJoCo — does it stay up, is a servo overloaded.

Joints are mates that keep one freedom (`set_joint`); each has a slider in the project
panel, and `move_joints` poses the robot.

## Solid parts (CAD kernel)

Custom parts are real B-rep solids, built by **Open CASCADE** (through `replicad`, as
WebAssembly) from a list of features: sketch → extrude / revolve, booleans, holes,
fillets, chamfers, shell. The kernel measures volume and centre of mass, so mass in the
bill of materials comes from the actual shape and its material.

- **Mechanical** workspace: parametric templates with a live kernel preview,
  *Import STEP model…* for vendor parts, and *Export STEP / STL* for CNC or 3D printing.
- Agents: `create_solid_part`, `get_solid`, `import_step`, `export_part`.

![Parts built by the kernel](docs/cad-kernel-solids.jpg)

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app with live reload |
| `npm run typecheck` | Type-check everything |
| `npm test` | Headless tests: core logic and an MCP end-to-end run on a private server |
| `npm run sandbox` | A second, isolated app window (own data folder, MCP on port 7811) for demos |
| `npm run samples` | Write the sample packages (`samples/`) from the code that builds them |
| `npm run mcp:smoke` | Read-only end-to-end check of the MCP server (app must be running) |
| `npm run mcp:smoke -- --demo` | Build a demo robot through MCP in a new project |
| `node scripts/mcp-call.mjs <tool> [json]` | Call a single MCP tool from the shell |
| `npm run build` | Production build into `out/` |

## Working on the code

Read [AGENTS.md](AGENTS.md) first. It holds the product brief, the architecture, the
rules for adding modules and features, and the current status (what exists and what does
not).
