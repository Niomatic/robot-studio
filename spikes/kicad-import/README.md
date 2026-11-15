# IMP0: a lossless reader for KiCad's files

Date: 2026-11-15. Ticket IMP0 of `docs/pcb-kicad-plan.md` (brief 107). Scope: this folder only;
nothing in the app, its packages or any project was changed. Every KiCad run works on a copy in a
scratch folder.

**Decision: read and write KiCad's files with the generic lossless tree (`sexpr.mjs`, candidate b),
and build the typed views of the importer on top of it. KiCad itself is the judge of every file
written.** kicadts stays where it is (it writes the new boards of the native export, which KiCad then
checks), but it is not the reader of files a person brings. KiCad's Python is not a reader either
(deprecated, and see the result below).

## Candidates

| | What it is |
| --- | --- |
| (a) kicadts 0.0.53 | The pinned typed parser in `eda/` (MIT). A class per token; an unknown token stops it. |
| (b) the lossless tree, `sexpr.mjs` | About 100 lines: tokens and lists, nothing of KiCad's meaning. Every node keeps the text around it, so an unchanged tree prints back byte for byte and an edit changes only the characters it touches. `format()` writes a tree in a fresh layout of our own, which is what new nodes are written in. The meaning stays KiCad's: `board.mjs` is a typed view (footprints and their pads on the board), checked against KiCad's own answer. |
| (c) `pcbnew` Python (SWIG) | KiCad itself, through the bundled `python.exe`. For comparison only: deprecated since KiCad 9 and reported removed from KiCad 11 development builds. It reads no schematic. |

## Corpus

Everything that ships with the pinned KiCad 10.0.8 (`.tools/kicad`), and the H1 native package:

| Kind | Files | Size | |
| --- | --- | --- | --- |
| Boards | 40 | 368 MB | KiCad's 19 demo boards, formats 20241030 to 20260206 (KiCad 8 to 10), 85 KB to 85 MB, and H1's `robot.kicad_pcb`. The second 20 are KiCad 10's own saved form of the first 20. 19,104 pads in each half. |
| Schematic sheets | 246 | 93 MB | The 115 demo sheets and H1's 8, plus their saved forms. |
| Footprints | 15,468 | 158 MB | All of KiCad's 155 official footprint libraries. |
| Symbol libraries | 223 | 234 MB | All of KiCad's official symbol libraries. |

