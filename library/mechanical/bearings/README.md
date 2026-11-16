# Rolling bearings (`robotstudio.bearings`)

Bearings by the code printed on them (AGENTS.md brief 148). A bearing is one **row** of a
**series**: its designation, its boundary dimensions as its standard gives them, and what
a maker's catalogue lists for it — load ratings, limiting speed, mass. The app makes the
part from the row (`src/core/library/bearings.ts`): 2,460 bearings from 1,418 rows, in
166 kB. Its id is its designation: `bearing.ball.6204zz`, `bearing.ball.6204-2rs`,
`bearing.cylindrical.nu205`, `bearing.needle.hk0810`, `bearing.tapered.30204`,
`bearing.thrust.51104`, `bearing.linear.lm8uu`, `bearing.rod-end.sa10e`.

| File | Series |
| --- | --- |
| `ball.json` | Deep-groove 60, 62, 63, 64, 68 (618), 69 (619), 67 (617), 160; miniature 68x … 63x and MR; flanged F and MF; angular contact 70 / 72 / 73 at 30° and 40°; double-row 52 / 53 (32 / 33); self-aligning 12, 22, 13, 23 |
| `roller.json` | Cylindrical NU / NJ / NUP / N in 10, 2, 22, 3, 23; tapered 302 … 332; drawn-cup needle HK / BK; needle NA49, RNA49, NK, NKI; crossed roller RB |
| `thrust.json` | Thrust ball 511 … 514; needle thrust AXK with AS washers |
| `linear.json` | Linear bushings LM, LM-L, LME; flanged LMF, LMK and their long versions |
| `plain.json` | Spherical plain GE…E / ES; rod ends SI / SA |

## A series

| Field | What it says |
| --- | --- |
| `id` | Unique among all series. |
| `type` | What it is drawn and measured as: `deep-groove`, `flanged`, `angular-contact`, `self-aligning`, `cylindrical`, `needle`, `drawn-cup`, `tapered`, `thrust-ball`, `thrust-needle`, `linear`, `linear-flanged`, `spherical-plain`, `rod-end`, `crossed-roller`. |
| `kind` | The middle of a part's id: `bearing.<kind>.<designation>`. |
| `noun`, `subcategory`, `summary`, `tags`, `standard` | How a part is named, grouped, described and found. |
| `plan` | The ISO 15 dimension series its sizes follow (`"02"`). A test holds every row to the plan: outside diameter by the diameter series, width by the dimension series. |
| `angle` | Contact angle, degrees. |
| `alias` | A designation is also written with `to` in place of `from`: 6804 = 61804, 5204 = 3204. |
| `designs` | Designs that share the rows; a row's key is then the number after the prefix (`204` of NU204). A column `is:<PREFIX>` says with 1 which rows are made in that design. `noInner`: the bore is the shaft under the rollers. |
| `closures` | `open`, `Z`, `ZZ`, `RS`, `2RS` — written after the designation: 6204, 6204Z, 6204ZZ, 6204RS, 6204-2RS. |
| `thread` | A rod end's shank: `male` or `female`. |
| `source` | Where the rows were read: title, address, and what is the maker's own. |
| `popular` | The designations the catalogue shows before anything is searched. |
| `columns`, `rows` | The table: `"6204": [20, 47, 14, …]`. |

Columns, by the letters catalogues print (mm, N, rpm, g): `d`, `D`, and one of `B` (width),
`T` (total width or height), `L` (length) are required. `r` chamfer · `C`, `C0` basic
dynamic and static load ratings · `n` limiting speed with grease · `ns` the same with
contact seals · `m` mass · `Bs`, `ms` width and mass of the shielded version · `Df`, `Dfs`,
`Bf`, `Bfs`, `K`, `pcd`, `hole` a flange · `Fw` diameter under the rollers · `Bi`, `Cw`
inner and outer ring width · `a` load centre · `dk`, `alpha` sphere and tilt · `dp` roller
pitch circle · `G`, `P`, `h`, `lg` a rod end's thread and length.

**A table says what is made.** A row without `Bs` (miniatures) is made open only; a row
without `ns` is not made with seals — and, in a series that has no `Bs`, not with shields
either: a size is offered capped where the catalogue lists a sealed version of it.

**To add a series or a size:** add the rows with their source, run `npm test` — the
tests make every part, put it through the module gate, and hold planned series to ISO 15.

## What was read from where

Each series names its source. Boundary dimensions are the standards'; everything else is
quoted from one maker's catalogue and said to be so in every part's description — another
maker's bearing of the same designation has the same size and may be rated differently.

| What | Source |
| --- | --- |
| ISO 15 plan (the test fixture `src/core/library/iso15.fixture.json`) | ES 535:2008 (identical adoption of ISO 15:1998), the free previews of ISO 15:2011 and :1998, the plan tables of NSK E1103 and Koyo B2001E, GOST 3478-2012 — each cell in ISO's text or agreed by two readings. All 578 planned rows agree with it in D and B. |
| Deep-groove 60, 62, 63, 68, 69, 160; miniature; flanged | NSK, Rolling Bearings for Industrial Machinery, CAT. No. E1103, pages C 020–C 065 |
| Deep-groove 64, 67 | NTN, Ball and Roller Bearings, CAT. No. 2203/E, pages B-22–B-29 |
| Angular contact, double-row, self-aligning, cylindrical | NTN CAT. No. 2203/E, pages B-60–B-107 (cylindrical: its E / EA design where it lists one) |
| Cylindrical NU202, NU203 | SKF (NJ 202 ECP, NJ 203 ECP), as transcribed in bd_warehouse (Apache-2.0) |
| Tapered | NTN CAT. No. 2203/E, pages B-134–B-147; T, B, C agree with SKF for all 158 sizes both list. Sizes NTN lacks: SKF, Rolling bearings, PUB BU/P1 17000/1 EN |
| Thrust ball | NTN CAT. No. 2203/E, pages B-256–B-258; agrees with SKF in every size |
| AXK, AS | SKF PUB BU/P1 17000/1 EN, pages 898–909; sizes agree with NTN's AXK11 / AS11 |
| Drawn cup, NA49, RNA49, NK, NKI | NTN, Needle Roller Bearings, CAT. No. 2300/E; six HK sizes from SKF catalogue 4703/I E (2001) |
| Linear bushings | THK General Catalog No. 515-1E, pages A4-42–A4-65 |
| Spherical plain, rod ends | SKF, Spherical plain bearings and rod ends, PUB BU/P1 06116/1 EN |
| Crossed roller RB | THK General Catalog No. 515-1E; sizes agree with IKO CRBC where both exist |

How the tables were made: each catalogue's table was read from the PDF's word positions
by script, checked against known sizes and against a second maker where one lists the
same bearing, and converted — not typed. Printed inconsistencies were kept as printed.

**Not in the library:** inch sizes; bores above 200 mm; 15° and 25° angular contact
bearings; spherical roller, four-point and double-direction thrust bearings; tapered
bores (K), snap-ring grooves (N, NR), clearance and precision classes, cages — what a
maker writes after the designation is understood and ignored (`6204-2RS1/C3` is the
6204-2RS). Whether a maker sells a given size shielded or sealed is taken from one
catalogue. A bearing is drawn as rings and what is seen between them, inside its true
envelope — not with its balls and cage.

**Makers' figures.** Load ratings, speeds and masses are facts quoted with their source;
the catalogues they come from carry notices against reproduction. Whether they ship with
the app is the owner's decision (AGENTS.md, open point of brief 148): they are separate
columns (`C`, `C0`, `n`, `ns`, `m`, `ms`) and can be taken out without touching a size.
