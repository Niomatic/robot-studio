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
`library/` (a copy of every standard part it uses), `assets/` — and one manifest,
`project.robotstudio`, that names every file. *Open…* takes that file; *Export…* writes
the whole folder as one plain zip. The **Project** place shows the folder with a preview
of each file. The standard is [docs/project-format.md](docs/project-format.md).

![Hexapod H1](docs/hexapod-h1.jpg)

## The circuit board

The **Board** place holds the carrier board that joins the electronic modules. *Route
board* draws all the copper on two layers in a few seconds; the board then says in words
whether it is ready ("Routed · ready to order") or what is wrong, with a red mark where a
fabrication rule is broken. *Order files* writes what a board house builds from — Gerber
layers, the drill file (also zipped), a parts list and the part positions.

Routing, the design-rule check and the Gerber / KiCad writers are
[tscircuit](https://github.com/tscircuit/tscircuit) (MIT), pinned in the `eda/` folder
and installed with `npm install`. Agents use `autoroute_pcb`, `check_pcb`, `export_pcb`
and `export_kicad`.

![The Board place](docs/board.jpg)

The **Wiring** place shows the same connections as a schematic: every part a symbol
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
