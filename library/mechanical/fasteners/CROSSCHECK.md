# Fastener tables: what was read, and where the readings differ

Written by `scripts/library/import-fastener-tables.mjs`; do not edit. The library is converted from two open
transcriptions of the standards — bd_warehouse and the FreeCAD Fasteners Workbench — and every cell both hold is
compared. A third reading decides: the tables of the standards themselves (`scripts/library/fastener-standards.json`),
read from the text layer of their PDFs by script, or from the page images of their scans by eye. A cell the third
reading gives is the one the library has.

## How much the third reading covers

| Standard | Sizes | Cells | Of them given by the third reading | The third reading |
| --- | --- | --- | --- | --- |
| ISO 4762 | 14 | 112 | 64 | IS 2269:2006 (identical to ISO 4762:2004), Table 1; the nominal lengths and the length ranges also on the ISO 4762:1997 sample — page image |
| ISO 7380-1 | 8 | 64 | 64 | ISO 7380-1:2011, Table 1 — text layer; the length ranges from the page image |
| ISO 10642 | 10 | 70 | 70 | ISO 10642:2004, Table 1 — text layer; the length ranges from the page image |
| ISO 4017 | 17 | 68 | 60 | IS 1364 (Part 2):2002 (identical to ISO 4017:1999), Tables 1 and 2 — page image |
| ISO 4026 | 13 | 52 | 52 | IS 6094 (Part 1):2006 (identical to ISO 4026:2003), Table 1 — page image |
| ISO 4027 | 13 | 52 | 32 | IS 6094 (Part 2):2006 (identical to ISO 4027:2003), Table 1 — page image |
| ISO 4029 | 13 | 52 | 32 | IS 6094 (Part 4):2006 (identical to ISO 4029:2003), Table 1 — page image |
| ISO 4032 | 17 | 34 | 22 | IS 1364 (Part 3):2002 (identical to ISO 4032:1999), Table 1 — page image |
| ISO 4035 | 17 | 34 | 22 | IS 1364 (Part 4):2003 (identical to ISO 4035:1999), Table 1 — page image |
| ISO 7040 | 11 | 33 | 33 | ISO 7040:1997, Table 1 — text layer |
| ISO 10511 | 11 | 33 | 33 | ISO 10511:2012, Table 1 — text layer |
| ISO 7089 | 17 | 68 | 68 | ISO 7089:2000, Tables 1 and 2 — text layer |
| ISO 7092 | 17 | 68 | 68 | ISO 7092:2000, Tables 1 and 2 — text layer |
| ISO 7093-1 | 14 | 56 | 56 | ISO 7093-1:2000, Tables 1 and 2 — text layer |
| DIN 471 | 86 | 946 | 660 | Seeger-Orbis catalogue, data charts "A … / DIN 471": the ring on one page, its groove on the facing one, in the same order; every cell MÄDLER catalogue 43 ("Retaining Rings DIN 471", 34 sizes, ring and groove on one line) lists agrees — text layer |
| DIN 472 | 88 | 968 | 680 | Seeger-Orbis catalogue, data charts "J … / DIN 472": the ring on one page, its groove on the facing one, in the same order; every cell MÄDLER catalogue 43 ("Retaining Rings DIN 472", 41 sizes, ring and groove on one line) lists agrees — text layer |
| ISO 8734 | 13 | 39 | 39 | IS 6689:2003 (identical to ISO 8734:1997), Table 1 — page image |
| ISO 2338 | 14 | 42 | 39 | IS 2393:2010 (identical to ISO 2338:1997), Table 1 — page image |

A cell the third reading does not give is a transcription's alone (compared with the other transcription where both hold it).

## Corrected: the transcription that was taken differs from the standard (81)

