# Robot Studio

A desktop studio for designing complete robots — mechanics, electronics and code as **one
project** — built so that **AI agents do the design work** through a built-in MCP server
while you watch it happen live, look inside every part, change anything and take over at
any time.

![Hexapod H1 in the Robot place, realistic display](docs/readme/robot.jpg)

The goal is any robot, up to humanoids, designed end to end by AI agents working through
Robot Studio: its 3D assembly and joints, its schematic and circuit boards, its firmware,
and the package to make it — drawings with materials and tolerances, files for the 3D
printer, the laser, the mill and the board house, and what to buy. How far it has come is
measured in [docs/progress-report.html](docs/progress-report.html).

## Get started

On Windows, install [Git](https://git-scm.com/) and [Node.js 24 LTS](https://nodejs.org/), then in PowerShell:

```powershell
git clone https://github.com/Niomatic/robot-studio.git
cd robot-studio
npm install
npm run dev
```

Connect [Claude Code](https://claude.com/claude-code) to the running studio from a second terminal, then start
`claude`:

```powershell
claude mcp add --transport http --scope user robot-studio http://127.0.0.1:7801/mcp/compact
```

Ask it, for example:

> Use Robot Studio over MCP. Create a new project called "Pan-Tilt" and design a pan-tilt head: an ESP32 and two
> servos, a printed base and brackets with working joints, the wiring and schematic, a small carrier PCB and firmware
> that sweeps both axes slowly. Run the checks, fix every issue they find, and tell me what to buy and what to print.

The [wiki](https://github.com/Niomatic/robot-studio/wiki) covers installation, other AI agents, example prompts and
every place of the studio.

## The places

Nine places across the top, each a view of the same project:

| Place | What it is for |
| --- | --- |
| **Robot** | The 3D assembly: sub-assemblies, joints that move as they really can, wires laid by physics, five standard groups (structure, motion, electronics, wires, covers), a part's details on request. |
| **Motion** | Motions as the robot's joints over time, the actions of its code on lanes, played on the model and run in the MuJoCo physics engine. |
| **Schematic** | Several boards, each with its pages; standard symbols, wires drawn by hand, buses, KiCad's ERC on the sheet, KiCad's symbol libraries. |
| **PCB** | Board layout on KiCad 10's own engines: Push & Shove routing, differential pairs, copper pours, teardrops, via stitching, 1–10 copper layers, DRC, fabrication files. |
| **Code** | A JetBrains-style IDE on Monaco and clangd: build and upload with arduino-cli, run and deploy Python, a serial monitor, the robot's pins inside the code. |
| **AI** | The robot's AI models: brought in, managed and put on the computer that runs them; the code uses them through their published interface. |
| **Parts** | The robot's own designs — parametric templates and B-rep solids on Open CASCADE — with how each one is made. |
| **Project** | The project package as files, each shown as what it means. |
| **Build** | Everything it takes to build the robot, in order: buy, make, program, assemble, apps & tools. |

## Made for AI agents

While the app runs it serves MCP (Streamable HTTP) on this machine. The compact endpoint
starts with four tools and discovers the rest on demand. Every change an agent makes
appears in the window as it happens and can be undone.

- **Design feedback.** After every change the studio analyses the design — electrical rules,
  real interference between solids, every joint moved through its travel, the robot stood
  up under gravity, wires against the solids — and the answer of every tool that changes
  something carries what appeared and what was resolved.
- **Process rules.** Agents read the design rules of each shop (`get_process_guide`) and are
  told when a made part leaves its material, route, print orientation or tolerances unsaid.
- **Notes from the person.** The purple **AI Annotate** button lets you click any part,
  wire, track or line of code and write — or say — what you want done; the note reaches the
  agent with exactly what it is about.

```bash
claude mcp add --transport http robot-studio http://127.0.0.1:7801/mcp/compact
```

Claude Code also picks up the compact endpoint from `.mcp.json` in this folder. The app's
**Connect an AI agent** dialog opens on the **Full** tab for the standard `/mcp`
endpoint. Select **Compact** for the lighter `/mcp/compact` endpoint. The address,
Claude Code command and JSON configuration use the selected tab and the app's actual port.

In Compact, start with `execute_tool` and `{"name":"get_project_summary"}`. Use
`search_tools` to find the next operation, `describe_tool` for its input schema, and
`read_guide` for short pages of studio guidance. See the
[agent context plan](docs/agent-context-plan.md) for examples, migration and context budgets.

## A tour

**A part's details** — what it is, how it is made, its route step by step, its files, and
making it on your own 3D printer from the panel.

![A made part's Build tab](docs/readme/part-details.jpg)

**Motion** — the walk of the sample robot: two tripods of legs as lanes, the actions of the
firmware as blocks, and the path of every foot traced in space.

![The Motion place](docs/readme/motion.jpg)

**Schematic** — a system overview of the boards and devices, and each board's pages drawn
as a professional schematic, with a picture on every module.

![System overview](docs/readme/system-overview.jpg)

![A schematic page](docs/readme/schematic.jpg)

**PCB** — the robot's carrier board, routed and checked by KiCad, in 2D and as a realistic
3D board with its components' models.

![PCB layout](docs/readme/pcb-layout.jpg)

![The 3D board](docs/readme/pcb-3d.jpg)

**Code** — the firmware that walks the robot, with JetBrains' structure and keys.

![The Code place](docs/readme/code.jpg)

**Parts** — the designs made for this robot, by how each is made.

![The Parts place](docs/readme/parts.jpg)

**Build** — what to do next, every part to make with its picture, route and files.

![Build: the Make step](docs/readme/build-make.jpg)

**Printing** — a part sliced by PrusaSlicer for your printer and its G-code simulated move
by move before anything is sent.

![G-code simulation](docs/readme/gcode-simulation.jpg)

## The sample robot

A fresh install opens on **Hexapod H1**, a complete six-legged robot: 18 servos, three
joints per leg, printed plates and brackets on real bearings, an ESP32 that walks it and a
Raspberry Pi Zero 2 W with a camera that steers it, a routed carrier board, 39 wires, a
printed cover and the firmware — about 480 parts in one project. It is designed in code
(`src/core/samples/hexapod`) and checked whole by the tests, so it is also what the
software is debugged against; `npm run samples` writes it out as the project package the
app opens (`samples/hexapod`). Nothing designed here has been built on real hardware yet.

## Built on open-source cores

Robot Studio is the integrated environment; its engines are established open-source
projects, each behind our own interface:

| Capability | Core |
| --- | --- |
| Solid modelling, STEP, drawings | Open CASCADE through [replicad](https://github.com/sgenoud/replicad) |
| Physics and motion | [MuJoCo](https://github.com/google-deepmind/mujoco) (WebAssembly) |
| PCB checks, routing, fabrication | [KiCad](https://www.kicad.org/) 10, [Freerouting](https://github.com/freerouting/freerouting), [tscircuit](https://github.com/tscircuit/tscircuit) |
| Code editor and C++ intelligence | [Monaco](https://github.com/microsoft/monaco-editor), [clangd](https://clangd.llvm.org/) |
| Firmware build and upload | [arduino-cli](https://github.com/arduino/arduino-cli) |
| Slicing | [PrusaSlicer](https://github.com/prusa3d/PrusaSlicer); [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer) as an add-on |
| 3D view | [three.js](https://threejs.org/) with react-three-fiber |
| Agent protocol | [Model Context Protocol](https://modelcontextprotocol.io/) SDK |

Programs that are large or not needed by everybody stay outside the app. arduino-cli with its
board packages, PrusaSlicer and OrcaSlicer are found on the computer or downloaded as pinned,
checksum-verified releases after you agree. KiCad and clangd are installed by you, Freerouting
with its Java runtime is placed by hand, and KiCad's Push & Shove router helper is built from
`native/pns`. Details: the wiki's
[External Programs and Add-ons](https://github.com/Niomatic/robot-studio/wiki/External-Programs-and-Add-ons);
licences: section 2b of [AGENTS.md](AGENTS.md) and [third_party/](third_party).

## Run it (live)

On Windows, install Node.js 24 LTS, then run these commands from the repository root:

```bash
npm install
npm run dev
```

`npm install` downloads the Electron executable and installs the EDA and ONNX runtimes.
`npm run dev` opens the Robot Studio window. UI changes hot-reload; changes to the core,
the server or the Electron shell restart the app automatically. The same UI is served at
`http://localhost:5173` for a browser. Use `npm start` to build and launch a production preview.

To try changes without touching the project open in the window, leave Vite running and
start a separate backend:

```bash
npm run sandbox:web
```

Open the printed web URL in a background browser. It has its own disposable data folder
and MCP port (7831 by default) and builds its workers under `.tools/web-sandbox`. Native
file dialogs and hardware programming need their own checks.

## A project on disk

A project is a folder with a standard layout — `mechanical/`, `electrical/schematic/`,
`electrical/pcb/`, `code/`, `controls/`, `custom/` (parts designed for the robot),
`library/` (a copy of every standard part it uses), `extensions/`, `assets/` — and one
manifest, the project's file `project.rsproj`, that names every file. *Export project…*
writes the whole folder as one `<name>.robotstudio` file (a zip inside); *Open project…*
takes either. The standard is [docs/project-format.md](docs/project-format.md).

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app with live reload |
| `npm run typecheck` | Type-check everything |
| `npm test` | Headless tests: core logic, engines and MCP end-to-end runs on private servers |
| `npm run sandbox` | A second, isolated app window (own data folder, MCP on port 7811) |
| `npm run sandbox:web` | An isolated backend for the web UI, no window |
| `npm run samples` | Write the sample packages (`samples/`) from the code that builds them |
| `npm run mcp:smoke` | Read-only end-to-end check of the MCP server (app must be running) |
| `node scripts/mcp-call.mjs <tool> [json]` | Call a single MCP tool from the shell |
| `npm run build` | Production build into `out/` |

## Working on the code

Read [AGENTS.md](AGENTS.md) first. Its links lead to the detailed briefs, architecture,
engineering standards and status for the part of the studio you are changing. Report bugs and
ideas in [Issues](https://github.com/Niomatic/robot-studio/issues); pull requests are welcome.

## Licence

Robot Studio is free software under the [GNU Affero General Public License v3.0 or later](LICENSE).
Third-party code, libraries and models keep their own licences; each is listed with its notice in
[third_party/](third_party).