And four boards from other tools, converted by `kicad-cli pcb import` (downloaded on 2026-11-15
with the owner's approval; kept in a scratch folder, not in this repository). Their sources, commits,
git blob hashes and licences are in `evidence/converted-sources.json`:

| Board | Format | Licence | Footprints / tracks / vias / zones |
| --- | --- | --- | --- |
| Sinara Thermostat EEM fan board | Altium, 1.6 MB | CERN-OHL-W-2.0 | 15 / 0 / 0 / 0 |
| Sinara Thermostat EEM: STM32F4, Ethernet, four TEC drivers, 4 copper layers | Altium, 13.7 MB | CERN-OHL-W-2.0 | 1,015 / 9,582 / 1,236 / 146 |
| SparkFun Qwiic Motor Driver (DC motors) | Eagle, 254 KB | CC BY-SA 4.0 | 62 / 204 / 19 / 3 |
| SparkFun ProDriver TC78H670FTG (steppers), 4 copper layers | Eagle, 943 KB | CC BY-SA 4.0 | 139 / 218 / 72 / 38 |

## The oracle: KiCad decides

A written file is kept if KiCad loads it and its saved form equals KiCad's saved form of the file
that was read (`pcb|sch|fp|sym upgrade --force` on copies). Four things about KiCad had to be
measured first (`corpus.mjs`):

- **KiCad's save is not stable.** Saving the same file twice gives a different text for 15 of 20
  boards and 22 of 123 sheets. For the boards it is the order of the items. Saved forms are
  therefore compared as the same items, each in KiCad's own text, in any order.
- **A first save is not always where KiCad settles.** Compared that way, one board (Jetson) and
  those 22 sheets still change one item on the second save; everything else is equal. So the
  reference is KiCad's save of the very file read: for an original its first save, for a saved form
  its second.
- **KiCad invents a uuid for an item that has none**, anew at every load (our own generated H1
  board). Such uuids are not content and are ignored.
- **`pcb export stats` depends on the project beside the board.** The same board gave a different
  back-footprint area when its `.kicad_pro` sat next to it. The first look at kicadts compared a
  board in KiCad's demo folder with a copy elsewhere, and wrongly concluded that kicadts changes
  flipped footprints. Statistics are not used as an oracle any more.

Pads are checked against KiCad's IPC-D-356 export. That export uses the board's `aux_axis_origin`
and units of 0.0001 inch, so a pad matches when its net, reference and pin agree and it lies within
half a unit (1.27 µm). IPC-D-356 writes nets in capitals, cuts them to 14 characters (longer ones
through aliases) and writes `?` for a space.

**Negative controls** (`controls.mjs`) show the oracle is not blind:

- Moving one pad of H1 by 0.001 mm through the tree changes exactly the characters `4` → `39`.
  KiCad loads the result, and the comparison reports the difference.
- The same holds for a wire end in a schematic (`185.42` → `185.421`).

## Results

| | (b) lossless tree | (a) kicadts 0.0.53 |
| --- | --- | --- |
| Boards read | **40 / 40** | 26 / 40. Stops on `tenting`, `thermal_bridge_width`, `component_classes`, a `net` on a `gr_rect`, a `dimension` in a footprint, a `gr_rect` without a layer. Neither large board is read. |
| Board printed back unchanged = the file read, byte for byte | **40 / 40** | — |
| Board written in a new layout, KiCad keeps it | **40 / 40** | As written, 1 of 26 (`generator_version` unquoted). With that quoting fixed, 24 of 26; RoyalBlue54L-Feather fails to load on `checksum`. |
| Pads where KiCad puts them (IPC-D-356) | **38,208 / 38,208**, worst 1.27 µm | — |
| Schematic sheets read | **246 / 246** | 61 / 246. Stops on hierarchical labels, buses, bus aliases, tables, `margins`, `bezier`, `show_name` and more. It reads fewer of KiCad 10's own saved sheets (25) than of the originals (36). |
| Sheet printed back unchanged, byte for byte | **246 / 246** | — |
| Sheet written in a new layout, KiCad keeps it | **246 / 246** | 56 of the 61 it reads. **The other 5 load in KiCad with different content**: a silent loss. |
| Footprints read / printed back byte for byte | **15,468 / 15,468** | 15,451 read |
| Footprints KiCad keeps (10 libraries, 2,393 files) | **2,393 / 2,393** | As written 278; quoting fixed 2,323 (RF_Module's library fails to load) |
| Symbol libraries read / printed back byte for byte | **223 / 223** | 51 / 223 (169 stop on `extends`) |
| Symbol libraries KiCad keeps (10 checked) | **10 / 10** | 2 / 10 |
| Read time, the 85 MB Jetson baseboard | **1.3–2.8 s** (printed back in 1.3 s) | cannot read it |
| Memory for that board's tree | 1.1 GB of heap, 13 times the file: a limit (below) | — |
| Read time, all 368 MB of boards | 9.3 s | — |
| Read time, all footprints / all symbol libraries | **1.0 s / 2.2 s** | 11.9 s / 14.7 s (and reads 51 of 223) |

### Boards from Altium and Eagle

`kicad-cli pcb import` converted all four in 0.3–1.4 s, with no error in its report. It printed two
messages, both for the Altium fan board: two routing rules that apply to a net class the board does
not define were not carried over.

**KiCad cannot load its own conversions of the two Eagle boards.** It refuses them with "items were
found on undefined layers". The CLI maps Eagle's layers by itself, and the items it cannot place are
put on `UNDEFINED`:

- Motor driver: 40 items, all drawing (16 footprint arcs, 4 lines, 10 dimensions).
- Stepper driver: 312 items (250 footprint polygons, 16 arcs, a text, 7 lines, 18 dimensions) and
  2 copper zones without a net.

KiCad's window asks for a mapping at this point; its command line has no way to give one.
`mend.mjs` is what an importer must do instead: it moves those items to a user layer (`User.1`),
takes out the two zones (a zone must lie on copper), and lists every one
(`evidence/converted-mend.json`). It changes only those nodes. After that, both Eagle boards load
and save stably.

On the four converted boards (each also in its KiCad saved form; the two Eagle boards as mended):

| | (b) lossless tree | (a) kicadts 0.0.53 |
| --- | --- | --- |
| Read | **8 / 8** | 4 / 8: both Altium conversions stop (`padstack`, `tenting`) |
| Printed back byte for byte | **8 / 8** | — |
| Written in a new layout, KiCad keeps it | **8 / 8** | 2 / 8 (the motor driver, with the quoting fixed) |
| Pads where KiCad puts them (IPC-D-356) | **6,194 / 6,194**, worst 1.27 µm | — |

**(c) `pcbnew` Python** (`pcbnew_read.py`, each board in its own process, 240 s allowed;
`evidence/pcbnew.json`). It read 18 of the 20 original boards: the Jetson board in 5.1 s, the 70 MB
VME board in 16.2 s, the small ones in 13–300 ms. On two it never answered: RoyalBlue54L-Feather and
tinytapeout-demo, which `kicad-cli` loads without trouble. Run as one process over the folder, it
stopped answering altogether. Being KiCad, it is right about every board it reads. It is also
deprecated, slower, and reads no schematic, so it is not the reader. It remains the router bridge's
tool for what that bridge already does.

## What it means for the importer (IMP1)

- The importer reads with `sexpr.mjs` and interprets through typed views like `board.mjs`. Each view
  is checked against a KiCad export that answers the same question: IPC-D-356 for pads and nets,
  `pos` for placements, DRC for rules. The pad view needed no rule for the bottom side, because a
  footprint's pads are stored already flipped. It did need the drill origin for the comparison.
- What has no typed view yet stays in the tree, so it is written back as it was read (rule 2 of the
  plan).
- An edit writes only the node it changes. That is what makes the "Open in KiCad" round trip (KRT1)
  and boards stored as `.kicad_pcb` in the package (PKG1) give small, readable diffs.
- KiCad's save order is not stable. A board written by KiCad and read again must therefore be
  matched to the model by uuid, never by position in the file.
- A board without uuids (our own native export today) gets new ones at every KiCad load. The native
  export should write uuids, so that a board keeps its identity through KiCad.
- **An Eagle board needs a layer mapping** (IMP2). The importer reads the Eagle file's own layer
  table, which is plain XML, and proposes where each unmapped layer goes; for example tDocu and
  bDocu to the fabrication layers, Measures to drawings. The person or the agent confirms the
  mapping in the import preview. It is written into the converted file before KiCad checks it.
  Nothing is placed on `UNDEFINED` or dropped without the report saying so.
- **Memory is the limit.** The tree of the 85 MB board takes 1.1 GB of heap. The importer runs in a
  worker thread with a raised heap limit, and the tree gets a leaner node form before the largest
  boards are promised. Boards of a robot are usually far smaller: H1's is 80 KB.

## Files

| File | What it does |
| --- | --- |
| `sexpr.mjs` | Candidate (b): `parse`, `print` (exact), `format` (new layout), readers and builders |
| `board.mjs` | The typed pad view: footprints, their pads on the board, the drill origin |
| `ipcd356.mjs` | KiCad's IPC-D-356 read back, and the pad comparison |
| `kicad.mjs` | What is asked of `kicad-cli`: its saved form, IPC-D-356, statistics, DRC |
| `corpus.mjs` | Builds the corpus and KiCad's saved forms, and measures their stability |
| `compare.mjs` | Candidates (a) and (b) against KiCad: `pcb`, `sch`, `fp`, `sym` |
| `pads.mjs` | The pad view against IPC-D-356 on every board |
| `mend.mjs` | Gives the items an Eagle conversion left on `UNDEFINED` a layer, and reports them |
| `controls.mjs` | The negative controls |
| `timing.mjs` | Total read time over a library folder |
| `pcbnew_read.py` | Candidate (c): KiCad's Python reads each board |
| `roundtrip.mjs` | The first look of 2026-11-14 (superseded; its statistics oracle was unsound) |
| `evidence/` | The results as JSON, local paths replaced by `<scratch>` |

```
node corpus.mjs  <kicad-cli> <scratch> demo=<kicad>/share/kicad/demos h1=<H1 package folder>
kicad-cli pcb import --format altium|eagle --report-format json --report-file <r.json> -o <out.kicad_pcb> <file>
node mend.mjs    <converted.kicad_pcb> <mended.kicad_pcb>
node corpus.mjs  <kicad-cli> <scratch2> import=<folder of converted boards>
node compare.mjs pcb|sch <eda/node_modules/kicadts> <kicad-cli> <scratch>
node compare.mjs fp|sym  <eda/node_modules/kicadts> <kicad-cli> <scratch> <kicad>/share/kicad/footprints|symbols
node pads.mjs     <kicad-cli> <scratch>
node controls.mjs <kicad-cli> <scratch>
<kicad>/bin/python.exe -I pcbnew_read.py <board or folder>
```

Environment: Windows 11 x64, Node 22.14.0, KiCad 10.0.8 (portable, `.tools/kicad`), kicadts 0.0.53.
Boards of 70–85 MB need `node --max-old-space-size=8192`.