| Standard | Size | Column | The standard: taken | The transcription | From | The other transcription, where it is wrong too |
| --- | --- | --- | --- | --- | --- | --- |
| ISO 4762 | M6 | lmin | 10 | 8 | bd_warehouse | 8 |
| ISO 4762 | M8 | lmin | 12 | 10 | bd_warehouse | 10 |
| ISO 4762 | M20 | lmin | 30 | 16 | bd_warehouse | 16 |
| ISO 4762 | M20 | lmax | 200 | 100 | bd_warehouse | 100 |
| ISO 7380-1 | M10 | lmax | 90 | 100 | bd_warehouse | — |
| ISO 7380-1 | M12 | lmax | 90 | 100 | bd_warehouse | — |
| ISO 7380-1 | M16 | lmax | 90 | 100 | bd_warehouse | — |
| ISO 4017 | M3 | lmin | 6 | 5 | bd_warehouse | 5 |
| ISO 4017 | M4 | lmin | 8 | 6 | bd_warehouse | 6 |
| ISO 4017 | M5 | lmin | 10 | 8 | bd_warehouse | 8 |
| ISO 4017 | M14 | lmin | 30 | 25 | bd_warehouse | 25 |
| ISO 4017 | M16 | lmax | 200 | 150 | bd_warehouse | 150 |
| ISO 4017 | M20 | lmax | 200 | 160 | bd_warehouse | 160 |
| ISO 4017 | M24 | lmax | 200 | 180 | bd_warehouse | 180 |
| ISO 4026 | M1.6 | lmin | 2 | 2.5 | bd_warehouse | — |
| ISO 4026 | M1.6 | lmax | 8 | 6 | bd_warehouse | 5 |
| ISO 4026 | M2 | lmin | 2 | 3 | bd_warehouse | 3 |
| ISO 4026 | M2.5 | lmin | 2.5 | 3 | bd_warehouse | 3 |
| ISO 4026 | M2.5 | lmax | 12 | 10 | bd_warehouse | 10 |
| ISO 4026 | M3 | lmax | 16 | 20 | bd_warehouse | 20 |
| ISO 4026 | M6 | lmax | 30 | 35 | bd_warehouse | 35 |
| ISO 4026 | M10 | lmax | 50 | 40 | bd_warehouse | 40 |
| ISO 4026 | M12 | lmin | 12 | 16 | bd_warehouse | 16 |
| ISO 4026 | M12 | lmax | 60 | 40 | bd_warehouse | 40 |
| ISO 4026 | M16 | lmin | 16 | 20 | bd_warehouse | 20 |
| ISO 4026 | M16 | lmax | 60 | 40 | bd_warehouse | 40 |
| ISO 4026 | M20 | lmax | 60 | 50 | bd_warehouse | 50 |
| ISO 4027 | M1.6 | lmin | 2 | 2.5 | bd_warehouse | — |
| ISO 4027 | M1.6 | lmax | 8 | 6 | bd_warehouse | 5 |
| ISO 4027 | M2 | lmin | 2 | 3 | bd_warehouse | 3 |
| ISO 4027 | M2.5 | lmin | 2.5 | 3 | bd_warehouse | 3 |
| ISO 4027 | M2.5 | lmax | 12 | 10 | bd_warehouse | 10 |
| ISO 4027 | M3 | lmax | 16 | 20 | bd_warehouse | 20 |
| ISO 4027 | M6 | lmax | 30 | 35 | bd_warehouse | 35 |
| ISO 4027 | M10 | lmax | 50 | 40 | bd_warehouse | 40 |
| ISO 4027 | M12 | lmin | 12 | 16 | bd_warehouse | 16 |
| ISO 4027 | M12 | lmax | 60 | 40 | bd_warehouse | 40 |
| ISO 4027 | M16 | lmin | 16 | 20 | bd_warehouse | 20 |
| ISO 4027 | M16 | lmax | 60 | 40 | bd_warehouse | 40 |
| ISO 4027 | M20 | lmax | 60 | 50 | bd_warehouse | 50 |
| ISO 4029 | M1.6 | lmin | 2 | 2.5 | bd_warehouse | — |
| ISO 4029 | M1.6 | lmax | 8 | 6 | bd_warehouse | 5 |
| ISO 4029 | M2 | lmin | 2 | 3 | bd_warehouse | 3 |
| ISO 4029 | M2.5 | lmin | 2.5 | 3 | bd_warehouse | 3 |
| ISO 4029 | M2.5 | lmax | 12 | 10 | bd_warehouse | 10 |
| ISO 4029 | M3 | lmax | 16 | 20 | bd_warehouse | 20 |
| ISO 4029 | M6 | lmax | 30 | 35 | bd_warehouse | 35 |
| ISO 4029 | M10 | lmax | 50 | 40 | bd_warehouse | 40 |
| ISO 4029 | M12 | lmin | 12 | 16 | bd_warehouse | 16 |
| ISO 4029 | M12 | lmax | 60 | 40 | bd_warehouse | 40 |
| ISO 4029 | M16 | lmin | 16 | 20 | bd_warehouse | 20 |
| ISO 4029 | M16 | lmax | 60 | 40 | bd_warehouse | 40 |
| ISO 4029 | M20 | lmax | 60 | 50 | bd_warehouse | 50 |
| ISO 7093-1 | M5 | hmax | 1.1 | 1.4 | bd_warehouse | — |
| ISO 7093-1 | M18 | d1 | 19 | 20 | bd_warehouse | — |
| ISO 7093-1 | M18 | hmax | 4.3 | 4.6 | bd_warehouse | — |
| ISO 7093-1 | M20 | d1 | 21 | 22 | bd_warehouse | — |
| ISO 7093-1 | M20 | hmax | 4.3 | 4.6 | bd_warehouse | — |
| ISO 7093-1 | M24 | d1 | 25 | 26 | bd_warehouse | — |
| ISO 7093-1 | M24 | hmax | 5.6 | 6 | bd_warehouse | — |
| DIN 471 | 30 | W | 3.32 | 3.31 | bd_warehouse | — |
| DIN 471 | 48 | s | 1.75 | 2 | bd_warehouse | — |
| DIN 471 | 68 | b | 6.5 | 6.2 | bd_warehouse | — |
| DIN 472 | 8 | W | 0.1 | 0.14 | bd_warehouse | — |
| DIN 472 | 9 | W | 0.13 | 0.15 | bd_warehouse | — |
| DIN 472 | 10 | W | 0.26 | 0.18 | bd_warehouse | — |
| DIN 472 | 14 | b | 1.8 | 1.9 | bd_warehouse | 1.9 |
| DIN 472 | 19 | W | 0.73 | 0.83 | bd_warehouse | — |
| DIN 472 | 20 | a | 4.1 | 4.2 | bd_warehouse | 4.2 |
| DIN 472 | 24 | a | 4.3 | 4.4 | bd_warehouse | 4.4 |
| DIN 472 | 31 | b | 3.1 | 3.2 | bd_warehouse | 3.2 |
| DIN 472 | 56 | W | 8.8 | 8.7 | bd_warehouse | — |
| DIN 472 | 72 | d3 | 76.5 | 76.6 | bd_warehouse | — |
| DIN 472 | 82 | s | 2.5 | 3 | bd_warehouse | — |
| DIN 472 | 88 | W | 31 | 28 | bd_warehouse | — |
| DIN 472 | 90 | d3 | 95.5 | 95.55 | bd_warehouse | — |
| DIN 472 | 90 | W | 33 | 31 | bd_warehouse | — |
| DIN 472 | 92 | W | 35 | 32 | bd_warehouse | — |
| DIN 472 | 95 | W | 37 | 35 | bd_warehouse | — |
| DIN 472 | 98 | W | 41 | 37 | bd_warehouse | — |
| DIN 472 | 100 | W | 42 | 38 | bd_warehouse | — |

