# The standard library

What ships with Robot Studio as *standards* rather than as single catalogue parts
(AGENTS.md briefs 134, 148). One folder per side of a robot:

- `electrical/` — board components for schematic and PCB design: resistors, capacitors
  and inductors.
- `mechanical/bearings/` — rolling bearings by their designation: 2,460 of them from
  1,418 rows (`mechanical/bearings/README.md`).
- `mechanical/fasteners/` — screws, set screws, nuts, washers, retaining rings and pins
  by their standard and size: 1,607 of them from 393 rows
  (`mechanical/fasteners/README.md`).

Nothing in this folder is code. The app reads it (`src/core/library`) and makes a part
from data — a board component from one *choice* of package, value and rating, a bearing
from one *row* of its series, a fastener from one row of its standard's table and one of
its nominal lengths — so there is no list of ten thousand parts anywhere. A part's id
says what it is: `std.r.0603.10k.1pct`, `std.c.tant-b.10u.16v`, `bearing.ball.6204-2rs`,
`bearing.cylindrical.nu205`, `fastener.screw.shcs-m3x10`, `fastener.ring.ext-20`.

## Libraries are packages

Each library is a **package**: a folder with a manifest, `library.json`, that names its
files and what each holds. `index.json` lists the packages of this folder. The app is
built with these packages inside (`src/core/library/builtin.ts` imports the files the
manifests name — a test holds the two together), and reads them through the same code as
a package that is fetched from an address.

```
library/
  index.json                          the packages offered here
  electrical/library.json             robotstudio.passives
  mechanical/bearings/library.json    robotstudio.bearings
  mechanical/fasteners/library.json   robotstudio.fasteners
```

`library.json`:

| Field | What it says |
| --- | --- |
| `format`, `formatVersion` | `"robot-studio-library"`, `1`. |
| `id` | Lowercase letters, digits, `.`, `-`, `_` — unique: `robotstudio.bearings`. |
| `name`, `description`, `license`, `homepage` | For the person who decides to add it. |
| `version` | Three numbers. A source offers an update when its version is higher. |
| `kind` | `"mechanical"` or `"electrical"`. |
| `files` | Each `{ "path", "holds" }` — a path beside the manifest (no `..`, no address). |

What a file `holds`:

| `holds` | The file | Read by |
| --- | --- | --- |
| `bearings` | `{ "series": [ … ] }` — tables of bearings | `core/library/bearingData.ts` |
| `fasteners` | `{ "threads": { … }, "families": [ … ] }` — tables of fasteners, and what their thread sizes need to be known by | `core/library/fastenerData.ts` |
| `electrical-family` | One family of board components: kinds and packages | `core/library/assemble.ts` |
| `footprints` | One library of land patterns | the same |
| `modules` | `{ "modules": [ … ] }` — parts listed one by one, as module definitions | the module gate (`normalizeModule`) |

`index.json` is `{ "format": "robot-studio-library-index", "formatVersion": 1, "name",
"packages": [ { id, name, version, kind, description, "manifest": "<path beside the index>" } ] }`.

**Publishing.** Put this folder — or any folder laid out the same way — where it can be
read over https: a static site, a bucket, a public GitHub repository. Its address is a
*source*. In the app, project menu → Libraries → paste the address of the `index.json`,
of the folder, or of the GitHub repository (it is read from raw.githubusercontent.com):
the packages appear with **Add**. A package the app already ships is shown as built in;
a higher `version` than the one installed is offered as an update.

**What a package may be.** Data only. An added package is fetched (at most 8 MB a file,
32 MB a package), checked for its form, then put in effect and checked for *every part it
makes* — each goes through the gate every module from outside goes through — and only
then kept (in the data folder, `library/packages/<id>.json`). It can add series of
bearings and families of fasteners of the types the app draws, kinds and packages to the
three electrical families, and parts listed one by one. It cannot replace a part or a package of the app's
own: what is already there under an id stays. A new *type* of part (a generator the app
does not have) needs the app.

