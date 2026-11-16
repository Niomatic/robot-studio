# bd_warehouse

Two parts of the standard libraries are taken from the parameter tables of
**bd_warehouse** (`src/bd_warehouse/data/*.csv`).

- Project: https://github.com/gumyr/bd_warehouse — commit `f28e0e9` (2026-10-15)
- Licence: Apache License 2.0 — https://www.apache.org/licenses/LICENSE-2.0

**Fasteners** (`library/mechanical/fasteners/`). Converted by
`scripts/library/import-fastener-tables.mjs`, which names each file it read, with its
SHA-256, in `library/mechanical/fasteners/CROSSCHECK.md`:

| File of the library | From bd_warehouse |
| --- | --- |
| `screws.json` | `socket_head_cap_parameters.csv` (ISO 4762), `button_head_parameters.csv` (ISO 7380-1), `countersunk_head_parameters.csv` (ISO 10642: socket and length ranges), `hex_head_parameters.csv` (ISO 4017: width across flats, length ranges), `nominal_screw_lengths.csv`; the thread table from the sizes of `hex_nut_parameters.csv` and `clearance_hole_sizes.csv` |
| `setscrews.json` | `setscrew_parameters.csv` (ISO 4026) |
| `nuts.json` | `hex_nut_parameters.csv` (ISO 4032, ISO 4035) |
| `washers.json` | `plain_washer_parameters.csv` (ISO 7089, ISO 7093) |
| `rings.json` | `din471.csv`, `din472.csv` |

Changes: the tables were converted to this library's format — JSON, one row a size, the
columns named by the letters the standards print — by script; threads outside
M1.6 … M24 and inch sizes were left out; a socket listed by its largest width is named by
its key; a ring's mass is given in grams; cells that differ from the standard's own table
were replaced by the standard's (each listed in `CROSSCHECK.md`).

**Bearings** (`library/mechanical/bearings/roller.json`, series `nu2s`). The cylindrical
roller bearings 202 and 203 are two rows of
`single_row_cylindrical_roller_bearing_parameters.csv`, which transcribe SKF's catalogue
values; they were converted to the bearing library's columns (N, g) by script.