## Filled in: no transcription that is taken holds the cell (23)

| Standard | Size | Column | The standard: taken |
| --- | --- | --- | --- |
| ISO 7089 | M3.5 | h | 0.5 |
| ISO 7089 | M14 | h | 2.5 |
| ISO 7089 | M18 | h | 3 |
| ISO 7089 | M22 | h | 3 |
| ISO 7092 | M3.5 | d1 | 3.7 |
| ISO 7092 | M3.5 | d2 | 7 |
| ISO 7092 | M3.5 | h | 0.5 |
| ISO 7092 | M3.5 | hmax | 0.55 |
| ISO 7092 | M14 | d1 | 15 |
| ISO 7092 | M14 | d2 | 24 |
| ISO 7092 | M14 | h | 2.5 |
| ISO 7092 | M14 | hmax | 2.7 |
| ISO 7092 | M18 | d1 | 19 |
| ISO 7092 | M18 | d2 | 30 |
| ISO 7092 | M18 | h | 3 |
| ISO 7092 | M18 | hmax | 3.3 |
| ISO 7092 | M22 | d1 | 23 |
| ISO 7092 | M22 | d2 | 37 |
| ISO 7092 | M22 | h | 3 |
| ISO 7092 | M22 | hmax | 3.3 |
| ISO 7093-1 | M22 | d1 | 23 |
| ISO 7093-1 | M22 | d2 | 66 |
| ISO 7093-1 | M22 | hmax | 5.6 |

## Where the two transcriptions differ (44)

