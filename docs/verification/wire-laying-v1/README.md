# Wire laying that holds up on a robot of hundreds of long wires (briefs 69, 154, 175)

Measured on 2026-11-19 in isolated sandboxes of the worktree (its own server on port 7959 with disposable data, the
same code built as the app builds it, with its worker threads). Nothing here touched the owner's window. The machine
has 32 logical processors; other agents' work ran on it at times, which is why the same run took between one minute
and a minute and three quarters.

Two robots: the reference **hexapod** (480 parts, 18 joints, 39 wires of 34–280 points) and the **robot of 4,366
parts** of `../robot-instancing-v1` and `../robot-pose-v1` — the hexapod with one leg copied 58 more times, every
copied leg's six wires running to the one body: 192 joints, **387 wires, 172,460 points of wire, most wires over a
metre long**, and its joints stand away from the pose it is built in, so a wire is taken there in five stages.

## What was wrong (commit 955e125)

The server of the large robot was restarted with the project open; a socket client asked `wires.shapes` as a window
does and pinged the server every 25 ms.

| | |
| --- | --- |
| The window's first question | answered after **127 s**, with "The background computation did not finish within 120 s and was stopped." |
| The same question again | after another 120 s, the same; and again. Never a wire: the window draws the routes for good |
| The design check | "diagnostics failed" after 127 s, the wires never checked |
| `check_wiring` for one wire (`W1`) | the same error after 105 s (it had joined an attempt that was running) |
| The server while a question was open | one core at full use (1.0 CPU-second a second): every question starts another attempt that cannot end |

Why, by measuring the laying itself in one thread (`out/sbx/laycost.bench.ts`, the job the service hands over split
into one job a wire):

- **Laying the 387 wires is 182 s of one thread** — and it was one job, with a time limit of 120 s. Per wire 18–920 ms,
  half of them over 490 ms; about **1.05 ms a point of wire**. 356 of the 387 have not come to rest when their twelve
  rounds of thirty steps are used up, so each takes all of them.
- Where it goes (24 long wires, 8.9 s): keeping the lengths 23 %, the stiffness 18 %, looking up which solids are near
  17 %, keeping out of the solids with the distance grids 21 %, the step itself 11 %, garbage 8 %.
- Nothing laid was kept when the job was stopped, and a stop failed every request that was waiting behind it in the
  same thread: the time limit of a request ran from when it was asked, not from when the worker started on it.
- Beside it, found on the way: a part's mesh of under 4 kB, read from the disk cache after a restart, could not be
  decoded (`Buffer.slice()` is a view into Node's shared pool, not a copy) — which the service caught and swallowed, so
  such a part was silently no obstacle to any wire. Two of the 36 cached meshes of this robot are that small.

## What it is now

The wires wait in a queue under the name of what each one's shape depends on; they are laid in portions of about 700
points on up to four compute threads; each is kept the moment its portion ends; a wire asked for by name goes first,
then what a window shows, then the rest. A worker takes one request at a time and times it from when it starts on it.
The window is answered at once with the wires that are laid — only those it does not hold already — and asks again
for the rest.

### The large robot, after a restart of its server

| | before | now |
| --- | --- | --- |
| A window's first answer | 127 s, an error | **3.9 s** (the plan: shapes read, distance grids made), then an answer every question: 3–6 ms, 20–120 kB |
| The first wires in the window | never | **4.9 s** (37 wires) |
| Every wire in the window | never | **60 s, 80 s, 105 s** in three runs (by what else the machine was doing) |
| `check_wiring` for one wire | an error after 105 s | **4.7 s** for the very first (it makes the plan), **0.55 s** for another while 380 wires were waiting, 13 ms again |
| `check_wiring` for all | an error | "pending" after 45 s, the same call again: the result 12 s later (387 wires: 208 clear, 74 run into something, 116 too short — it is a stand-in robot) |
| The design check | failed | done 62–108 s after the start |

The window itself, in the Browser pane on the sandbox's own renderer (1400 × 900): 59 answers, none failed, none
unanswered; every wire held 88.5 s after the page was opened; the wires' meshes grew from 971,442 vertices (209 wires
laid, `wires-growing.jpg`) to 2,067,198 (`wires-all-laid.jpg` — the laid wires hang, the ones still waiting were drawn
straight along their routes). The corner of the window read "Laying the wires — 53 of 287" with its bar. Two joints of
one leg posed in the window: 137 wires named as "the same", the other 250 laid again and sent as they came (163 of them
by the time the pose was put back, after 22 s); back at the stored pose all 387 again in three answers of about 850 kB,
nothing laid, and what was still waiting for the pose that is no longer shown was dropped.

### The server's own thread

- **Wire work alone** — once everything had settled, every one of the 192 joints was moved by 20° as a window showing
  a pose asks it: all 387 wires laid again in 67 s on four threads, and from that question to the end of the run (150 s)
  **4,805 pings: p50 0.6 ms, p99 5.4 ms, the longest wait 28.9 ms, none over 50 ms**.
- A profile of the server's thread over a whole restart (151 s, `node --cpu-prof`): **2.1 s of wire work**, in pieces —
  handing the laying portions over 1.33 s (some 260 portions, about 5 ms each), handing the measuring over 0.53 s,
  making the wires ready 92 ms, naming them 65 ms, the answers to the window 52 ms.
- What does hold the thread on this robot at start is **not wire work**: the joint-travel analysis (`sweepOne` →
  `overlappingPairs`), 11.5 s in stretches of 0.4–0.8 s with nothing in between — pings waited up to 10–12 s there,
  before this work and after it (9.5 s then), and one question of the window waited 14 s behind it. It is listed as
  not built, not mended here.

### The hexapod

The same project opened by the server as it was and by the server as it is, each after a restart:

| | before | now |
| --- | --- | --- |
| Every wire in the window | 4.4 s, in one answer | first wires 4.5 s, all 4.7 s, in four answers |
| The 39 wires as laid (3,077 points) | | **the same to the last digit**: no wire differs |

(The four seconds are the shapes — 34 distance grids made after a restart — not the laying.) A portion lays each wire
by itself, exactly as the one job did, so a wire lies as it lay. `hexapod.test.ts` holds its wires clear and reaching,
standing and at four moments of its walk, as before.

## Tests

`npm test` on the finished code, with KiCad, Freerouting and clangd given: 1,747 tests in 343 files — 1,702 pass, 41
are skipped, `samples/firmwareSafety.test.ts` fails as before, and four that timed out on the busy machine
(`core/library/browse`, `eda/geometryFindings`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone. New: the worker
host (order, a request put first, time from the start, a timeout that fails one request, a crash, an engine that
leaves, a request that cannot be handed over, an idle and a recycled worker), the wire queue (portions, lanes, how
soon, interest dropped, failures remembered), the mesh decoder on a pooled Buffer, and on the hexapod: the wires that
are laid so far, nothing sent twice, a named wire first, a check that was overtaken.

## How to measure it again

`out/sbx` of the worktree (not in the repository): `start.mjs` (the server on a data folder of its own; `ui` adds the
renderer), `ws.mjs <port> <seconds> shapes 1 [degrees]` (a window's questions and the pings), `mcp.mjs`, `profsum.mjs`
(a `.cpuprofile` as longest stretches and inclusive times), `laycost.bench.ts` with `vitest.bench.mts` (the cost of
every wire, in one thread), `shapes.mjs` (the wires of a server as points, to compare two servers). The large robot is
built by `biglegs.py` of the `dazzling-kilby-ebd8ba` worktree (58 × `duplicate_assembly`, four minutes).
