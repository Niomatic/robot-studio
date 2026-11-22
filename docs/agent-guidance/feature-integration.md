## 4. How to add things (follow the path, do not invent a new one)

**A new catalog module** → add it to the right file in `src/core/catalog/` using the
helpers in `catalog/helpers.ts`. Give it specs, geometry, pins (with footprint positions)
and ports. It then works in every view and over MCP with no other change.

**A new capability** (e.g. "route a trace", "add a joint"):
1. extend the schema in `core/types.ts` (keep old project files loading — see
   `normalizeProject`),
2. add a command in `core/commands.ts`,
3. expose it as an MCP tool in `server/mcp.ts` with a precise description and zod schema,
4. build the UI for it,
5. add a check in `core/checks.ts` if it can be wrong; work that can take long runs as a job (section 5e),
6. give what it added to the project its file in the package (`core/package/pack.ts`, and the table in
   `docs/project-format.md`) — until then it is saved in the manifest's `settings`, lost by nobody but in
   no folder of its own,
7. update section 6 of this file.

**A new bearing, or a series of bearings** → it is data: add the rows, with the catalogue they were read from, to a file of
`library/mechanical/bearings` (`README.md` there says the columns) and run `npm test` — every part is made and put through
the module gate, and a series with a `plan` is held to ISO 15. Never write a bearing into the catalogue by hand, and never
type a size from memory: a row is read from a source that is named. A new *type* of bearing is a case in
`core/library/bearings.ts` (`shape`, `specsOf`) and a word in `BEARING_TYPES`.

**A new fastener: a size, or a family** → it is data, and it is converted, not typed. The families are described in
`scripts/library/import-fastener-tables.mjs`, which reads the tables of bd_warehouse and the FreeCAD Fasteners Workbench and
writes `library/mechanical/fasteners/*.json` (`npm run library:fasteners -- <bd_warehouse data folder> <FsData folder>`;
`README.md` there says the columns). Give the third reading — the standard's own table — through
`scripts/library/read-fastener-standards.py`, which writes `scripts/library/fastener-standards.json`: a table whose PDF has a
text layer is read there by script, a scanned one is entered as it was read from the page, each with its document and page.
A cell the third reading gives is the one the library has, the converter reports each cell it changes, and the tests hold
the library to it. Never write a screw, a nut, a
washer, a retaining ring or a pin of a standard into the catalogue by hand. A new *type* of fastener is a word in
`FASTENER_TYPES` (`core/library/fastenerData.ts`) and a case in `shape` and `specsOf` (`core/library/fasteners.ts`).

**A new library, or a new kind of library content** → a library is a package (`library/README.md`): a folder with
`library.json`, listed in `library/index.json`; one that ships with the app is also imported in `core/library/builtin.ts`.
A new kind of content (as the tables of bearings and of fasteners are) is a word in `HOLDS` (`core/library/packages.ts`), its reader in
`core/library/assemble.ts`, its check in `core/library/check.ts`, and the parts it makes in `core/library/index.ts`
(`libraryModule`, `searchLibrary`) — so that every lookup, the catalogue search, the project's package and the window find
them without knowing the kind. Its groups are a case in `core/library/browse.ts` (what the Add dialog and `get_library` list),
and the sizes its parts carry on their dimension drawing a case in `dimsOf` of `core/library/partDrawing.ts`.

