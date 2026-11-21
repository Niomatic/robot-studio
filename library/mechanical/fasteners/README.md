# Fasteners (`robotstudio.fasteners`)

Screws, set screws, nuts, washers, retaining rings and pins by their standard and size
(AGENTS.md brief 148, roadmap item 20). A fastener is one **row** of a **family** — per
thread size, shaft, bore or pin diameter the dimensions its standard gives — and, for a
screw or a pin, one of the standard's **nominal lengths**. The app makes the part from the
row (`src/core/library/fasteners.ts`): 1,607 fasteners from 393 rows, in 46 kB. Its id says
what it is: `fastener.screw.shcs-m3x10`, `fastener.screw.bhcs-m4x8`,
`fastener.screw.fhcs-m4x10`, `fastener.screw.hex-m8x25`, `fastener.setscrew.cup-m4x6`,
`fastener.nut.hex-m3`, `fastener.nut.lock-m5`, `fastener.washer.m3`,
`fastener.washer.large-m5`, `fastener.ring.ext-20`, `fastener.ring.int-47`,
`fastener.pin.dowel-6x30`.

| File | Families |
| --- | --- |
| `screws.json` | Socket head cap ISO 4762 · button head ISO 7380-1 · countersunk ISO 10642 · hex head ISO 4017 — and `threads`: coarse pitch and the clearance holes of ISO 273 for M1.6 … M24 |
| `setscrews.json` | Socket set screws: flat point ISO 4026, cone point ISO 4027, cup point ISO 4029 |
| `nuts.json` | Hex nut ISO 4032 · thin nut ISO 4035 |
| `locknuts.json` | Prevailing-torque nuts with a nylon insert: ISO 7040, and the thin ISO 10511 |
| `washers.json` | Plain washers: normal series ISO 7089, large series ISO 7093-1 |
| `washers-small.json` | Plain washers, small series ISO 7092 |
| `rings.json` | Retaining rings for shafts DIN 471 and for bores DIN 472, 3 to 300 mm |
| `pins.json` | Hardened dowel pins ISO 8734 · parallel pins ISO 2338, Ø1 to Ø20 |

Threads are the first and second choice of ISO 261 from M1.6 to M24 (M1.6, M2, M2.5, M3,
M3.5, M4, M5, M6, M8, M10, M12, M14, M16, M18, M20, M22, M24) — each family in the sizes
its standard has.