## `electrical/families/*.json`

One file per family. A family has **technologies** (thick-film chip, axial metal film;
ceramic chip, tantalum chip, aluminium can …) and each technology its **packages**.

| Field | What it says |
| --- | --- |
| `quantity` | The value a part has: its unit, and the key and scale it is listed under in a part's specs. |
| technology `mount`, `polarized`, `polarity` | Surface-mount or through-hole; whether pin 1 is +, and how the body shows it. |
| technology `symbol`, `picture`, `color` | Its schematic symbol, and what its picture and 3D body are drawn as. |
| technology `tolerances`, `voltages`, `dielectrics` | What a part is asked for in; the first is what it gets when nothing is said. |
| technology `values` | Range and the IEC 60063 series a value must be in (by tolerance, or by dielectric). |
| technology `ratings`, `sources` | The datasheets the figures were read from. |
| technology `bodyNote` | What of the drawn body is typical rather than exact. |
| package `footprint` | `Library:Name` in KiCad's footprint libraries. |
| package `body` | Its dimensions in millimetres: what the 3D body and the picture are drawn from. |
| package `ratings` | Power and working voltage — only where every general-purpose part of that size carries them. |

To add a package: add it to its technology with the KiCad footprint it uses, run the
converter below, run `npm test`. To add a technology or a family the same, plus a body
shape if none of the existing ones fits (`src/core/library/body.ts`, `picture.ts`).

## `electrical/footprints/*.json`

The land patterns, **converted from KiCad's official footprint libraries** — never drawn
by hand. One file per KiCad library; only the footprints the families name are taken.

```bash
node scripts/library/import-kicad-footprints.mjs "<KiCad>/share/kicad/footprints"
```

Each footprint keeps its pads (size, shape, corner ratio, drill — `0` is a surface-mount
land), its courtyard, its silkscreen as outlines, the extent of its fabrication outline,
the 3D model KiCad ships for it (by name; the model itself is not copied) and the SHA-256
of the file it came from. Millimetres, +Y up, origin at the middle of the two pads (a
through-hole footprint of KiCad has its origin on pad 1: `origin` says where ours lies in
KiCad's frame).

Converted from KiCad 10.0.8. Licence: CC-BY-SA 4.0 with the KiCad libraries exception —
see `third_party/kicad-footprints/`.

## What was read from where

| What | Source |
| --- | --- |
| Values | IEC 60063 (E6, E12, E24; E96 by its formula). |
| Land patterns, courtyards, silkscreen | KiCad footprint libraries 10.0.8 (IPC-7351 nominal for chips). |
| Chip resistors: size, power at 70 °C, working voltage | Yageo RC_L V.14; cross-checked with Vishay D/CRCW e3. |
| Axial resistors: power, working voltage | Yageo MFR, matched to the DIN body sizes by dimensions. |
| Ceramic chip capacitors: size, thickest part, voltages, tolerances | KEMET C series (X7R, X5R, C0G), Yageo CC. |
| Tantalum chips: case sizes, voltages, polarity stripe | KEMET T491; AVX TAJ. |
| Aluminium cans, surface-mount: can and base, voltages, polarity mark | Nichicon UWT, Panasonic FK. |
| Aluminium cans, radial: diameter with lead spacing and lead diameter, heights | Panasonic FC-A; FR-A, Chemi-Con KMG, Nichicon UVR agree. |

**Not read from a datasheet**, and said so in each part's description: the rated voltages
offered for ceramic discs and dipped tantalum beads, the heights of beads, drums and chip
inductors, and that a radial can's sleeve stripe is on its negative side (every drawing
shows the longer lead as positive; no datasheet read states the stripe in words).

**Not in the library at all**: whether a maker sells a given combination (10 µF / 50 V
X7R in 0402 does not exist — the library does not know), an inductor's current, a
capacitor's ripple current and ESR, temperature ranges, prices. A standard part is
generic: any maker's part of that size, value and rating fits its footprint.
