# The Robot Studio project package — format 1

A Robot Studio project is a **folder** with a standard layout and one manifest file — the
project's file, `project.rsproj` — that names every file in it. Exported, it is that folder
as **one `.robotstudio` file** (a plain zip inside). *Open project* takes either: the
`project.rsproj` of a folder, or a `.robotstudio` file, which is unpacked into a folder of
its own and opened from there. Nothing about a robot lives outside its folder: its parts,
its wiring, its boards, its code, the standard parts it is built from and the models it
imports all travel together.

The code that reads and writes it is `src/core/package` (pure: project ⇄ files) and
`src/server/package` (the folder on disk, the archive). This document is the standard;
when the two disagree, fix the code or change this document in the same change.

## 1. The folder

```
<project folder>/
  project.rsproj                 the manifest — what this is, and where everything is
  settings.json                  what this project sets for itself over the person's settings (snap steps, a new board's units …)
  mechanical/
    assembly.json                sub-assemblies and every part: its kind, name, place, pose, group
    mates.json                   mates, and the joints among them
    drive-base.json              optional wheel layout for physics Controls
    sensors.json                 optional IMUs, joint encoders and contact zones for simulation
    assembly-steps.json          how the robot is put together, step by step, as its designer wrote it
    wires.json                   the wires: route and length of each
    motions/<motion id>.json     one motion per file: keyframes and its flow
  electrical/
    schematic/
      nets.json                  the netlist: what is connected to what
      sheet.json                 where each symbol sits (turned, mirrored, its pins flagged not connected), on which board and page, and when it last changed
      wires.json                 the nets drawn by hand: runs pin to pin through bend points, by net id; the nets drawn with labels by choice
      pictures/part-<id>.webp    a part's picture (also board-<id>, group-<id>), shown on its symbol
    pcb/
      board.json                 the board: outline, footprints placed, copper, silkscreen and mask openings
  code/
    targets.json                 build target of a controller, where it differs from its kind
    <controller id>/…            that controller's source files, as they are (main.ino, gait.h …)
  controls/
    controls.json                what the robot can be told to do
    connections.json             how commands reach it
  agent/
    annotations.json             the notes the person wrote for the AI agent, each on what it is about, and where the agent stands with it
  extensions/
    extensions.json              the apps and tools made for this robot: what each is, what its buttons start, its files
    <extension id>.png           an extension's picture, when it has one (also .jpg, .webp)
    <extension id>/…             that extension's files, as they are (remote.py, web/index.html, flash.exe …)
  ai/
    models.json                  the robot's AI models: what each is, where it came from, what it reads and gives, the computer it runs on
    models/<model id>/…          that model's files, as they are (policy.onnx, config.json, tokenizer.json …)
  custom/
    <module id>.json             a part designed for this robot, to be made
  guides/
    <module id>/step-<n>/guide.json            the guide chosen or authored for a manufacturing step
    <module id>/step-<n>/images/phase-<p>-<i>.png   a picture for a guide phase (also .jpg, .webp)
  library/
    <category>/<module id>.json  a standard part the robot uses, to be bought
  assets/
    cover.png                    the project's custom Overview image (also .jpg, .webp)
    models/<name>.step           geometry imported from a STEP file
```