| Standard | Size | Column | First | From | Second | From | The standard |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ISO 7380-1 | M10 | lmax | 100 | bd_warehouse | 90 | FreeCAD Fasteners Workbench | 90 |
| ISO 7380-1 | M12 | lmax | 100 | bd_warehouse | 90 | FreeCAD Fasteners Workbench | 90 |
| ISO 7380-1 | M16 | lmax | 100 | bd_warehouse | 90 | FreeCAD Fasteners Workbench | 90 |
| ISO 10642 | M3 | t | 1.1 | FreeCAD Fasteners Workbench | 1.2 | bd_warehouse | 1.1 |
| ISO 10642 | M4 | t | 1.5 | FreeCAD Fasteners Workbench | 1.8 | bd_warehouse | 1.5 |
| ISO 10642 | M5 | t | 1.9 | FreeCAD Fasteners Workbench | 2.3 | bd_warehouse | 1.9 |
| ISO 10642 | M6 | t | 2.2 | FreeCAD Fasteners Workbench | 2.5 | bd_warehouse | 2.2 |
| ISO 10642 | M8 | t | 3 | FreeCAD Fasteners Workbench | 3.5 | bd_warehouse | 3 |
| ISO 10642 | M10 | t | 3.6 | FreeCAD Fasteners Workbench | 4.4 | bd_warehouse | 3.6 |
| ISO 10642 | M12 | t | 4.3 | FreeCAD Fasteners Workbench | 4.6 | bd_warehouse | 4.3 |
| ISO 10642 | M14 | t | 4.5 | FreeCAD Fasteners Workbench | 4.8 | bd_warehouse | 4.5 |
| ISO 10642 | M16 | t | 4.8 | FreeCAD Fasteners Workbench | 5.3 | bd_warehouse | 4.8 |
| ISO 10642 | M20 | t | 5.6 | FreeCAD Fasteners Workbench | 5.9 | bd_warehouse | 5.6 |
| ISO 4017 | M1.6 | k | 1.1 | FreeCAD Fasteners Workbench | 1.3 | bd_warehouse | 1.1 |
| ISO 4017 | M2 | k | 1.4 | FreeCAD Fasteners Workbench | 1.6 | bd_warehouse | 1.4 |
| ISO 4017 | M2.5 | k | 1.7 | FreeCAD Fasteners Workbench | 1.9 | bd_warehouse | 1.7 |
| ISO 4017 | M3.5 | k | 2.4 | FreeCAD Fasteners Workbench | 2.6 | bd_warehouse | not read: the first is taken |
| ISO 4017 | M3.5 | s | 6 | bd_warehouse | 5.5 | FreeCAD Fasteners Workbench | not read: the first is taken |
| ISO 4017 | M14 | s | 21 | bd_warehouse | 22 | FreeCAD Fasteners Workbench | 21 |
| ISO 4026 | M1.6 | lmin | 2.5 | bd_warehouse | 2 | FreeCAD Fasteners Workbench | 2 |
| ISO 4026 | M1.6 | lmax | 6 | bd_warehouse | 5 | FreeCAD Fasteners Workbench | 8 |
| ISO 4027 | M1.6 | lmin | 2.5 | bd_warehouse | 2 | FreeCAD Fasteners Workbench | 2 |
| ISO 4027 | M1.6 | lmax | 6 | bd_warehouse | 5 | FreeCAD Fasteners Workbench | 8 |
| ISO 4029 | M1.6 | lmin | 2.5 | bd_warehouse | 2 | FreeCAD Fasteners Workbench | 2 |
| ISO 4029 | M1.6 | lmax | 6 | bd_warehouse | 5 | FreeCAD Fasteners Workbench | 8 |
| ISO 4032 | M14 | s | 21 | bd_warehouse | 22 | FreeCAD Fasteners Workbench | not read: the first is taken |
| ISO 4035 | M14 | s | 21 | bd_warehouse | 22 | FreeCAD Fasteners Workbench | not read: the first is taken |
| ISO 7093-1 | M5 | hmax | 1.4 | bd_warehouse | 1.1 | FreeCAD Fasteners Workbench | 1.1 |
| ISO 7093-1 | M18 | d1 | 20 | bd_warehouse | 19 | FreeCAD Fasteners Workbench | 19 |
| ISO 7093-1 | M18 | hmax | 4.6 | bd_warehouse | 4.3 | FreeCAD Fasteners Workbench | 4.3 |
| ISO 7093-1 | M20 | d1 | 22 | bd_warehouse | 21 | FreeCAD Fasteners Workbench | 21 |
| ISO 7093-1 | M20 | hmax | 4.6 | bd_warehouse | 4.3 | FreeCAD Fasteners Workbench | 4.3 |
| ISO 7093-1 | M24 | d1 | 26 | bd_warehouse | 25 | FreeCAD Fasteners Workbench | 25 |
| ISO 7093-1 | M24 | hmax | 6 | bd_warehouse | 5.6 | FreeCAD Fasteners Workbench | 5.6 |
| DIN 471 | 3 | a | 1.9 | bd_warehouse | 2 | FreeCAD Fasteners Workbench | 1.9 |
| DIN 471 | 48 | s | 2 | bd_warehouse | 1.75 | FreeCAD Fasteners Workbench | 1.75 |
| DIN 471 | 52 | d2 | 49 | bd_warehouse | 49.5 | FreeCAD Fasteners Workbench | 49 |
| DIN 471 | 68 | b | 6.2 | bd_warehouse | 6.5 | FreeCAD Fasteners Workbench | 6.5 |
| DIN 472 | 28 | d2 | 29.4 | bd_warehouse | 20.4 | FreeCAD Fasteners Workbench | 29.4 |
| DIN 472 | 72 | d3 | 76.6 | bd_warehouse | 76.5 | FreeCAD Fasteners Workbench | 76.5 |
| DIN 472 | 82 | s | 3 | bd_warehouse | 2.5 | FreeCAD Fasteners Workbench | 2.5 |
| DIN 472 | 90 | d3 | 95.55 | bd_warehouse | 95.5 | FreeCAD Fasteners Workbench | 95.5 |
| DIN 472 | 100 | d2 | 103.5 | bd_warehouse | 103 | FreeCAD Fasteners Workbench | 103.5 |
| DIN 472 | 290 | d2 | 298 | bd_warehouse | 301 | FreeCAD Fasteners Workbench | not read: the first is taken |