**A new file format for something made** → a row of `MAKE_FORMATS` (`core/build/make.ts`: its name, what it is for, its
file's ending, and what it is written from — the solid, the drawing, the outline or the board), the processes that take it in
`formatsFor`, its writer (`SolidService.export`, `DrawingService`, or for a board `KicadService.release` and `BoardFiles`), an icon in
`features/build/make/ExportMenu.tsx`, and a file kind of the save dialog (`FileKind`, `src/main/index.ts`). The Export menu, the
build folder (`plannedFiles`), `export_part` / `export_board_files` and the README follow the table.

**A new kind of item on a drawing** (a weld symbol, a balloon) → a case of `DrawingItem` and `normalizeItem` (`core/drawing/setup.ts`),
its marks in `drawItems` (`core/drawing/items.ts`, measured on the view when it is a dimension), its id letter in `nextItemId`, then
the tool that makes it (`TOOLS`, `features/drawing/DrawingCanvas.tsx`), what a drag does (`draggedItem`) and its fields in the panel.
`set_drawing_item` takes it from the setup's check with no other change.

**A new standard board component** (a package, a kind of capacitor, a family) → it is data: add it to
`library/electrical/families/*.json` with the KiCad footprint it uses, run `npm run library:footprints -- <KiCad's
footprints folder>` and `npm test` (`library/README.md`). Never add a resistor, capacitor or inductor to the catalog
by hand, and never draw a land pattern: it is converted from KiCad's library.

**A new parametric mechanical part** → add a template in `core/templates.ts`. It appears
in the Mechanical workspace and in the `create_parametric_part` MCP tool automatically.

**A new file generated for a controller** (a bus configuration, a table of calibrations) → a row of `GENERATED`
(`core/codegen/names.ts`: its name in C and in Python, what it holds, what it follows) and its writer in `GENERATORS`
(`core/codegen/index.ts`), which takes the project, the lookup and the controller and returns the text in that controller's
language — valid as C99 and as C++, or as Python. The sketch, the run folder, the build folder, `list_firmware` /
`read_firmware`, the language tools and the Code place take it from the list, and a write to its name is refused. A new fact
about the robot that firmware needs goes into `codeModel` (`core/codegen/model.ts`) first, so `get_code_model` gives it to
agents as data too. Compile what it writes with a real toolchain before calling it done.

**A new model format that is read** → a case of `inspectModel` (`core/ai/inspect.ts`), reading through `ByteSource` and never the
whole file; its row of `AI_FORMAT_INFO` with `read: true` and its ending in `formatOfFile` (`core/ai/models.ts`); a test on bytes
written by hand (`core/testing/onnx.ts` is the model). **A new model hub** → a class with ModelHub's three methods
(`server/ai/ModelHub.ts`: search, repo, download), its requests held to https and to its own hosts through every redirect, tested
against a stand-in on this computer. **A new stage of a model's life** (a run, a dataset, an evaluation) → its package in
`docs/ai-place-plan.md`: project data in `core/ai`, a command, MCP tools, a step of the strip (`modelStages`) and a block of the page.

**Another trainer** (LeRobot with its own options, a cloud trainer, Isaac Lab on another machine) → first ask whether the script trainer
does it: a command that prints `{"step": …}` lines needs nothing new. A trainer of its own is an add-on (principle 9): its manifest declares
it in `provides.trainers` (id, name, what, makes, the recipe's fields — text, number, folder or choice), and its code hands
`host.trainer({ id, ready, open })`: `ready({ toolsDir })` says whether this computer can train with it, `open(job)` returns a run whose
`next()` names one program at a time (`TrainStep`: label, program, args, cwd, env) and whose `read(line)` turns a line into `{ step, of,
metrics }`, and `result()` names the folder or file that is the model. It never starts a process itself: the studio runs, logs and stops
what it names. Its tests load its module by path (`src/server/addons/isaacLab.test.ts`). The window's dialog, the tools and the run's
page take it from the declaration.

**Another kind of learning task** (a reach, a balance, a gait with a phase per leg; or a task for another trainer) → it is the trainer's
add-on's, never `src/`: its manifest declares the kind in its trainer's `kinds` (id, name, what a policy learns, the fields of its options —
the same field kinds as a recipe), and its driver's `write({ kind, options, robot, id, name })` returns the task's files as text by path,
its own name for the task and a note (host contract 4). It writes from `robot` (`RobotBrief`, `core/ai/robotBrief.ts`) and nothing else —
every link and joint by the name the brief gives, which is the URDF's —, never guesses a name, says what it assumes, and does not write
into `robot/`. A run of it gets `job.task` (the folder, the robot's folder, its URDF's stem, the trainer's name for it). Something new the
brief should say of a robot is added to `robotBrief` once, for every trainer. Test the writer by loading its module by path on the brief of
the shipped H1 (`src/server/training/tasks.test.ts`), then run it once, small, for real.

**Another runtime for models** (TensorRT on a Jetson reached over SSH, LiteRT, llama.cpp) → a class that implements `InferenceRuntime`
(`server/ai/runtime/`): the formats it runs, `state()` — whether it can run here and, if not, why and what to do —, and `run(file, spec)`
answering a `TrialRun`; then one more entry in the list `startServer` hands `ModelTrials` (`http.ts`). Native code runs in a process of its
own, never in the server's. A runtime that has to be installed is a folder of `runtimes/` pinned exactly, with one door script, or a
program fetched after the person's yes (principle 9). The tools, the strip's step and the Try it here block take it from the list. A new
thing a trial measures is a field of `TrialResult` (and of `TrialSummary` when it is kept), the runtime's door, and the block — say on
what it was measured, and never state a figure of this computer as the robot's.

**A policy from another exporter, or another thing a policy reads** → the wiring is `PolicyWiring` (`core/ai/wiring.ts`): a reader of
another description (`wiringFromX(text, file, modelFile)`, tried in `ModelService.wiring` beside `wiringFromLeapp`) fills the same record,
and nothing else changes. A new kind of input — a height scan, a contact, a second command — is a role there (`WiringInputRole`, its words
in `INPUT_ROLE_INFO`), what the engine has to say for it (`DriveMotion` / `DriveFrame`, `SimEngine`), and its case in `observe`
(`core/ai/policy.ts`); a role nobody feeds makes `planPolicy` refuse the policy by name — nothing is ever fed zeros in silence. A new
kind of output is a role and its case in `act`. Units and order are the whole job there: write the test with numbers worked out by hand
(`core/ai/wiring.test.ts`), and prove a convention on a policy whose walk is known before trusting it.

**A new check of how a schematic page reads** → one file in `core/sheetReview/rules/` that implements `SheetRule` (an id, a line of
what it looks for, `check(view)` returning findings with a severity, a sentence, where and what they name) and one line in
`SHEET_RULES` (`core/sheetReview/index.ts`). Nothing else changes: the review, `write_schematic_page`, `review_schematic_sheet` and
the description agents read take it from the list. What a rule needs of the page's geometry goes into `sheetReview/geometry.ts`,
where the other rules and the placement can use it.

**A new computer** (an AI board, a single-board computer, an accelerator) → a module in `src/core/catalog/compute/` with its `compute` profile (`core/compute.ts`), every figure read from its maker's data sheet and given its `source` — the document, its number and version, the address, the page or table —, a performance figure with its unit and basis exactly as stated, never converted, and what the documents do not say left out and said in its description. Its supply input as a pin, its 40-pin header with `header40` in physical order where it has one, mounting holes only where a drawing places them. `compute.test.ts` there holds every computer to the gate and to its sources. **A new rule of a computer's budget** → one file in `core/computeRules/` that implements `ComputeRule` and one line in `COMPUTE_RULES`; what it needs of the robot that `ComputeFacts` lacks is added in `computeView`, once, for every rule.

**A new rule of the electrical review** → one file in `core/electricalReview/rules/` that implements `ElectricalRule` (an id, a
title, a line of what it looks for, `check(view)` returning findings that name their parts, pins and nets) and one line in
`ELECTRICAL_RULES` (`core/electricalReview/index.ts`). It reads the design through the review's view (`electricalView`: each net's
kind, voltage and where that comes from, its sources and loads; each part's role and logic level) — what a rule needs that the view
lacks is added there, once, for every rule. Say what is assumed: a finding that rests on data the module does not state is `info`.

**Support for one maker's machine, or anything heavy that is not for everybody** → an add-on, not `src/` (principle 9;
`addons/README.md` is the standard). A folder in `addons/` with `addon.json` and plain `.mjs` on Node's own modules; what it
brings is declared in its manifest and driven through the host contract; `npm run addons` seals it; its tests load it by its
path, as the studio does (`src/server/addons/bambuLab.test.ts` is the model). **A new kind of thing an add-on can bring** (a
machine controller, a file format): a key of `AddonProvides` in `core/addons.ts` with its validation, a method of `AddonHost`
and its driver type in `server/addons/host.ts` (add, never change), the app's own service asking `AddonService` for the driver
as `PrinterService` does, and the window drawing it from what the manifest declares — no code of an add-on runs in a window.

**A G-code command the simulation does not act on** → a case in `core/gcode/parse.ts` (a G or M word in its loop; a comment a slicer
writes in `comment`), and a test in `parse.test.ts` with a few lines of a real program. What a new kind of move is drawn as is its
feature's name (`finish`) and its colour (`features/toolpath/featureColors.ts`); the window and agents take it from there.

**Another slicer** → an add-on like `addons/orcaslicer` (brief 202), never `src/`: its manifest declares it in `provides.slicers`
— id, name, what it is for, `compensation` one or two, the bed plates it names, and its `program` (executable, `env`, where an
installer puts it, the pinned release per platform with its https address, size and SHA-256) —, and its code hands
`host.slicer(driver)`: `version(exe, tmp)` and `open(program, work)` → vendors, printers, choices, slice. The job of a slice
(`server/slicer/program.ts` `SliceJob`) is in no slicer's words; the driver lays it over the slicer's profiles in the slicer's
own. The app then lists it, installs its program, finds printers' profiles in it and slices with it with no other change. Its
tests load its modules by path (`src/server/addons/orcaSlicer.test.ts`) and run the real program through `SlicerService` where
one is given (`SlicerService.test.ts`). A word of one slicer — a plate's name, an option — does not go into `src/core`.

**A new place, or a place that keeps its own selection** → put `<AnnotateButton />` (`features/annotate`) in its own bar — without
one it floats in the bottom-right corner — and, if what it picks is not the shared selection (parts, a sub-assembly, a connection),
say it with `useAnnotatePlace(place, { source, reveal })`: what is picked now as a note's target, and how to pick a note's target
again. A new kind of thing a note can be about is a word in `AnnotationTargetKind` (`core/annotations.ts`) and its icon in
`TargetIcon`; agents are then given it with no other change (brief 204).

**A new field of a machine's material setting** (a printer's pressure advance, a laser's frequency) → a row of `MATERIAL_FIELDS`
(`core/materialSettings.ts`) under its kind: its key, label, unit, range and what it does. The form, `set_machine_material`,
`get_workshop` and the validation take it from there. A printer's field reaches its slicer only when it is also said in each
slicer's words: a key of `FilamentSettings` and `filamentSettings`, an option in `sliceOptions` (PrusaSlicer) and in the add-on's
`filamentOptions` (OrcaSlicer, then `npm run addons`) — prove it in the G-code of the real slicer (`SlicerService.test.ts`), as a
profile can override a printer-level option by a filament-level one of its own.

**A new setting** → a row in `SETTINGS` and its default in `SETTING_DEFAULTS` (`core/settings.ts`): its page and heading, what it
changes in a line, its kind, `user` or `machine`, and `project: true` only if it is a convention of one design. Read it where it
acts with `useSetting` / `settingNow` (`@/state/settings`) — on the server `settings.inEffect(project.preferences)` — and draw a
picture of its choices in `features/settings/pictures.tsx` where one says more than the words. It is then on its page, over MCP
and in a project's `settings.json` with no other change. A setting nothing reads is not added. A place that gains its first
setting gets a page in `settingsPages.ts`, in the top bar's order; something new the studio connects to or drives (a printer, a
programmer, a robot reached over the network) gets a page under the line.

---

For a wheeled base (M1a), place the chassis facing +X with +Y to its left and +Z up.
Mate each wheel to its axle and use Robot → Pose → Add joint or `set_joint` with
`type: continuous` and the driving motor. For a steered wheel, add a driven revolute
joint about Z on its carrier. Set the layout and wheel radii in Robot → Controls → Drive
or with `set_drive_base`. The mecanum layout also needs wheel widths and 45° roller
directions. Check its geometry with `get_drive_base` and its simulated motion with
`simulate_base`. The package keeps the layout in `mechanical/drive-base.json`.

For a motor model (L3), supply the output torque and speed, reduction, rotor inertia,
control mode, delay and a named source on its module. The motor's Specs or
`set_actuator_model` edits its installation override. Fit a recorded position step in
Specs or use `identify_actuator` before applying the proposed gains and delay. Create
simulation sensors under Project → Mates and joints or with `set_sim_sensor`.
Control mode and `simulate_stand` show SI readings on the same model.