| Folder | Holds | Rule |
| --- | --- | --- |
| `mechanical/` | The robot as a thing: what it is made of, how the parts hold and move, its wires, its motions. | Every part instance is listed once, in `assembly.json`, in order. |
| `electrical/schematic/` | The circuit as a drawing and as a netlist. | Electrical facts refer to parts by id; they never repeat them. |
| `electrical/pcb/` | The circuit as copper. | One file per board. |
| `code/` | The programs on the boards. | Real source files, one folder per controller. |
| `controls/` | What the robot can be told, and by which way. | |
| `agent/` | What was asked of the AI agent in the window: the person's notes, each on what it is about. | Notes are messages, not design: no Undo takes them back. |
| `extensions/` | Apps and tools made for this robot that run on a computer, not on its boards: a control panel, the installer of one board, a script that builds its system image. | One folder per extension, named by its id. Its files are kept as they are: a save never rewrites them. |
| `ai/` | The robot's AI models (the AI place): every trained network the robot runs. Made and managed apart from the code, which only uses them. | `models.json` is the list; one folder per model under `models/`, named by its id, with its files kept as they are. `runs.json` lists the training runs; each run's folder under `runs/` (its log, what its trainer wrote there) is on this computer and not listed in the manifest. All the models of a project together are at most 768 MB: a project is exported as one plain zip. |
| `custom/` | Parts designed here and made: features, material, process, ports. A circuit board that is in the robot is here too, as the module its PCB makes (`board.<id>.json`, marked `"board": { "id", "source" }`): it is written by the app from the PCB and never edited by hand (brief 181). | One file per design. |
| `guides/` | Project-authored Build guides and details attached to standard guides. | One folder per module and manufacturing step, with raster attachments in its `images/` folder. |
| `library/` | Standard parts bought: specs, shape, pins, ports. A copy of each one the robot uses. | One file per module, in a folder per category. |
| `assets/` | The custom Project Overview cover and binary sources other files refer to. | Imported models are named by content. The cover is replaced or reset in Project Overview. |

A file is written only when it has something in it, except the five that every project
has: `assembly.json`, `mates.json`, `nets.json`, `board.json`, `controls.json`.

A saved board includes net-assigned zones, layer/object-specific keepouts,
component position locks and an optional native zone-fill cache. Contours and
holes carry their exact physical source and KiCad version; stale caches remain
recorded but are never counted as copper. Copying a project preserves matching
fill because project identity and timestamps are not fill geometry. Native
checks and manufacturing output refill their private snapshot.