## Settled by the row itself, where no third reading gives the cell (0)

None.

## Nominal lengths

| Standard | Taken from | The lengths, within the family's sizes | The other readings |
| --- | --- | --- | --- |
| ISO 4762 | the standard (page image) | 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200 | FreeCAD Fasteners Workbench adds 14, 75 and lacks 90 |
| ISO 7380-1 | the standard (text layer) | 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90 | FreeCAD Fasteners Workbench adds 14 |
| ISO 10642 | the standard (text layer) | 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100 | bd_warehouse lacks 45, 55, 65 |
| ISO 4017 | the standard (page image) | 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200 | FreeCAD Fasteners Workbench adds 14 and lacks 90 |
| ISO 4026 | the standard (page image) | 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60 | bd_warehouse adds 3.5, 14, 18, 22, 28; FreeCAD Fasteners Workbench adds 3.5 |
| ISO 4027 | the standard (page image) | 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60 | bd_warehouse adds 3.5, 14, 18, 22, 28; FreeCAD Fasteners Workbench adds 3.5 |
| ISO 4029 | the standard (page image) | 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60 | bd_warehouse adds 3.5, 14, 18, 22, 28; FreeCAD Fasteners Workbench adds 3.5 |
| ISO 8734 | FreeCAD Fasteners Workbench | 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100 | no second reading |
| ISO 2338 | the standard (page image) | 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 120, 140, 160, 180, 200 | the FreeCAD Fasteners Workbench agrees with it |

## Sizes a table holds only in part, and that are not made (6)

- ISO 10642 M2: s, lmin, lmax not listed
- ISO 10642 M2.5: s, lmin, lmax not listed
- ISO 10642 M18: dk, k not listed
- ISO 10642 M22: dk, k not listed
- ISO 10642 M24: dk, k not listed
- ISO 7093-1 M2.5: h not listed

## Files read