The Part editor and `list_hole_presets` share the clearance diameters in this package.
M12, M14 and M16 use the medium and coarse values from section 2 of
[ISO 273:1979](https://www.iso.org/standard/4183.html).
The cutting-tap drills follow Tables 1 and 2 of [ISO 2306](https://www.iso.org/standard/7135.html).
Socket cap recesses use series 1 of [DIN 974-1](https://www.dinmedia.de/en/standard/din-974-1/103701730)
with the recommended flush depth for an ISO 4762 head without a washer.
The 90° recess for an ISO 10642 screw follows form F, Table 3 of
[DIN 74](https://www.dinmedia.de/de/norm/din-74/312308391).

## A family

| Field | What it says |
| --- | --- |
| `id` | Unique among all families: `iso4762`, `din471`. |
| `type` | What it is drawn and measured as: `socket-cap`, `button`, `countersunk`, `hex-head`, `set-screw`, `hex-nut`, `lock-nut`, `washer`, `ring-external`, `ring-internal`, `pin`. |
| `kind`, `code` | A part's id: `fastener.<kind>.<code>-<size>` — `screw` + `shcs` → `fastener.screw.shcs-m3x10`. The plain washer has no code: `fastener.washer.m3`. |
| `noun`, `subcategory`, `summary`, `tags` | How a part is named, grouped, described and found. |
| `standard`, `also` | Its standard, and the standards it is also asked for by (the DIN number it replaced): `ISO 4762`, `DIN 912`. A search by either finds it. |
| `words` | What people type for it: `shcs`, `nyloc`, `circlip`, `dowel pin`. The longest phrase a search contains decides the family. |
| `point` | A set screw's point: `flat`, `cone`, `cup`. |
| `specs` | What every part of the family says of itself beside its sizes (`tolerance`: `m6`). |
| `lengths` | The nominal lengths of the standard. A row is made in those from its `lmin` to its `lmax`. |
| `popular` | The sizes the catalogue shows before anything is searched. |
| `source` | Where the rows were read: title, address, licence, and which column came from where. |
| `columns`, `rows` | The table: `"M3": [5.5, 5.68, 3, 2.5, 1.3, 18, 5, 30]`. A row's key is a thread (`M3`) or a diameter in mm (`20`). |

Columns, by the letters the standards print (mm; `W` in grams) — a letter means what its
standard means by it:

| Type | Needs | May have |
| --- | --- | --- |
| `socket-cap`, `button`, `countersunk` | `dk` head diameter (countersunk: theoretical, at the surface) · `k` head height · `s` hexagon socket, the key · `lmin`, `lmax` | `dkk` knurled head · `dl` flat on a button head · `t` socket depth · `b` thread length of a screw longer than it |
| `hex-head` | `k` · `s` across flats · `lmin`, `lmax` | `b` |
| `set-screw` | `s` socket · `lmin`, `lmax` | `t` |
| `hex-nut` | `m` height · `s` across flats | |
| `lock-nut` | `h` total height · `s` | `m` least height of the thread |
| `washer` | `d1` hole · `d2` outside · `h` thickness, nominal | `hmax` |
| `ring-external`, `ring-internal` | `s` thickness · `b` beam width · `d2` groove diameter | `d3` free diameter · `a` lug height · `d5` lug holes · `m` groove width · `t` groove depth · `n` distance from the end · `d4` fitting space · `W` mass |
| `pin` | `lmin`, `lmax` | `c` chamfer |

`threads` (once, in `screws.json`): `"M3": [0.5, 3.2, 3.4, 3.6]` — coarse pitch, then the
fine, medium and coarse clearance hole of ISO 273. A screw's `clearance_hole_mm` is the
medium one; its `tap_drill_mm` is the app's own (ISO 2306, `src/core/drawing/thread.ts`).

**What a part is.** A screw's origin is at its seat — under the head; for a countersunk
screw the top of its head, flush with the surface; for a set screw its socket end — and
its thread runs along −Z; its port is `shank`. A thread is modelled at its nominal
diameter. A head is drawn inside the envelope its standard gives it (`dk` × `k`); the
socket is a round hole as wide as the hexagon's corners. A retaining ring is drawn as a
closed ring as wide as its beam, sitting in its groove: without that groove in the shaft
or bore it clashes with it, which is the point. Masses are worked out from the size in
steel — except a retaining ring's, which its table gives.

**To add a family or a size:** it is data. Add the family to
`scripts/library/import-fastener-tables.mjs` (or the rows to the table it reads), give the
third reading in `scripts/library/read-fastener-standards.py` where the standard can be read
(it writes `fastener-standards.json`), run the converter and `npm test`. A new *type* of fastener is a word in `FASTENER_TYPES`
and a case in `shape` and `specsOf` (`src/core/library/fastenerData.ts`, `fasteners.ts`).

```bash
python scripts/library/read-fastener-standards.py "<folder with the standards' PDFs>"
```

```bash
node scripts/library/import-fastener-tables.mjs "<bd_warehouse>/src/bd_warehouse/data" "<FreeCAD_FastenersWB>/FsData"
```

## What was read from where

The tables are **converted by script from two open transcriptions** of the standards, and
every cell both hold is compared:

- **bd_warehouse** (Apache-2.0, <https://github.com/gumyr/bd_warehouse>, commit
  `f28e0e9` of 2026-10-15): `src/bd_warehouse/data/*.csv`.
- **FreeCAD Fasteners Workbench** (LGPL-2.1, <https://github.com/shaise/FreeCAD_FastenersWB>,
  commit `e85214c` of 2026-08-04): `FsData/*.csv`.

The two are not independent — they share mistakes (both give ISO 4762 M20 the length
range of M10) — so a **third reading decides**: the tables of the standards themselves,
kept in `scripts/library/fastener-standards.json` with the document, page and method of
each. A cell that reading gives is the one the library has; where a transcription lacks it
or differs, the standard's is taken. `CROSSCHECK.md` (written by the converter) lists every
such cell: 81 corrected, 23 filled in, and the 44 cells in which the two transcriptions
differ from each other. The tests hold the library to all 2,094 cells of the third reading.

| Family | Converted from | Third reading |
| --- | --- | --- |
| ISO 4762 | bd_warehouse (k, s, t, knurled head `dkk`); workbench (plain head `dk`, `b`) | IS 2269:2006 = ISO 4762:2004, and the ISO 4762:1997 sample — page image: every length range and the nominal lengths; the dimensions of six sizes |
| ISO 7380-1 | bd_warehouse; workbench (`b`) | ISO 7380-1:2011 — text layer, every cell |
| ISO 10642 | workbench (head, `t`, `b`); bd_warehouse (socket, lengths — its head is DIN 7991's) | ISO 10642:2004 — text layer, every cell |
| ISO 4017 | workbench (`k`); bd_warehouse (`s`, lengths) | IS 1364-2:2002 = ISO 4017:1999 — page image; M3.5 not read |
| ISO 4026 / 4027 / 4029 | bd_warehouse's table of ISO 4026, which the workbench gives all three | IS 6094-1 / -2 / -4:2006 = ISO 4026 / 4027 / 4029:2003 — page image: every length range, the nominal lengths, the socket |
| ISO 4032, ISO 4035 | bd_warehouse | IS 1364-3:2002, IS 1364-4:2003 = ISO 4032 / 4035:1999 — page image, eleven sizes |
| ISO 7040, ISO 10511 | workbench | ISO 7040:1997, ISO 10511:2012 — text layer, every cell |
| ISO 7089, ISO 7093-1 | bd_warehouse (`d1`, `d2`, `hmax`); workbench (`h`) | ISO 7089:2000, ISO 7093-1:2000 — text layer, every cell |
| ISO 7092 | workbench | ISO 7092:2000 — text layer, every cell |
| DIN 471, DIN 472 | bd_warehouse | The Seeger-Orbis catalogue's DIN 471 / DIN 472 data charts — text layer, sizes 3 … 152 (shafts) and 8 … 150 (bores); every cell MÄDLER's catalogue lists agrees with it. **Not the DIN text itself.** |
| ISO 8734, ISO 2338 | workbench | IS 6689:2003, IS 2393:2010 = ISO 8734 / 2338:1997 — page image: chamfer and every length range |

"Text layer" was read by script from the PDF named (the ISO samples on iTeh's server);
"page image" by eye from the scan of an Indian Standard that adopts the ISO text unchanged
(Public.Resource.Org) — the length ranges are stepped lines there, read by the rows they
enclose. The Indian adoptions and ISO samples are of the editions named; newer editions
exist for some (ISO 4017:2022, ISO 10642:2019) and were not read.

**What the third reading does not cover is a transcription's alone:** ISO 4762 head and
socket dimensions of eight sizes (the two transcriptions agree on them); ISO 4017 M3.5;
ISO 4032 / 4035 M1.6, M2.5, M3.5, M14, M18, M22; rings above 150 mm; the nominal lengths of
ISO 8734; the coarse pitch in the thread table. Its clearance hole series were checked
against the ISO 273 table in [SIST EN 20273](https://cdn.standards.iteh.ai/samples/8249/1499a931691544b1935937354a5b8a41/SIST-EN-20273-1996.pdf).

## Not in the library

- **Property classes and materials.** A part is the size: 8.8, 12.9 or A2-70, zinc or
  black, is what is bought. Nothing checks a screw's strength or a preload.
- **Fine threads**, inch sizes, threads below M1.6 and above M24, left-hand threads.
- **The point of a set screw** in its exact form: flat, cone and cup share their rows; a
  cone is drawn as a taper over the last half diameter. Dog point (ISO 4028) is not held.
- **Other heads and drives**: pan, cheese and raised heads, Torx and cross recess (ISO
  14579 …, ISO 7045 …), low socket heads (DIN 7984, DIN 6912), flanged screws and nuts,
  shoulder screws, self-tapping and wood screws.
- **Other nuts and washers**: all-metal lock nuts (ISO 7042), square, cap and wing nuts,
  heat-set inserts and T-nuts; spring, serrated and Nord-Lock washers.
- **Other rings and pins**: E-clips (DIN 6799), snap rings for bearings, spring and
  grooved pins, taper pins, split pins, keys.
- **Standoffs**: no standard table holds them; the catalogue's M3 standoffs stay written
  by hand (`src/core/catalog/hardware.ts`).
- **Tolerances**: a part is drawn at the size its table gives (a head at its largest, a
  washer at its nominal thickness), not as a range.
- Exact geometry: no thread form, no hexagon in the socket, no chamfers or radii, no lugs
  or gap on a retaining ring.

## Licences

The dimensions are those of the standards. The files of this folder are converted from
bd_warehouse (Apache-2.0) and the FreeCAD Fasteners Workbench (LGPL-2.1); each family's
`source` says what it took from which, and `locknuts.json`, `washers-small.json` and
`pins.json` rest on the workbench alone. Notices: `third_party/bd_warehouse/` and
`third_party/freecad-fasteners-workbench/`. The package is data beside the app — a folder
of JSON that can be replaced or taken out — which is how an LGPL work is to be shipped;
whether it stays built into the app's bundle when the app is distributed is the owner's
decision (AGENTS.md, open point of brief 148).
