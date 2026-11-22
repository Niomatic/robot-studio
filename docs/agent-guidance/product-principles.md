## 2. Product principles (do not drift from these)

1. **One model, many views.** There is exactly one project document. The 3D assembly, the
   schematic, the PCB, the firmware and the BOM are *views of the same data*. Adding a
   motor in 3D makes its pins appear in the schematic and its footprint in the PCB tray.
   Never create a second, view-private copy of project data.
2. **Agents are first-class users.** Every mutation goes through a *command*
   (`src/core/commands.ts`). The UI and the MCP server both dispatch the same commands.
   When you add a feature: add the command first, then the MCP tool, then the UI. A
   feature that exists only in the UI is unfinished.
3. **Modules are data, not code.** A module (bearing, motor, MCU board, bracket …) is a
   JSON-serialisable `ModuleDef`: specs, declarative 3D geometry, electrical pins,
   mechanical ports. Anyone — the built-in catalog, a JSON file in the user library, an
   agent through MCP — can add one. Never special-case a module id in view code.
4. **Real engineering data.** Catalog dimensions and pinouts come from standards and
   datasheets (ISO 15 bearings, NEMA frames, real board pinouts). If you are not sure of
   a value, look it up; do not guess silently. Mark approximations in `description`.
5. **Honest state.** If something is not implemented, it is absent or clearly labelled —
   never a button that does nothing.
6. **Live by default.** `npm run dev` must always work and hot-reload. Do not merge a
   change that breaks the dev loop.
7. **Integrate, do not reinvent.** Robot Studio is the integrated environment; its
   engines are standard open-source projects. Before writing a core capability
   (geometry kernel, physics, code editor, EDA, file formats), look for the established
   open-source project that already does it and wrap it behind our command layer. We
   write the model, the commands, the MCP tools and the UI that tie them together —
   not another kernel. Check a candidate's maintenance, licence and how it runs inside
   Electron *from its primary sources* before adopting it; record the decision in 2b.
8. **Agile, not encyclopedic.** Robot Studio does not try to know every board, every
   flasher and every robot's own tooling, and must not grow a heavy library to pretend it
   does (brief 133). What one robot needs beyond the studio — a control panel, the
   installer of one particular board, a script that builds its system image — is an
   **extension of that project**, made by the agent and kept in its package. Before adding
   a board-specific or robot-specific capability to the app, ask whether it is an
   extension instead.
9. **Three layers for whatever the studio drives** (briefs 200, 202, 206) — printers now; mills,
   lasers and anything else later. **The app** holds what is universal and the contracts
   everything else plugs into. The test is two questions, in this order (brief 206): *is it
   for every machine of its kind?* and *is it light?* Both yes: the main code — PrusaSlicer's
   adapter is there by that test (every filament printer, through the generic profile; 20 kB).
   Not universal: an add-on, the heavier the more so. Measure before deciding; do not guess. **A program** the studio only runs (a slicer's executable, a
   compiler, a driver) is outside the app: a pinned download, checked, fetched after the
   person's yes. **What is one maker's alone, or heavy and not for everybody, is an add-on**
   (`addons/README.md`): added on a computer when the person there needs it, never by
   default. The official add-ons are part of the project — one folder, `addons/`, beside the
   app's code, each used in place once it is added. Before writing machine-specific code, say
   which layer it is; code for one maker's machine, or for one more slicer, does not go into
   `src/`.
10. **The product is the tool** (brief 220). Robot Studio is the tool with which robots are designed and built; the
    work is to add and finish its tools — places, commands, MCP tools, checks, exports. A robot is designed here only
    as far as it takes to prove a tool right and complete: the samples and the test fixtures stay as small as that. Do
    not propose or start "design robot X" as work of its own. A step is done when its chain is proved end to end — the
    connections and hand-overs between its pieces right — on one robot; how well that robot then does is not the step's
    work, and the next stage of the tools comes first.
11. **The AI place makes the model; code uses it** (brief 220). Whatever makes a neural network — its architecture,
    weights, datasets, training, fine-tuning, evaluation, conversion — belongs to the AI place (`core/ai`,
    `features/ai`; `docs/ai-place-plan.md`). The Code place is every other program of the robot: it is given a model
    through a generated, read-only interface (`robot_ai.py` / `robot_ai.h`) and never holds weights or their making.
    Before adding a feature, say which of the two it belongs to.

---