Each board may save `teardrops` (KiCad's teardrop parameters; absent = none) and
`stitching`: via stitchings, each a net, pitch, via size, margin and pattern. The vias
a stitching placed are ordinary entries of `vias` carrying `stitch: <its id>`; the
mark is not copper and is left out of the fill's source, the teardrop settings are in
it. A fill made with teardrops carries their copper in `zoneFill.teardrops`.

Each board may also save `netClasses`: named definitions with minimum, preferred
and maximum track width, copper clearance and optional paired through-via
drill/diameter overrides, plus explicit `{netId, classId}` assignments. It travels
with that board in `board.json`; names never infer membership. Missing classes
preserve legacy board defaults. Net merges reject conflicting class assignments;
deleting or reassigning electrical members prunes departed board references.
Replacing/removing the complete class value uses `pcb.configure` with an optional
`expected.netClasses` guard, shared with UI/MCP and one Undo.

Each board may save a display preference `units`: `mm`, `mil` or `in`; an omitted
preference resolves to `mm`. All saved coordinates, widths, clearances, holes,
stack dimensions and numeric MCP geometry remain in millimetres (areas in mm²).
One mil is 0.0254 mm and one inch is 25.4 mm. `pcb.configure` changes the board-local
preference with an optional `expected.units` guard and Undo/Redo. Changing it never
converts stored geometry or invalidates matching routing/zone-fill physical sources.

A file is named after what it holds (a motion's id, a module's id, a source file's own
path), made writable on every system: a name Windows reserves gets a leading `_`, and of
two names that differ only in case the second is numbered (`Main-2.ino`). The manifest
always says what the file really holds, so a reader never works it out from the name.

The multi-board schematic's keys have files of their own when a project has them:
`electrical/boards.json`, `electrical/schematic/appearance.json`,
`electrical/schematic/overview.json`, `electrical/schematic/title.json` (what every page's title block says: company,
revision, who drew it) and `electrical/schematic/erc.json` (how strict KiCad's electrical rule check is: the rules set to
another severity than KiCad's, and the pin conflicts map when it differs from KiCad's). A board's pages carry the time each was last
edited (`editedAt`), and a part its `schematicEditedAt`: both are written by the commands that
change them, never by hand. A page also carries what is drawn on it beside the circuit (brief 166): its `notes`, its
`shapes` (lines, arrows, rectangles) and its `frame` (paper size and place); they are in `electrical/boards.json` with the page.

`settings.json` holds `preferences`: the settings this project sets for itself over the person's own (brief 180) — by key,
only those a project may set (`project` in `core/settings.ts`: the robot's snap steps, the pins a sheet opens with, the
corners of a drawn wire, a new board's units and how its regions are rebuilt). A key the reader does not know, or a value it
cannot take, is left out and the setting follows the person's. The person's own settings are never in a project: they are
`settings.json` of the app's data folder.

`preferences["code.environment"]` can hold the ID of a shared Python environment selected for this project.
Settings → Environments keeps its name, interpreter path and installed packages on the computer. A project package
carries the ID alone. On another computer, select an available environment if this ID is unresolved. Clearing the
setting selects System Python. Application add-ons such as Isaac Lab manage their own runtimes.

## 2. The manifest

`project.rsproj` is JSON (UTF-8). Its name is fixed: a folder is a Robot Studio
project when it has this file at its root. A reader tells it from an exported project and
from a single-file project of before (section 5) by what the file holds — a manifest is JSON
with a `format` of `robot-studio-package/…` — never by its name alone.

```json
{
  "format": "robot-studio-package/1",
  "schema": "robot-studio/1",
  "generator": "Robot Studio 0.1.0",
  "project": {
    "id": "k3j9x2ab1f0c",
    "name": "Hexapod H1",
    "description": "Six-legged walking robot …",
    "createdAt": "2026-11-14T10:00:00.000Z",
    "updatedAt": "2026-11-14T18:21:07.512Z"
  },
  "files": [
    { "path": "mechanical/assembly.json", "holds": "project", "kind": "assembly", "title": "Assembly", "summary": "451 parts in 9 sub-assemblies" },
    { "path": "mechanical/wires.json", "holds": "parts", "kind": "wires", "title": "Wires", "summary": "23 wires" },
    { "path": "mechanical/motions/MO1.json", "holds": "motion", "kind": "motion", "title": "Walk forward", "id": "MO1" },
    { "path": "code/U1/main.ino", "holds": "code", "kind": "code", "title": "main.ino", "controller": "U1", "file": "main.ino" },
    { "path": "custom/hexapod.femur.json", "holds": "module", "kind": "custom", "title": "Femur", "id": "hexapod.femur", "scope": "project" },
    { "path": "library/motor/motor.servo.ds3218.json", "holds": "module", "kind": "library", "title": "DS3218 servo", "id": "motor.servo.ds3218", "scope": "library" },
    { "path": "assets/models/5f0c….step", "holds": "asset", "kind": "model", "title": "bracket.step" }
  ]
}
```

- `format` — this standard and its version. A reader refuses a version it does not know.
- `schema` — the version of the project data inside the files.
- `project` — the identity of the project.
- `files` — **every** file of the package, in order. The order is kept: it is the order
  of the motions, of the source files and of the custom parts.
- `settings` — project values that have no file of their own (present only when there
  are any).

`settings.purchases` is an optional array of purchase details keyed by `moduleId`.
An entry can carry a product listing `url` and an `estimate` with `amount`,
`currency`, `sourceUrl` and optional `checkedAt` (YYYY-MM-DD). An amount is
approximate and is quoted per item for bought parts or per metre for wire stock.
These details belong to this project and follow it in an archive.

An entry of `files`:

| Field | Meaning |
| --- | --- |
| `path` | Where the file is, from the project folder: forward slashes, no `..`, never absolute. |
| `holds` | How a reader takes it in — see section 3. |
| `kind` | What it is, for people: decides its icon and its preview. |
| `title`, `summary` | Its name and one line about it, as the Project place shows them. Information only. |
| `id` | The module or motion it holds; whose picture it is; the module a Build guide or guide picture serves; the extension a file belongs to. |
| `scope` | A module: `project` (defined in this project) or `library` (a copy of a standard part). |
| `controller`, `file` | A source file: the controller it belongs to and its path within that controller. |

## 3. What a file holds

| `holds` | The file is | A reader |
| --- | --- | --- |
| `project` | JSON: an object of project keys (`{ "mates": [ … ] }`). | merges its keys into the project. |
| `parts` | JSON: `{ "parts": { "<part id>": { …fields } } }`. | merges the fields into the part of that id. |
| `motion` | JSON: one motion. | appends it to the motions. |
| `module` | JSON: one module definition. | `scope: project` → a custom module of the project; `scope: library` → the project's copy of a standard part. |
| `guide` | JSON: a standard guide assignment or custom illustrated guide, with optional phase details. | resolves a manufacturing step's `guideFile` against the manifest and restores the step's guide. |
| `code` | Text: one source file. | appends it to that controller's files. |
| `asset` | Bytes. | keeps it where the files that name it can find it. |
| `image` | Bytes: a PNG, JPEG or WebP picture. `id` says whose (`part:U1`, `board:PCB1`, `group:modules`, `extension:remote`, or the module id for a guide picture). The project cover uses `kind: "project-cover"`. | an appearance or extension restores `imageDataUrl` and a guide detail restores `dataUrl` from its `"image": "<path>"` reference. The project cover restores `coverImageDataUrl` from the listed image. A missing picture is an error. |
| `file` | Bytes: one file of an extension, at `extensions/<id>/<its path>` (`id` is the extension), or one file of an AI model, at `ai/models/<id>/<its path>` (`kind` is `model-file`, `id` the model). | leaves it where it is. `extensions.json` lists the same file by its path inside the extension; when it is missing, the button that starts it says so and the rest of the project opens. |

So a part is described in one place per concern, always by its id: what and where it is
in `mechanical/assembly.json`, its symbol in `electrical/schematic/sheet.json`, its route
when it is a wire in `mechanical/wires.json`, its build target in `code/targets.json`.
There is still one project: the files are one model told in parts, not copies of it.

Which key goes to which file is the writer's table (`src/core/package/pack.ts`). A
reader does not need it: it goes by `holds` alone, so a package written with a newer
table still opens.

## 4. Rules

**A reader**
1. reads `project.rsproj` (or, in a folder written before 2026-11-18, `project.robotstudio`),
   and refuses a `format` that is not `robot-studio-package/1`;
2. takes the files in the order of `files`, as section 3 says;
3. refuses a `path` that leaves the folder (`..`, a drive, a leading `/`, a backslash);
4. fails, naming the file, when a listed text file is missing — it never opens half a
   project, because the next save would make the loss permanent; a missing asset is
   reported and the rest opens;
5. ignores files the manifest does not list, and never deletes them;
6. validates what it read like any other input (`normalizeProject`).

**A writer**
1. writes every file whole and atomically (a temporary file, then a rename), the
   manifest last;
2. writes only the files whose content changed;
3. removes a file it wrote earlier that the project no longer has — text files only,
   never an asset, never a file of an extension, never a file it did not list;
4. writes JSON with two spaces, lists of plain values on one line, and a final newline;
   source files exactly as they are.

**The library.** `library/` holds a copy of every standard part the robot uses, so the
package opens anywhere. Robot Studio's own library is live: when it knows a module of
that id it uses its own, and it uses the package's copy for the ones it does not know
(a part from another person's library, or one a later version dropped). Every save
refreshes the copies.

**Pictures.** The project keeps a picture of a part, a board or a schematic group as part of
its appearance; the package writes each as a file of its own under `electrical/schematic/pictures/`
(its type read from its bytes), never as text inside JSON, and removes the file when the
picture goes. There is no built-in picture library: the pictures belong to the project.

**Build guides.** A module's manufacturing step may name a `guideFile` listed in the
manifest as `holds: "guide"`. A standard assignment stores its guide id. A custom guide
stores its title and ordered SVG frames as typed drawing data. Both can add `details`
containing a one-based `phase`, optional `text`, and optional `images` with alt text,
an optional caption, and the path of the image listed in the manifest. Raster bytes
travel with the guide in its `images/` folder. The phase order of a standard guide is
part of its contract because projects attach details by that number. A phase can carry
up to four pictures and a guide up to eight. Standard guides inferred from the route
require no project file. Legacy inline `guide` values are still read and move into
`guides/` on the next save.

**Assembly steps.** `mechanical/assembly-steps.json` holds the project key `assemblySteps`:
how the robot is put together, in the order it is done, as whoever designs it wrote it.

```json
{
  "assemblySteps": [
    {
      "id": "S1",
      "title": "Press the bearings into the printed parts",
      "text": "Each femur frame takes two bearings …",
      "assemblyId": "A4",
      "parts": ["B1", "B2"],
      "tools": ["small vice, or an arbor press"]
    }
  ]
}
```

- `id` is `S1`, `S2` … in order; a reader numbers them again.
- `title` is the instruction; `text` how, and what to watch.
- `assemblyId` is the sub-assembly the step works on (absent: the robot as a whole);
  `parts` the designators of the parts it fits — a part is named in one step only;
  `tools` what the builder needs in hand.
- A step forgets a part or a sub-assembly that is gone; the step itself stays.

Without the file a robot has only the outline its sub-assemblies give: each built before
the one it goes into.

**Drive base (M1a).** `mechanical/drive-base.json` holds the optional `driveBase` key.
Its `kind` is `differential`, `mecanum` or `steered`. Each entry in `wheels` gives the
continuous mate `joint` by id and its measured rolling `radius_mm`. A steered wheel also
names the bounded revolute mate that carries it as `steering`. Mecanum wheels carry
`roller: -1` at front-left and rear-right and `roller: 1` at the opposite corners.
Their modules state `width_mm`. Wheel positions and axle signs come from the assembly
as built, with forward +X, left +Y and up +Z. A continuous joint in `mates.json` stores
its angle in degrees and omits `min` and `max`. Drive commands are transient simulation
inputs and have no file. The studio keeps a saved layout after edits to its mates so
it can report and repair invalid references.

**Rotary actuator model (L3).** A module definition can carry an `actuator` object.
The same field on an instance in `mechanical/assembly.json` overrides that definition
for its installation. It contains `mode` (`position`, `velocity` or `torque`),
`stall_Nm` and `no_load_rad_s` at the driven output, `reducer_ratio` (motor speed over
output speed), `rotor_inertia_kg_m2` at the motor shaft, `delay_s`, optional `kp`
and `kd` in N·m/rad and N·m·s/rad, and `source` with `kind` (`assumed`, `datasheet`
or `identified`) and a `reference`. A fitted response saves the tuned parameters, its
recording reference and the `nominal_reference` for the original ratings. The recording itself is local input to the fit. Older parts still
use their catalogue ratings and assumed simulation parameters.

**Linear transmission.** A prismatic joint in `mates.json` may name its `transmission`:
the part id of the timing pulley, lead screw or pinion that turns its motor's rotation
into travel. That part's module states the travel per motor turn as
`travel_per_rev_mm` (a pulley) or `lead_mm` (a screw). Physics carries the motor's
rotary model through it (force = torque · 2π / travel per turn), and the generated
robot model gives each joint's `per_rev` in mm. Other joints never carry the field.

**Fixed base.** The manifest's `settings` may hold `fixedBase: true`: the robot is
fastened to the world — a machine bolted to a bench, an arm on a table. Physics then
welds its root bodies where they are built instead of standing them free on the
ground. A project with a `driveBase` stands free and never carries the field.

**Simulation sensors (L3).** `mechanical/sensors.json` holds the optional `sensors` list.
Each declaration has a unique `id`, a display `name`, and a `kind` with its attachment.

| Kind | Attachment and geometry | Simulated reading |
| --- | --- | --- |
| `imu` | `partId`, part-local `position_mm`, and part-local Euler XYZ `rotation_deg` | `acceleration_m_s2` including gravity and `angular_velocity_rad_s`, in the sensor's axes |
| `joint_encoder` | `jointId` names a joint mate | `position` relative to the compiled model's zero, `velocity` per second, and `unit` (`rad` or `m`) |
| `foot_contact` | `partId`, part-local `position_mm`, and spherical zone `radius_mm` of at least 0.01 mm | `normal_force_N`, summed over contacts of the mounted body in the zone |

These are ideal readings from MuJoCo. They appear while driving in Controls and in the
`simulate_stand` answer, keyed by sensor id. A missing attachment leaves the declaration
available for repair. MJCF carries the simulated sensor definitions. The URDF export
reports the sensor metadata beside its file result and directs readers to MJCF for the
measurement definitions.

**Notes for the agent.** `agent/annotations.json` holds the project key `annotations` (brief 204): what the person wrote for
the AI agent with the Annotate button, in the order written, and where the agent stands with each.

```json
{
  "annotations": [
    {
      "id": "AN1",
      "text": "Make this servo bracket 2 mm thicker",
      "place": "assembly",
      "target": { "kind": "part", "ids": ["M12"], "label": "M12 · R1 tibia servo" },
      "status": "working",
      "createdAt": "2026-11-19T13:45:47.080Z",
      "sentAt": "2026-11-19T13:46:02.512Z",
      "takenAt": "2026-11-19T13:46:10.003Z"
    }
  ]
}
```

- `id` is `AN1`, `AN2` …, never used twice in a project.
- `place` is where it was written; `target.kind` what it is about — `part` (`ids`: designators), `assembly`, `net`, `copper`
  (`ids`: tracks and vias, `boardId`), `sheet` (`boardId`, `sheetId`), `board`, `code` (`partId`, `path`, `line`), `file`
  (`path`), `motion` or `place` — and `label` how it reads. The ids are the project's own: the agent's tools take them.
- `status` is `queued` (waiting for the agent; `sentAt` once an answer carried it), `received`, `working` or `done`, with
  `takenAt` and the agent's `reply`. Only queued notes are sent; a note edited goes back into the queue.
- `voice: true` marks a note spoken, not typed.

**Extensions.** An extension is something made for this one robot that runs on a person's
computer and is not the program of a board — Robot Studio does not know every board, so an
agent adds what a robot needs. `extensions/extensions.json` holds the project key
`extensions`, a list in the order they are shown:

```json
{
  "extensions": [
    {
      "id": "remote",
      "title": "Remote control",
      "description": "Drives the robot from this computer over its own Wi-Fi network …",
      "icon": "gamepad",
      "color": "#f26b21",
      "image": "extensions/remote.png",
      "partId": "U1",
      "files": ["remote.py"],
      "actions": [
        { "id": "open", "label": "Open the remote", "kind": "run", "file": "remote.py" },
        { "id": "check", "label": "Show what it sends", "kind": "run", "file": "remote.py", "args": ["--check"] }
      ]
    }
  ]
}
```

- `id` names it and its folder: 2–40 lowercase letters, digits or `-`.
- `icon` is one of `app`, `gamepad`, `terminal`, `chip`, `disc`, `download`, `wrench`,
  `camera`, `chart`, `globe`, `rocket`, `lamp`; `color` its accent; `image` a picture of
  its own (a file beside its folder, so it never meets a file of the extension).
- `partId` / `controlId` say what it is for — a part (a board), a control — when it is
  for one thing; neither when it is for the robot as a whole.
- `platform` says where it runs: `server` (a site or a service on a server) or `mobile`
  (an app for a phone or a tablet); absent, it runs on this computer (`desktop`). The
  Build place lists a robot's apps under these three.
- `files` are its files by their path inside `extensions/<id>/`, forward slashes; the
  manifest lists each of them as `holds: "file"`. At most 2000 files per extension, and
  256 MB for all the extensions of a project together (the whole project is exported as
  one zip, which must open again): a large image is fetched or built by the extension,
  not kept in it.
- `actions` are its buttons, the first the main one, at most six. `kind: "run"` starts a
  file of the extension by what it is — `.py` with the person's Python, `.js` / `.mjs` /
  `.cjs` with Node.js, `.exe` as it is, `.bat` / `.cmd`, `.ps1`, `.sh` — in the
  extension's folder, with `args` (short texts on one line); `kind: "open"` opens a page
  or a document of it with the computer's app for it — `.html`, `.pdf`, `.txt`, `.md`,
  `.csv`, `.json` or a picture, never a program, which the computer would start;
  `kind: "code"` runs the Python file `path` of the controller `partId`. A button that
  does not use the app but makes it from its sources, or puts it where it runs, says so
  with `role`: `"build"` or `"deploy"` (never on an `open` button). A reader drops a
  button that does not keep these rules.

The files of an extension are bytes on disk, not project data: they are not in the undo
history, and taking an extension out of the project leaves its folder where it is (it is
no longer listed, and not exported) — so undoing the removal brings it back whole.
Whether an extension may run is not in the package: every computer asks its own person,
once for each extension in the folder it is in — a project unpacked from an archive is
asked about again.

**Assets.** A STEP feature names its file (`{ "op": "step", "asset": "<name>.step" }`);
the file is `assets/models/<name>.step`, named by the hash of its content.

**The exported file.** An exported project is the folder as one file named
`<project>.robotstudio`: a plain zip inside — the manifest at the top, deflate, UTF-8 names.
Nothing else: renamed to `.zip`, any zip tool opens one, and a zip any tool made of a project
folder opens as one. A reader knows it by its first bytes (a zip begins `PK`), not by its
extension, and also accepts one whose only top entry is the project folder (what "Send to →
Compressed folder" makes). Opened, it is unpacked into a new folder of Robot Studio's
projects folder, named after the file, and the project is that folder from then on; the
`.robotstudio` file is left as it is.

**Not in the package:** anything derived (display meshes, build output, exported
fabrication files), anything about the window (selection, theme, undo history), and
anything about one computer (which Python it runs with, which extensions it may run).

### AI models

`ai/models.json` holds the project key `aiModels`, a list. Each model: `id` (2–40 lowercase letters, digits or `-`; it names
the model's folder), `name`, `task` (`policy`, `vision`, `language`, `speech`, `other`), `origin` (`{ "kind": "file", "name" }`
for a file brought in from a computer — its name, never its path — or `{ "kind": "hub", "hub": "huggingface", "repo", "revision" }`,
or `{ "kind": "example", "example": "status-light" }` for the built-in status-light example),
`files` (each `{ path, bytes, sha256? }`, the path inside `ai/models/<id>/`), `main` (the file that is the model itself) and
`format` (`onnx`, `safetensors`, `gguf`, `tflite`, `pytorch`, `tensorrt`, `other`). What Robot Studio read from the file is kept
beside it — `inputs` and `outputs` (each `{ name, dtype, shape }`, a size that is not fixed written as its name or `"?"`),
`parameters`, `precision`, `producer`, `opset`, `architecture`, `missing` (files an ONNX model names for its weights that are
not among its files) — and is read again from the file, never trusted over it. `runsOn` is the id of the part that runs the
model; `needs` (`memory_GB`, `accelerator_memory_GB`, `performance`) is what it is stated to take of that computer.
`trial` is what running the model on a computer of the studio last measured (never the robot's figures): `at`, `runtime`
("ONNX Runtime 1.31.1 · CPU, 1 thread"), `machine` (its processor), `load_ms`, `call_ms` (the median of `runs` calls),
`memory_MB`, `finite` (false when an output held NaN or infinity) and the `sha256` of the file it was measured on — it is
out of date once the model's file has another checksum, and a reader that cannot read it drops it, never the model.
`wiring` is what a policy's exporter wrote of it beside the model, as it was read from that description (LEAPP's `.yaml`, one of
the model's files): `source` ("leapp"), `writer`, `file`, `rate_Hz`, `inputs` and `outputs` — each a `name`, a `role` (what it
is: `joint_position`, `command_velocity`, `joint_position_target` …), its `elements` in their order (the joints by the names the
exporter gave them) and the exporter's own `kind` —, `feedback` (an output's name `from`, an input's `to`) and `initial` (the file
of the values a fed-back input starts from). It is read again whenever the model is, never typed, and a reader that cannot read
it drops it, never the model.

`ai/destinations.json` stores the optional `aiDestinations` list. Each destination has a stable `id`, `name`,
`kind` (`workstation`, `board`, `api` or `other`) and `access` (`local`, `lan` or `declared`). Optional fields
record the runtime, transport, platform, address and supported artifact formats. Local access is for a
workstation on this computer without an address. A model's optional `destination` points to this registry
and defaults to the built-in `this-computer`. Its `runsOn` board assignment still controls generated code.
A workstation with `access: "lan"` records the computer's private IPv4 literal in `address`, and a
TCP `port` from 1024 to 65535 (8765 by default). ONNX Runtime and ONNX are the runtime and format for
this kind of deployment. Loading or defining the destination does not start its listener.
Deployment receipts, staged runtime copies and monitoring samples belong to the computer doing the
deployment. The active API token lives in memory and is excluded from the project package and MCP state.

`ai/runs.json` holds the project key `aiRuns`, a list of training runs (package AI4), at most 64. Each run: `id` (2–40 lowercase
letters, digits or `-`; it names the run's folder `ai/runs/<id>/`), `name`, `trainer` (the id of the trainer that ran it: `script`, the
app's own, or one an add-on brings, `isaac-lab`), `recipe` (the fields that trainer declares, each a string or a number), `status`
(`running`, `finished`, `failed`, `stopped`), `startedAt` and `endedAt` (ISO times), `machine` (the processor it ran on), `progress`
(`{ step, of? }`, in the trainer's own counting), `curves` (each metric's `[step, value]` points, at most 24 metrics of 240 points),
`message` (why it failed or was stopped, or a note of the trainer's) and `model` (the id of the model it brought into `aiModels`). A run
is a record of what happened, never an Undo step. Its folder holds `log.txt` and whatever its trainer wrote (Isaac Lab's export), and
`run.json`, the same record as written when the run ended — a project opened again takes it in for a run its list still says is
running. The folder is not part of the package: a project carried to another computer has its runs' records, not their logs. A
reader drops a run it cannot read, never the project.

`ai/tasks.json` holds the project key `aiTasks`, a list of learning tasks (package AI5), at most 32. Each task: `id` (2–40 lowercase
letters, digits or `-`; it names its folder `ai/tasks/<id>/`), `name`, `trainer` (the trainer that wrote it, `isaac-lab`), `kind` (a
kind that trainer declares, `walk`), `options` (the fields that kind declares, each a string or a number), `files` (each `{ path,
generated }`: its path in the task's folder — letters, digits, `_`, `-`, `.`, with `/` between folders, a `.py`, `.toml`, `.yaml`,
`.json`, `.md`, `.txt`, `.cfg` or `.ini`, never under `robot/` — and the SHA-256 of its text as the trainer wrote it, `""` for one
written by hand), `madeFrom` (`{ hash, names, robot, at }`: a hash of the design it was written from at rest, a hash of the link and
joint names it takes from the robot, the robot's name, when), `trainerName` (the trainer's own name for it: Isaac Lab's gym id) and
`note`. The record is never an Undo step. **Its files are files of the package**: each is listed in the manifest as `holds: "file"`,
kind `task-file`, at `ai/tasks/<id>/<path>`, and travels with the project like a model's files; a save never rewrites them (the studio
writes them when the task is written or edited). **Its `robot/` folder is derived and never listed**: the robot written for the trainer
from the design (`robot.urdf`, `meshes/`, `made-from.json`) and the trainer's own conversion of it (Isaac Lab's `usd/`) — written
again whenever it is missing or the design changed, so a project carried to another computer makes it again. A reader drops a task
it cannot read, never the project.
`description`, `license`, `notes` and `addedAt` are optional. The files are bytes on disk: a save never rewrites them, and they
are not in the undo history. Nothing of training is kept in a project yet.

## 5. Older projects

A single-file project (one JSON document, before this standard, also named `.rsproj`)
still opens — it is told from a manifest by having no package `format`: it is converted
into a package folder beside it, with the same name, and the old file is left as it is.
The STEP files it referred to in Robot Studio's own data folder are copied into the
package the first time it is saved.

Until 2026-11-18 the manifest was `project.robotstudio` and an export
`<project>.robotstudio.zip`. Both still open: a folder whose manifest has the old name is
read as it is, and the first save writes `project.rsproj` and then removes the old file (the
list of recent projects and the project opened last follow it). An export of then is
unpacked like one of now.
