# The PCB on KiCad: native boards, and opening the standard formats

Plan for brief 107, drafted 2026-11-14 at the owner's request ("Yes, draft the plan").
Nothing of it is built yet. It follows the ticket form of `docs/implementation-plan.md`
(what, files, dependencies, acceptance); A0 copies the tickets into that file's table when
work starts. Read `docs/pcb-core-capabilities.md` (the audit made for brief 105) first: this
plan builds on its findings and does not repeat them.

Update 2026-11-15, brief 108: actual native KiCad single-track Push & Shove,
Walkaround and Highlight are now integrated inside Robot Studio through the pinned
C++ PNS helper. This changes the interactive-routing baseline below; it does not
complete the format/import tickets. See `docs/verification/2026-11-15-native-pns.md`
and `docs/pcb-core-capabilities.md` for the supported host scope and evidence.

## 1. Where we stand

Measured in this worktree and on the KiCad 10.0.8 in `.tools/kicad`, 2026-11-14.

**On open-source engines already:** native DRC, ERC, schematic parity and every
fabrication file (KiCad 10.0.8 CLI); whole-board autorouting (Freerouting 2.5.0 through
KiCad's DSN/SES); writing native KiCad files (circuit-json-to-kicad, kicadts).

**Our own TypeScript:** the board model in the project (`Pcb` in `src/core/types.ts`: a
rectangle, placements, straight-segment tracks, through vias, NPTH; pads through-hole only,
circle / rect / oval) and the interactive editor (`src/renderer/src/features/board`,
34 files). 48 source files read the board model.

**Reading a board a person brings: nothing.** No code opens a `.kicad_pcb`, `.kicad_sch`,
Altium, Eagle or any other board.

**What the pinned KiCad 10.0.8 offers that we do not use yet:**

| Capability | How | Notes |
| --- | --- | --- |
| Convert other formats to KiCad | `kicad-cli pcb import --format auto\|altium\|eagle\|pads\|cadstar\|pcad\|fabmaster\|solidworks --report-format json` | Boards only. The CLI has no schematic import; EasyEDA is not in its list. |
| Bring older KiCad boards to the current format | `kicad-cli pcb upgrade` (and `sch upgrade`) | Run on a copy, never on the person's file. |
| Fill copper pours | `kicad-cli pcb drc --refill-zones --save-board` | KiCad's own zone filler, headless. |
| More production formats | `kicad-cli pcb export odb\|ipc2581\|ipcd356\|gencad\|stats …` | IPC-D-356 lists every pad with its net and absolute position: an independent check for an importer. |
| Official libraries | `share/kicad/footprints` (155 libraries, 194 MB), `symbols` (224, 235 MB), `3dmodels` (3.2 GB) | Thousands of standard footprints, SMT included. Licence to be read from the shipped files before adoption (KiCad's libraries are CC-BY-SA 4.0 with an exception for designs that use them). |
| The professional editor | `bin/pcbnew.exe` | Push-and-shove, differential pairs, length tuning, teardrops. It cannot be embedded in our window (audit, section "Why IPC does not embed the native KiCad router"). |

**KiCad's Python (`pcbnew`, SWIG):** deprecated since KiCad 9 in favour of the IPC API,
works in the pinned 10.0.8 (the router bridge uses it), and is reported removed from
KiCad 11 development builds. The IPC API of KiCad 10 needs a running KiCad window; it
cannot open or change a board file headless. So nothing new may depend on `pcbnew` Python.
Sources: [PCB Python bindings](https://dev-docs.kicad.org/en/apis-and-binding/pcbnew/),
[APIs and bindings](https://dev-docs.kicad.org/en/apis-and-binding),
[IPC API in CI](https://adamws.github.io/using-the-new-kicad-ipc-api-in-a-ci-environment).

**kicadts as a reader** (IMP0, `spikes/kicad-import`): it reads 26 of 40 boards, 61 of
246 schematic sheets and 51 of 223 symbol libraries. The rest stop on tokens of the KiCad
9/10 format. What it writes back is refused by KiCad until one quoting bug is patched, and 5
of the sheets it reads come back with different content. It is fine for what it does today,
writing new boards that KiCad then checks. It is not a lossless reader of files a person
brings. (A first look on 2026-11-14 also blamed it for changing flipped footprints. That
came from an unsound statistics comparison, and is withdrawn.)

## 2. The decision

**KiCad is the PCB core.** Its file format is our exchange format, and later perhaps our
stored format (PKG1). Its engines do every geometric job. Its libraries are our footprint
library. Its editor is the professional interactive tool, used beside our window.

What stays ours: the typed board model that commands, MCP, Undo and every view share
(principles 1 and 2). Also the view and the everyday edits (placement, properties, the
checked manual routing of brief 105), and what makes it a robot: boards in 3D, several
boards, nets across boards and agents.

Rules for every ticket below:

1. **Mirror, do not interpret.** The typed model takes KiCad's object model as it is: the
   same kinds of item, layer names, units (mm, degrees, +Y down, which is already our
   board's convention) and each item's KiCad `uuid` kept as its identity. A mapping is 1:1.
2. **Nothing is lost.** What the model does not type yet is kept verbatim, by `uuid`, and
   written back unchanged. An import never drops anything silently. Its report lists what
   was typed, what was kept verbatim and what could not be read.
3. **No geometry engine of ours where KiCad has one**: zone fill, DRC, connectivity,
   fabrication output. KiCad computes, we show.
4. **KiCad checks every file we write.** It must load it. Its saved form, compared as a set
   of items, and its IPC-D-356 pad list must equal the original's. (KiCad's `export stats`
   depends on the project file beside the board, so it is no oracle; IMP0.)
5. **Pinned to KiCad 10.0.8**, through `kicad-cli` and the file format only. The existing
   `pcbnew` router bridge stays as it is; no new use of it.

Rejected:
- Making `.kicad_pcb` the only stored source now: commands are pure TypeScript in
  `src/core`, and the parser lives in the server's sidecar. Revisit in PKG1, once the
  round trip is proven.
- Embedding KiCad's editor: impossible with KiCad 10 (audit).
- Writing our own push-and-shove router: it already exists, in KiCad.
- Using kicadts as the reader: it stops on 14 of 40 boards and 185 of 246 sheets, and loses
  content silently on 5 sheets (above).

## 3. Tickets, in order

### IMP0 — the reader (gate)

**Passed, 2026-11-15.** Decision: candidate (b), the generic lossless tree.
- It reads all 40 boards, 246 sheets, 15,468 footprints and 223 symbol libraries.
- It prints each back byte for byte.
- Written in a new layout, every one is kept by KiCad.
- Its pad view agrees with KiCad's IPC-D-356 on all 38,208 pads.
- It reads the 85 MB board in 1.3–2.8 s, using 1.1 GB of heap. So the importer runs in a worker
  with a raised heap limit, and the largest boards wait for a leaner node form.

- The same holds for two Altium and two Eagle open-hardware boards converted by `pcb import`
  (6,194 pads), once the Eagle conversions are given a layer mapping (IMP2).

Evidence and method: `spikes/kicad-import/README.md`.

Choose how a `.kicad_pcb` / `.kicad_sch` / `.kicad_mod` is read and written without loss.

- Candidates:
  - (a) kicadts with its gaps fixed upstream and pinned again;
  - (b) a generic lossless s-expression tree (every node kept, printed back as KiCad
    expects) with typed views on top for the items we model. A generic s-expression reader
    is a tokenizer, not an EDA core; the semantics stay KiCad's.
  - (c) for comparison only, a dump through `pcbnew` Python (10.0.8).
- Corpus: KiCad's 19 demos, the H1 native export, the same boards after `pcb upgrade`,
  and a few open-hardware Altium and Eagle boards converted by `pcb import`, with their
  licences recorded.
- Files: `spikes/kicad-import/` only.
- Acceptance:
  - every corpus board is read;
  - an unchanged write loads in KiCad with an equal saved form and an equal `export ipcd356`
    pad list (net, position within the export's resolution of 2.54 µm);
  - read time measured on the 85 MB board.
- Decision recorded in AGENTS.md section 2b.

### PCB1 — the board model mirrors KiCad's

Additive schema and normalizer changes; old projects and all 48 readers keep working
(the rectangle becomes one case of an outline).

- New in the model:
  - the board outline as a closed path with arcs;
  - pads of every KiCad kind (SMD, through-hole, NPTH, connector) and shape (round
    rectangle, trapezoid, custom), with their layers and mask / paste margins;
  - track arcs;
  - vias: through, blind, buried and micro, with their layer pair;
  - zones (outline, net, layers, priority, clearance, thermal relief, keepout), with the
    fill as a derived, stale-guarded cache;
  - net classes and rules;
  - text, graphics and dimensions on layers;
  - footprint fields and groups;
  - the verbatim store of rule 2.
- 2D and 3D views draw all of it. Editing in our window stays what it is: placement,
  properties, the routing of brief 105.
- Files: `src/core/types.ts` and its normalizer, `src/core/pcb*.ts`, `src/core/commands/pcb.ts`,
  `features/board/` drawing, `features/board/three/`.
- Depends: brief 105's work merged into `main` (it owns most of these files today,
  uncommitted in the main checkout).
- Acceptance: unit tests per kind of item; H1 unchanged (its tests and native acceptance
  pass); legacy projects open; both themes looked at in an isolated web sandbox.

### IMP1 — open a KiCad board and schematic

- `src/server/kicad/import/` (new):
  - finds the project files (`.kicad_pro`, `.kicad_pcb`, `.kicad_sch` hierarchy);
  - upgrades a copy if old, reads it with the IMP0 reader;
  - builds an import plan.
- `src/core/pcbImport/` (new, pure) maps that plan to project changes:
  - a **new board** (never replacing an existing one, brief 49);
  - every footprint becomes a part on it: its KiCad reference kept when free, else the
    next free designator, with the mapping in the report;
  - every distinct footprint becomes a module in the package's `library/`, from its pads,
    courtyard, fields and 3D model reference. It is never equated with a catalogue part
    without the person's or the agent's say;
  - pad nets become project nets;
  - copper and zones become typed items, the rest verbatim;
  - with a schematic: symbols, positions and sheets; without one, the nets come from the
    board's pads and the sheet is drawn by our layout.
- 3D models resolve against the installed KiCad libraries or the board's embedded files;
  the ones used are copied into `assets/models`, and missing ones are reported.
- Command `board.import`: preview first, then one undoable change.
- MCP: `import_pcb` (path; preview or apply) and the report.
- UI: "Open a board…" in the PCB place and the project menu, as a dialog with the preview
  (what was found, what is kept verbatim, what was lost) and Apply.
- **Lossless export**: "Export to KiCad" of an imported board writes its typed items and
  its verbatim store back.
- Acceptance:
  - all 19 demos import;
  - pad positions and nets equal KiCad's IPC-D-356 export;
  - import → export → KiCad gives an equal saved form and pad list;
  - Undo removes the whole import;
  - the import report names every item kept verbatim.

### IMP2 — open Altium, Eagle, PADS, CADSTAR, P-CAD, Fabmaster, SolidWorks PCB

- `kicad-cli pcb import --report-format json` on a copy, then IMP1's path.
- KiCad's own conversion report goes into ours, so whatever KiCad converted
  approximately is said.
- Boards only: KiCad 10's CLI cannot convert another tool's schematic, so the nets come
  from the board and the schematic is drawn by our layout. That is said in the dialog.
- **Eagle needs a layer mapping** (IMP0).
  - The CLI leaves the Eagle layers it cannot map as `UNDEFINED`, and then KiCad refuses to load its
    own result. On SparkFun's two boards that was 40 and 312 drawing items, and 2 copper zones.
  - The importer proposes a mapping from the Eagle file's layer table (XML), shown in the preview.
  - It writes the confirmed mapping into the converted file, and reports every item moved or left
    out.
- EasyEDA is not offered: it is not in the CLI's list.
- Gerber is not a design: if it is ever offered, it is a picture of the layers, never an
  editable board.
- Acceptance: the converted corpus boards from IMP0 open, with pad and net parity against
  KiCad's own conversion, the Eagle ones through a mapping the person or agent confirmed.

### LIB1 — KiCad's official libraries (this is what makes SMT design possible)

- An index of the installed footprint, symbol and 3D libraries, built once per KiCad
  version, searchable by name, package, pin count and tags.
- Nothing is copied until it is used; then the footprint becomes a module in the
  package's `library/` and its model goes to `assets/models`, so the package stays
  self-contained (brief 90).
- MCP: search and place a standard footprint.
- UI: the Add dialog's Part kind gains these footprints.
- Licence read from the shipped files and recorded in `third_party/` before adoption.
- Files: `src/server/kicad/library/` (new), `features/add/`.
- Depends: IMP0 (to read `.kicad_mod`) and PCB1 (to hold SMT pads).

### ZONE1 — copper pours

- Zones made by command, MCP and the PCB place.
- Filled by KiCad (`pcb drc --refill-zones --save-board` on a snapshot). The fill comes
  back as the derived cache of PCB1, shown in 2D/3D and marked stale after any edit until
  filled again.
- Acceptance: H1 gets a ground pour on the bottom; native DRC is clean; the Gerbers carry
  it.
- Depends: PCB1, IMP1's lossless export.

### KRT1 — "Open in KiCad": the professional editor, beside our window

- On the person's request only, write the board as a native project (IMP1's lossless
  export) and open it in the pinned `pcbnew.exe`. When KiCad saves, show what changed,
  item by item by `uuid` (footprints moved, tracks and vias added or removed, zones,
  rules), and apply it as one undoable command.
- If the studio changed the same items meanwhile, show both and let the person choose;
  never lose either silently.
- This gives push-and-shove, differential pairs, length tuning and teardrops: KiCad's own
  tools, honestly outside our window.
- Agents keep working through MCP.
- Tests edit disposable copies by file and never open a window (brief 46).
- Depends: IMP1.

### PKG1 — store each board as a real `.kicad_pcb` (owner's decision)

- `electrical/pcb/<board>/board.kicad_pcb` in the package, written from the model and its
  verbatim store, and read back by IMP1's importer. The person, or any EDA tool, can then
  open the board straight from the project folder (briefs 90–91: nothing exotic).
- Only after IMP1's round trip is lossless on the whole corpus.

## 4. Coordination

- **Brief 105 is in progress in the main checkout, uncommitted.** It owns
  `core/commands/pcb.ts`, `pcbView`, `BoardService`, `BoardView`, `BoardSheet`, the routing
  hooks, `mcp/pcbTools.ts` and the EDA interface. IMP0 touches none of them. PCB1 and
  everything after it wait until that work is in `main`; this worktree then rebases.
- Shared files (`types.ts`, the normalizer, `core/package/pack.ts`, `http.ts`, MCP
  registration) change by the integration procedure of `docs/implementation-plan.md`.
- New pinned tools or libraries go into `eda/` as one set, or are located like KiCad;
  the A0 role owns them.

## 5. Risks

- **A fresh install has no KiCad.** Today it lives in `.tools/kicad` on this machine.
  Without it, import, checks and fabrication say so (principle 5). Whether the installer
  brings KiCad is the owner's call (question 2).
- **KiCad 11** removes `pcbnew` Python; the IPC API may run headless there. The pin stays at
  10.0.8 until an upgrade passes the IMP0 corpus.
- **KiCad's converters are not perfect** (Altium polygons and rules, for instance): the
  report must carry their warnings, and the parity checks run on every corpus board.
- **Very large boards** (85 MB): read time and drawing speed are measured in IMP0 and
  PCB1, and limits are said, not hidden.
- **Licences**: KiCad and Freerouting are GPL-3 and run as separate processes, never
  linked; the libraries are CC-BY-SA 4.0 with their exception, to be recorded.

## 6. Questions for the owner

1. PKG1: should a board be stored in the package as a real `.kicad_pcb`?
2. Should the Robot Studio installer bring KiCad 10.0.8 with it, or ask the person to
   install it?
3. Beyond KiCad, which formats matter most first: Altium, Eagle, or another?