| File | SHA-256 |
| --- | --- |
| FreeCAD Fasteners Workbench: din471def.csv | `c6750214f46a4fd943b7cc580045189a0a766d8b524324f4690e2484d1ac12b5` |
| FreeCAD Fasteners Workbench: din472def.csv | `33f49a3fb3e329e69676d7d1df9dbf792a34cf48124d65808d32804d257bd40e` |
| FreeCAD Fasteners Workbench: iso10511def.csv | `185bea6ba922260261a19ed4dde2b3c454a0321872b999dc070fd7b58041d6ce` |
| FreeCAD Fasteners Workbench: iso10642def.csv | `0ba049a03049d0be61f34504586861b7347c922c5dc56d4cfcba4a5973adcc06` |
| FreeCAD Fasteners Workbench: iso2338def.csv | `2312436ebe617ce63f4d12d5c6efced648b5715fa8ecef0b1d4a211c74438e2f` |
| FreeCAD Fasteners Workbench: iso4017head.csv | `29d988b332675aa1b593471f800c88c3c63392c9ea2ca7b5b9fbd924fc7661ad` |
| FreeCAD Fasteners Workbench: iso4026def.csv | `31e96a8f91f4fda164056d9c657b8880056d9ac94d5e151fc43011f05f81a107` |
| FreeCAD Fasteners Workbench: iso4032def.csv | `f932277db18b95ad519689f5b61114b4160209dcc1e59a2f20048c15b9c9de71` |
| FreeCAD Fasteners Workbench: iso4035def.csv | `5da0b145ecba41968f8157fd9dd0323eb8176a3285431719a34fb11bbce79556` |
| FreeCAD Fasteners Workbench: iso4762def.csv | `b7620e4ac90cac13bc713236cfff37aced0dd7cabd674f8a3474a76f9e2a27da` |
| FreeCAD Fasteners Workbench: iso7040def.csv | `0f5f4c80d24db227e664af166dd90c5b09fe42760f3ef8515dc989c434160bff` |
| FreeCAD Fasteners Workbench: iso7089def.csv | `ec31876ef1992b778c98df84570966f36d82719f75c36e658ff8bf75b8845e5b` |
| FreeCAD Fasteners Workbench: iso7092def.csv | `f310d73b6c436c9f231e779ec6f12a57a51c3b7ca9fe0d63c3ab445ee71f1632` |
| FreeCAD Fasteners Workbench: iso7093def.csv | `0da537ae078dd47365d960b1006fff4d22bb45d9e132e581ed41c9a8b3c75971` |
| FreeCAD Fasteners Workbench: iso7380def.csv | `74fe0a67ba1a049c20e4e0bb4b0fcf20563a477c9fdad147368ddcde75782f48` |
| FreeCAD Fasteners Workbench: iso8734def.csv | `4dfe009e8da29df5700ff6fd9e50a9382ab2007ffd9ba9522648b7517a454305` |
| bd_warehouse: button_head_parameters.csv | `245958a9d13c8e8965195c174d4fdfcb2074018f561d9c3222efb95f8e0e8049` |
| bd_warehouse: clearance_hole_sizes.csv | `cfd1b513a3c82b7d83c2cd9a35ff282edc2e399840803dc513e09962c0bd4a68` |
| bd_warehouse: countersunk_head_parameters.csv | `6f4192c5459cf5625437b2a04fbe1801a8c7cf01a6a2fc316547d5d782210cd4` |
| bd_warehouse: din471.csv | `744d2c9f5332f3b49e2b171007e69c67402ad3e560b9368a6242c4a35e0bdfce` |
| bd_warehouse: din472.csv | `9a89eebf5e39453d664b5a9a9d2a6c06cce4a5ea4b5011cca44b7066c6e8e659` |
| bd_warehouse: hex_head_parameters.csv | `0004b9d7f7dbf7ec054ddc88439e64c293330813915b6e5caf57c7340b501c1c` |
| bd_warehouse: hex_nut_parameters.csv | `1564c763a25eccb8e1ac992ab777355cfae88396ae8f96d18eab1a0b3117e56d` |
| bd_warehouse: nominal_screw_lengths.csv | `8ee2b5b536916d19a0c9defb0bdc0eeb4ae56fad2328a61661675e45f24f7e98` |
| bd_warehouse: plain_washer_parameters.csv | `d40ece8029ec2c64723bd42490dcbf6bf11090d4ecf6c746779e520ecbd1fb55` |
| bd_warehouse: setscrew_parameters.csv | `cf9a90a4b5be274d3432b0345c3d07b8e580f5b76ff4960d31dcd317bb764a0c` |
| bd_warehouse: socket_head_cap_parameters.csv | `3b98b4a4bc913ad25afdcef6d9937e2d45909deae8f0e5a68f800b1fc85579c6` |
| scripts/library: fastener-standards.json | `5efe98d45e057fa7c09977387843c3f862956f1e101580aef81867fa84bb44ab` |
