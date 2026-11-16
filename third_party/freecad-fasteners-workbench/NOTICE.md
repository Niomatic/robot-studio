# FreeCAD Fasteners Workbench — dimension tables

Part of `library/mechanical/fasteners/` is converted from the dimension tables of the
**FreeCAD Fasteners Workbench** (`FsData/*.csv`), which transcribe the ISO and DIN
standards for fasteners.

- Project: https://github.com/shaise/FreeCAD_FastenersWB — commit `e85214c` (2026-08-04)
- Licence: GNU Lesser General Public License, version 2.1 — the retained [LICENSE](LICENSE)

What was taken (`scripts/library/import-fastener-tables.mjs` reads the files and names
each of them, with its SHA-256, in `library/mechanical/fasteners/CROSSCHECK.md`):

| File of the library | From the workbench |
| --- | --- |
| `locknuts.json` | ISO 7040 and ISO 10511: all of it (`iso7040def.csv`, `iso10511def.csv`) |
| `washers-small.json` | ISO 7092: all of it (`iso7092def.csv`) |
| `pins.json` | ISO 8734 and ISO 2338: chamfer, length ranges, nominal lengths (`iso8734def.csv`, `iso2338def.csv`) |
| `screws.json` | ISO 4762: the plain head diameter and the thread length (`iso4762def.csv`); ISO 7380-1: the thread length (`iso7380def.csv`); ISO 10642: the head, the socket depth and the thread length (`iso10642def.csv`); ISO 4017: the head height (`iso4017head.csv`) |
| `washers.json` | ISO 7089 and ISO 7093-1: the nominal thickness (`iso7089def.csv`, `iso7093def.csv`) |
| `setscrews.json` | That ISO 4027 and ISO 4029 share the table of ISO 4026 (`iso4026def.csv`) |

Everywhere else the workbench's tables were only compared with the ones that were taken.

Changes: the tables were converted to this library's format — JSON, one row a size, the
columns named by the letters the standards print — by script; sizes outside M1.6 … M24
(pins: outside Ø1 … Ø20) were left out; cells that differ from the standard's own table
were replaced by the standard's (each listed in `CROSSCHECK.md`).

The converted tables are data files beside the application: the folder
`library/mechanical/fasteners/` is a library package that can be replaced by a modified
one, or taken out, without touching the application. Retain this notice and the licence
when distributing them.
