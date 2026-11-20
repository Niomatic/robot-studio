# Robot Studio add-ons

An add-on is something Robot Studio does that is **not everybody's**: another slicer, one maker's printer, a
machine's controller, a file format — code that would make the app heavier for all the people who never need it. It
is not part of the running app. It is added on a computer when the person there needs it, and loaded only then.

**The official add-ons live here.** Their code is part of the project: every add-on we make ourselves is a folder of
this one, beside the app's own code, in the same repository. They are all here, in order — and none of them runs
until a person adds it. Adding one copies nothing and downloads nothing: it is used **in place**, from this folder,
so it is always the version that came with this copy of the app. Which ones a person added (and took out again) is
all that is written down, in the data folder of their computer.

## The three layers

| Layer | What goes there | Where it lives |
| --- | --- | --- |
| **The app** | What every robot needs, and the contracts everything else plugs into: the workshop, slicing through a slicer, a file handed to a printer through a link, looking for printers on the network. | The app itself. |
| **Programs** | A program the studio only runs: a slicer's executable, a compiler, KiCad. | Outside the app: downloaded where it is used, a pinned release checked against its SHA-256, after the person's yes (`src/server/slicer/releases.ts`, `src/server/firmware/releases.ts` — or the release an add-on's manifest pins). |
| **Add-ons** | Code that is one maker's alone, or heavy and not universal. | This folder — the official ones, used in place once added. An add-on of somebody else's address is fetched into the data folder. |

Before adding machine-specific code to the app, ask which layer it is. A printer's link that only one maker's printers
speak is an add-on; the code that talks to a second slicer is an add-on, and that slicer's executable is a program;
"slice a part" and "send a file to a printer" are the app.

**The test** (the owner's, brief 206) is two questions, in this order:

1. **Is it for every machine of its kind?** Usable for every 3D printer, every mill — not one maker's, not one family's.
2. **Is it light?** Measured in the lines and bytes it adds to the app, not by feel.

Both yes: the main code. Not universal: an add-on here, the heavier the more so. PrusaSlicer's adapter is in the app by this
test — every filament printer is sliced through it (its generic profile needs no maker), in 339 lines; OrcaSlicer's, of about
the same size, is an add-on because it is a second slicer for the makers the first does not ship.

## What an add-on is

A folder with a manifest and code:

```
bambu-lab/
  addon.json     the manifest
  index.mjs      the code: an ES module that exports activate(host)
orcaslicer/
  addon.json
  index.mjs      the slicer's driver
  profiles.mjs   a module of its own, imported by index.mjs
```

and a source lists its add-ons in `index.json`. This folder is the source called "Robot Studio's own" in Settings →
Add-ons: what it lists is offered there, each with one button, **Add**. Nothing has to be published for that — the
folder ships with the app. A person may also add the https address of another source; an add-on of such a source is
fetched, every file held to its manifest, and kept in the data folder (`addons/<id>/`).

| What there is | |
| --- | --- |
| `bambu-lab` | A Bambu Lab printer's link on the local network: FTP over TLS, its broker, its notices, its AMS. |
| `orcaslicer` | OrcaSlicer as a second slicer: its profile files read, a part sliced through presets of a data folder of its own, the bed plate named; its program a pinned download. |
| `isaac-lab` | NVIDIA Isaac Lab as a trainer: a task of an Isaac Lab project trained with RSL-RL on Newton through `uv run isaaclab train`, its policy exported with LEAPP and brought into the AI place. Isaac Lab itself is installed beside it, not by it. |

### The manifest (`addon.json`)

| Field | |
| --- | --- |
| `format`, `formatVersion` | `"robot-studio-addon"`, `1` |
| `id` | Publisher and name in lowercase: `robotstudio.bambu-lab`. Never changes. |
| `name`, `version`, `description` | What the person is shown. The version is three numbers; a higher one is offered as an update. |
| `publisher`, `license` | Optional. |
| `host` | The version of the host contract the code is written for (`1` knew printer links; `2` also slicers; `3` also trainers; `4`, now, also the learning tasks a trainer writes from the robot). An add-on for a newer contract is refused, and one that declares kinds of task needs `4`. |
| `main` | The `.mjs` file that is loaded. |
| `files` | Every file of the add-on with its `bytes` and `sha256`. What runs is what the manifest describes, to the byte: a file that differs is not run — of an official add-on too, so seal the folder after changing one. |
| `provides` | What the add-on brings, **as data** (below). |

`npm run addons` seals this folder: it writes the size and SHA-256 of every listed file into each manifest and writes
`index.json` from the manifests. Run it after changing an add-on; the tests fail while the folder is not sealed.
`.gitattributes` keeps `addons/` byte for byte.

### What it brings is declared, not coded (`provides`)

A window never runs an add-on's code. What the window draws of an add-on, and what the core checks by, is declared
in the manifest; the code runs in the server only.

`printerLinks` — ways a sliced file reaches a printer:

```json
{
  "kind": "bambu",
  "label": "Bambu Lab (LAN)",
  "what": "a Bambu Lab printer on the local network: …",
  "reach": "host",
  "example": "192.168.1.60",
  "key": { "label": "Access code", "hint": "As the printer's screen shows it", "required": true },
  "canStart": true,
  "startNeeds": "what starting a print from here takes of the printer",
  "finds": "how its printers show themselves on the network",
  "fields": [
    { "key": "serial", "label": "Serial number", "hint": "…", "pattern": "^[A-Za-z0-9]{8,24}$" },
    { "key": "ams", "label": "AMS", "kind": "list", "item": "Slot", "max": 16, "of": "material", "hint": "…" }
  ]
}
```

- `reach` is `"host"` (a bare address of the local network) or `"web"` (a web address there). An add-on cannot reach
  beyond the local network, and cannot take the place of a link of the app (`folder`, `prusalink`, `octoprint`,
  `moonraker`).
- `key` is the secret the printer asks for. The person enters it in the window; the server keeps it apart from the
  workshop and hands it to the add-on only while a file is sent to that printer. It is never shown to an agent.
- `fields` is what else a link holds: a line of text (with an optional `pattern`), or a short `list` of them. The
  window draws them, the core validates them, agents set them as `link.fields`.

`slicers` — slicers beside PrusaSlicer, which is the app's own:

```json
{
  "id": "orcaslicer",
  "name": "OrcaSlicer",
  "what": "one sentence: which printers it is for, what it does that PrusaSlicer does not",
  "compensation": "two",
  "example": { "vendor": "BBL", "model": "Bambu Lab P1S" },
  "plates": [{ "name": "Textured PEI Plate", "is": "rough; PLA, PETG, ABS …" }],
  "program": {
    "version": "2.5.1", "source": "github.com/OrcaSlicer/OrcaSlicer", "licence": "AGPL-3.0",
    "exe": "orca-slicer", "env": "ROBOT_STUDIO_ORCASLICER", "installed": ["OrcaSlicer"],
    "assets": { "win32-x64": { "file": "….zip", "url": "https://…", "sha256": "…", "size": 201859696, "folder": "OrcaSlicer-2.5.1", "flat": true } }
  }
}
```

- `id` is what a printer's profiles name as their slicer (`slicer.core`); `prusaslicer` cannot be taken.
- `compensation` says what a calibration is handed over as: `"one"` number for every wall, or `"two"` — one for
  holes and one for outsides. `plates` are the bed plates the slicer names, in its own words: with them a printer
  of the workshop can say which plate it carries.
- `program` is the slicer itself, which is **not** part of the add-on: the name of its executable, where an
  installer puts it (`installed`: folders under Program Files), the variable that may point at it (`env`,
  `ROBOT_STUDIO_…`), and for each platform the pinned release — an https address, its size and its SHA-256; the
  address has to begin with the `source` the person is told. The
  app finds the program or, after the person's yes, downloads exactly that file and holds it to that checksum; an
  add-on never downloads anything itself.

### The code, and the host contract

```js
export function activate(host) {
  host.printerLink({
    kind: 'bambu',                         // a kind the manifest declares
    async send(job) { … return { file, note }; },
    async find(waitMs) { … return [{ kind, name, address, fields, says }]; },   // optional
    says(link, about) { … return 'one sentence'; },                            // optional
  });
}
```

A slicer is handed over the same way:

```js
export function activate(host) {
  host.slicer({
    id: 'orcaslicer',                       // a slicer the manifest declares
    async version(exe, tmp) { … },          // what the program at exe says it is; undefined when it is not this slicer
    open(program, work) {                   // program: { exe, version }; work: a folder of the studio's to keep files in
      return {
        vendors() { … },                    // every maker with its printer models and nozzle variants
        async printers(pick) { … },         // the printer profiles of a model, each with the bed it states
        async choices(pick) { … },          // the print profiles of a printer, each with its filament profiles
        async slice(job) { … return { warnings, options, plate }; },
      };
    },
  });
}
```

The job of a slice is in no slicer's words (`src/server/slicer/program.ts`): the printer's profiles by name, the part
as an STL already turned onto the bed, the part's own settings (layers, walls, infill, supports, brim), what the
calibration comes to, the plate said to be on the printer, and the printer's own setting for the part's material
(`filament_settings`: nozzle and bed temperatures, flow, fan, max flow, retraction — absent when nobody set one; a driver
that does not know a field leaves it, and says what it did lay). The driver lays them over the slicer's profiles in the
slicer's own words, starts the program, and says back what it laid over and what the slicer warned of.

`src/server/addons/host.ts` is the contract, with every type. An add-on gets nothing but what the contract hands it:
no project, no file of the person's, no key but the one of the printer a file is being sent to.

- Plain JavaScript (`.mjs`) on Node's own modules. There is nothing to build and no `node_modules`: an add-on is
  loaded as it is. It may have several modules of its own, each listed in `files`.
- `activate` has ten seconds; it registers a driver for every link kind and every slicer the manifest declares, and
  for nothing else.
- A driver says what goes wrong in words a person can act on (`throw new Error(…)`), and what the person has to know
  of a success in `note`.

### A new kind of thing an add-on can bring

`trainers` — trainers of AI models (package AI4), beside the app's own script trainer:

```json
{
  "id": "isaac-lab",
  "name": "Isaac Lab",
  "what": "one sentence: what it trains, with what",
  "makes": "what a finished run gives the project",
  "fields": [
    { "key": "project", "label": "Isaac Lab project", "kind": "folder", "required": true, "hint": "…" },
    { "key": "iterations", "label": "Iterations", "kind": "number", "whole": true, "min": 1, "max": 100000, "default": 10 },
    { "key": "physics", "label": "Physics", "kind": "choice", "default": "newton_mjwarp", "choices": [{ "value": "newton_mjwarp", "label": "Newton" }] }
  ]
}
```

The fields are the recipe of a run: text, a number (with its range, whole or not, a unit), a folder of the computer, or a choice. The
window draws the form from them and the core checks a recipe by them. Its code hands `host.trainer({ id, ready, open })`:

```js
host.trainer({
  id: 'isaac-lab',
  async ready({ toolsDir }) { return { ready: true, version: '3.0.0' } /* or { ready: false, problem: 'what is missing, what to do' } */; },
  open(job) {                                // job: { recipe, dir (the run's own folder), toolsDir, name }
    return {
      next() { return { label: 'Training', program, args, cwd, env } /* or undefined: no program left */; },
      read(line) { return { step, of, metrics } /* or undefined */; },
      result() { return { model: { folder /* or file */, name, task } }; },
    };
  },
});
```

A trainer **starts nothing itself**: it names the programs of a run, one after another, and reads the lines they print. The studio
starts each, keeps its log, follows it, stops the whole tree when the person stops the run, and brings the model in — so a run is
logged and stopped the same way whatever trains. A program that ends with another code than 0 fails the run.

**Learning tasks written from the robot** (host contract 4, package AI5). A trainer may also declare the `kinds` of task it writes —
each an `id`, a `name`, `what` a policy trained on it learns, and the `fields` of its options, of the same kinds as a recipe's — and a
recipe field of kind `"task"`, which names one of the project's tasks:

```json
"kinds": [{ "id": "walk", "name": "Walk at a commanded velocity", "what": "…", "fields": [{ "key": "top_speed", "label": "Top speed", "kind": "number", "unit": "m/s", "min": 0.02, "max": 3 }] }],
"fields": [{ "key": "learning", "label": "Learning task", "kind": "task" }, …]
```

Its driver then has `write(job)` (the loader refuses kinds without it): `job` is `{ kind, options, robot, id, name }`, `robot` the
studio's neutral brief of the robot (`src/core/ai/robotBrief.ts`: its links and joints by the names of the URDF the studio writes
beside the task, its base, its feet and the links above them, its actuators grouped with the studio's assumed servo model, how high
it stands, its footprint). It returns `{ files, trainerName, note }`: the task's files as text by their path in the task's folder, its
own name for the task (Isaac Lab's gym id) and a note. It writes nothing to disk — the studio checks the files (paths inside the task,
text only, 256 KiB each, never into `robot/`) and writes them into `ai/tasks/<id>/` of the project, the robot's URDF and meshes into its
`robot/`. A run of a task gets `job.task`: `{ id, name, kind, options, folder, robot, file, trainerName }` — the folder, the robot's
folder (written again by the studio whenever the design changed; the trainer may write its own conversion there) and the URDF's stem.
Isaac Lab's add-on writes a walk this way (`isaac-lab/task.mjs`) and runs it with the Isaac Lab clone's own Python through the task's
`run_task.py`, so a task needs no environment of its own.

Today an add-on brings printer links, slicers, trainers and the learning tasks a trainer writes. A machine controller, a file format, a calibration routine are
added the same way, without changing what exists:

1. the declared half — a key of `AddonProvides` in `src/core/addons.ts`, validated there;
2. the coded half — a method of `AddonHost` and its driver type in `src/server/addons/host.ts` (add, never change; raise
   `ADDON_HOST` when an add-on has to be able to tell);
3. the service of the app that uses it asks `AddonService` for the driver, as `PrinterService` and `SlicerService` do;
4. what the window shows of it is drawn from the declared half.

## What is promised, and what is not

- An add-on is a **program**: once added it runs on the person's computer with the studio's own rights. There is
  no sandbox and no signature. It is added by the person, in the window — or by an agent's request, which waits
  for the person's yes every time and can only name an add-on of a source that is already there, never an address.
- Every file is held to the size and SHA-256 its manifest gives, before it is used and again each time it is
  loaded. That guards against a damaged, half-fetched or half-edited file, not against a publisher one should not
  have trusted.
- An official add-on is the one in this folder: there is no newer one to fetch, and it is updated with the app.
  An add-on of an address is brought up when its source has a higher version; an update that cannot be loaded
  leaves the version that was there.
- Taking an add-on out makes it no part of the running app at once. An official one stays in this folder, to be
  added again; one of an address is deleted. A printer keeps the link, the slicer profiles and the bed plate it
  had, which are not used until the add-on is added again.
- No address is built into the app, and none is needed: the official add-ons come with it.
