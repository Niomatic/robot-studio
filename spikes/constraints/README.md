# CON1: Windows constraint-engine spike

Date: 2026-11-14. Scope: this folder only. No application modules, root package manifests,
project files or live window were changed. No compiler or global tool was installed.
The official Ondsel source was cloned with network approval. The existing PlaneGCS
WASM port was installed only in the isolated `planegcs-wasm` package, with install
scripts disabled. Generated source/build folders and node_modules are ignored locally.

## Decision and actual evidence

| Candidate | Observed result | Adoption decision |
| --- | --- | --- |
| FreeCAD PlaneGCS via `@salusoft89/planegcs` 1.3.0 | Existing third-party WASM port runs in Node and Electron's Node runtime; dimensions, editing, DOF, conflict IDs and repeated lifecycle fixtures pass | Bounded 2D solver feasibility gate passes. Use this route before a large native FreeCAD build; product adapter and distribution gates remain |
| FreeCAD OndselSolver | Unmodified pinned source builds with installed MSVC; fixed and driven four-bar constraints solve, inconsistent anchors are detected by residual checks; the same probe runs from Node and Electron's Node runtime | Native helper route is feasible. Keep the existing tree mates until a validated project adapter, failure reporting and simulation mapping exist |

This does **not** mark CON2/CON3 or product integration complete. It proves one native
assembly route and one existing WASM sketch route on Windows. Electron was run with
`ELECTRON_RUN_AS_NODE=1`; this tests its bundled Node runtime without opening a window.
It does not test the studio's server, commands, renderer or saved-project integration.

Recorded evidence:

- [Environment and source pins](evidence/environment.json).
- [Node results](evidence/ondsel-node.json), Node 22.14.0, Windows x64.
- [Electron results](evidence/ondsel-electron.json), Electron 45.3.2 / Node 24.22.2.
- [PlaneGCS dependency output](evidence/planegcs-dependencies.txt), expected exit 1.
- [PlaneGCS WASM source pins](evidence/planegcs-wasm-source.json),
  [Node results](evidence/planegcs-wasm-node.json) and
  [Electron results](evidence/planegcs-wasm-electron.json).

The numerical acceptance limits were set in the probe before comparison: position
residual <= 1e-7 m (0.0001 mm), and rotation-matrix component error <= 1e-7.

| Native fixture | Initial maximum joint gap | Result |
| --- | --- | --- |
| Fixed mount, offset in XYZ and rotated initially | 0.00112959472417927 m | Gap 5.551115123125783e-17 m; expected final XYZ and orientation pass |
| Four-bar, 3 moving links and 4 revolute joints; held crank at pi/3; coupler deliberately displaced | 0.004120068726591468 m | Gap 1.387778780781446e-17 m; hinge axes and crank orientation pass, rotation error 2.220446049250313e-16 |
| Two incompatible fixed anchors on one part | 0.1000184589989952 m | Remaining gap 0.1 m; the probe correctly identifies an unsatisfied request |
| Fixed mount in a fresh process after the incompatible case | Same as first run | Same passing result; failed-request state cannot cross the process boundary |

The probe calls `deleteMbD()` and releases its local shared pointers before exit. Each
request runs in its own process, so the operating system also reclaims native memory.
A long-lived helper's memory growth, cancellation and repeated solve lifecycle have
not been measured. Do not infer that they passed from these short processes.

## Exact upstream inputs and licensing

**Ondsel:** [FreeCAD/OndselSolver commit
4be80eef02a3486cda0d78f3ccbb308d207a9639](https://github.com/FreeCAD/OndselSolver/commit/4be80eef02a3486cda0d78f3ccbb308d207a9639).
Its root CMake project says version 1.0.1 and C++17. Windows builds a static library.
The source checkout is unmodified. The [upstream licence](https://github.com/FreeCAD/OndselSolver/blob/4be80eef02a3486cda0d78f3ccbb308d207a9639/LICENSE)
is LGPL-2.1. Keep that notice and matching source/build materials with any distributed
native helper; a static-linked release also needs the applicable relinking materials.
Distribution is a separate packaging gate, not something this local build proves.

**PlaneGCS:** reference release FreeCAD 1.0.2, commit
[256fc7eff3379911ab5daf88e10182c509aa8052](https://github.com/FreeCAD/FreeCAD/tree/256fc7eff3379911ab5daf88e10182c509aa8052/src/Mod/Sketcher/App/planegcs).
This is a reproducible reference version, not a claim about the latest FreeCAD release.
The [GCS.h notice](https://github.com/FreeCAD/FreeCAD/blob/256fc7eff3379911ab5daf88e10182c509aa8052/src/Mod/Sketcher/App/planegcs/GCS.h)
says LGPL version 2 or later. Preserve each source/dependency's own notices.

## Reproduce the Ondsel build

Run from the repository root, using an existing Visual Studio 2022 C++ installation:

```powershell
git clone https://github.com/FreeCAD/OndselSolver.git spikes/constraints/vendor/ondsel
git -C spikes/constraints/vendor/ondsel checkout 4be80eef02a3486cda0d78f3ccbb308d207a9639
node spikes/constraints/build-ondsel.mjs
```

If the checkout already exists, skip cloning. The script checks the exact commit and
does not download or install dependencies. Pass a different existing CMake executable
as the first argument when needed. Node orchestrates the build; no PowerShell script
execution-policy change is required. The tested build uses CMake 3.25.1-msvc1, MSVC 19.35.32215.0 and Windows
SDK 10.0.22000.0. It disables upstream tests and upstream main: tests would fetch
GoogleTest, and the upstream main contains developer-specific absolute file paths.

The script first builds the official static library, then links our small
`ondsel/probe.cpp` fixture executable against it. `ondsel/run.mjs` asserts actual
constraint residuals and restart behavior; it does not just inspect the exit code.
All build products stay under `spikes/constraints/build`.

To repeat the Electron runtime check in a fresh PowerShell:

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& node_modules/electron/dist/electron.exe spikes/constraints/ondsel/run.mjs
```

`dumpbin /dependents` identifies MSVCP140.dll, VCRUNTIME140.dll,
VCRUNTIME140_1.dll and Windows UCRT/kernel dependencies. A clean Windows distribution
must account for those runtime files. No redistributable installer was run here.
There is no Node native-addon ABI dependency in this process-based route.

## Ondsel integration limits found

1. `ASMTAssembly::solve()` returns `void`; `runKINEMATIC()` catches
   `SimulationStoppingError`. The inconsistent fixture even removes redundant
   constraints and returns normally despite a 0.1 m gap. A product adapter must check
   every requested constraint's residual and finite output before committing any pose.
   The spike's position/axis checks cover its bounded fixture vocabulary, not all
   upstream joint types or a general conflict-ID API.
2. An initial attempt to load upstream `testapp/fourbar.asmt` using
   `assemblyFromFile()` in the Release build terminated with Windows status
   3221225477 (access violation). Source inspection also finds input-consuming calls
   inside `assert(...)`, including the Assembly-line read, which disappear with
   NDEBUG. The passing four-bar fixture constructs the same kind of closed mechanism
   directly through the C++ API and does not depend on that file parser. The optional
   `legacy-fourbar <path>` probe mode remains to reproduce the failed path. Do not
   expose arbitrary ASMT loading as a supported feature.
3. A safe next product route is a replaceable native helper accepting a bounded,
   validated request from the server. Translate mm/degrees to an explicit solver
   convention, compute in a private snapshot, return solved transforms plus checked
   residuals, and commit through project commands only if the source revision still
   matches. Bad geometry, invalid IDs, nonfinite values and unsupported constraint
   types must fail before entering the native engine. The current probe is a fixture,
   not that product helper or a production request protocol.
4. Closed-loop assemblies cannot be handed silently to the current tree-based MJCF
   exporter. Their simulator mapping or an explicit unsupported-model diagnostic is
   still required before enabling them in the product.

## Original native PlaneGCS route: dependency finding

FreeCAD's five solver translation units (GCS.cpp, Geo.cpp, Constraints.cpp,
SubSystem.cpp, qp_eq.cpp) depend on Eigen, Boost and FreeCAD integration headers.
GCS.cpp includes `Base/Console.h`, `FCConfig.h` and
`boost_graph_adjacency_list.hpp`; exported headers include `SketcherGlobal.h` and
`FCGlobal.h`. The original native source is not itself a standalone JS package.

The existing dependency probe finds Boost 1.82 at
`D:/anaconda3new/Library/include`, but `Eigen3_DIR-NOTFOUND`, and exits 1:

```powershell
& 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe' -S spikes/constraints/planegcs -B spikes/constraints/build/planegcs -G 'Visual Studio 17 2022' -A x64
```

Eigen alone is insufficient: `FCGlobal.h` imports QtCore, `Base/Console.h` imports
fmt, and authentic FreeCAD Base implementation also reaches Python/PyCXX, QtCore,
Boost, XercesC and zlib. Existing Anaconda Qt/fmt headers were found; no usable
FreeCADBase binary was found in the checked installations. No substitute Base API
was written. No large FreeCAD/LibPack download or native PlaneGCS build was attempted.
`emcc` is absent from PATH, so a local Emscripten rebuild also remains untested.

## PlaneGCS WASM: executed route

Use exact version **`@salusoft89/planegcs` 1.3.0**, an existing third-party FreeCAD
port maintained by Salusoft89. It is not an official FreeCAD npm publication. Its
[published gitHead](https://github.com/Salusoft89/planegcs/tree/9d26baef0b240fe0eef4186d4e5e5e66ec3620b7)
is `9d26baef0b240fe0eef4186d4e5e5e66ec3620b7` (2026-10-05). The source's
[recorded FreeCAD pin](https://github.com/Salusoft89/planegcs/blob/9d26baef0b240fe0eef4186d4e5e5e66ec3620b7/planegcs/commit.txt)
is `5f8eac49f31626354ee69bf40616bac801ca5560`. The npm lock records the tarball
integrity. The shipped `.wasm` is 484,003 bytes with SHA-256
`af9d1874fc895726bd267703a698a86c82d35b7415a02fe5184ebf65ddbc04af`.

The port owns its compatibility adaptation: its
[update script](https://github.com/Salusoft89/planegcs/blob/9d26baef0b240fe0eef4186d4e5e5e66ec3620b7/planegcs/update_freecad.sh)
rewrites FreeCAD logging/export includes, removes QtCore inclusion, adjusts algorithm
initialization, and changes async handling. We consumed the published package without
modifying its solver or inventing a replacement. Rebuilding the published WASM from
that source has **not** been verified here. The repository is active and not archived;
it remains a small third-party binding project, so keep our adapter independent.

Licensing metadata differs: the package manifest says `LGPL-2.0-or-later`; the
installed [LICENSE](https://github.com/Salusoft89/planegcs/blob/9d26baef0b240fe0eef4186d4e5e5e66ec3620b7/LICENSE)
is LGPL 2.1, and the update script carries a 2.1-or-later notice. Record and preserve
all applicable FreeCAD and port notices. Distribution still needs corresponding
source/build materials and an explicit package review; this spike does not settle
the upstream metadata inconsistency. Keep the `.wasm` separate and replaceable.

Reproduce from the repository root, without changing the root package:

```powershell
npm ci --prefix spikes/constraints/planegcs-wasm --ignore-scripts --no-audit --no-fund
node spikes/constraints/planegcs-wasm/probe.mjs --output spikes/constraints/evidence/planegcs-wasm-node.json
node spikes/constraints/planegcs-wasm/run-electron.mjs
```

The Electron runner waits for the child process and propagates a failed exit code.
All fixture checks use the real WASM engine and assert numerical output, DOF and
diagnostics. Length tolerance is 1e-6 mm; angle tolerance is 1e-8 rad.

| Executed fixture | Node and Electron result |
| --- | --- |
| Four shared points, four lines, origin anchored, horizontal/vertical constraints, 40x20 dimensions | Success; DOF 0; maximum coordinate error 0 mm |
| Edit named width to 50 without rebuilding IDs | Success; DOF 0; maximum coordinate error 0 mm; geometry and constraint IDs unchanged |
| Remove height dimension | Success; DOF 1 |
| Width 40 plus incompatible width 50 | Failed status 2; DOF -1; exact conflicting IDs `13`, `15`; no solution applied |
| Anchored circle, radius changed from 4 to 6 | Success; DOF 0; radius error 0 mm |
| Fixed baseline 20, second line length 10, included angle pi/3 | Success; DOF 0; endpoint error 2.842170943040401e-14 mm; angle error 0 rad |
| 100 clear/rebuild/edit/solve cycles following the conflict | All pass; maximum coordinate error 0 mm |

Measured initialization was about 6–10 ms; the whole fixture suite about 27–40 ms.
These are single local measurements, not a performance guarantee. Every solver is
explicitly destroyed in `finally`. The 100-cycle result establishes bounded repeat
behavior, not absence of leaks in arbitrary geometry or a long-running application.

## Proposed bounded product API and remaining gates

Place a small adapter behind the server's sketch interface, preferably in a worker
with a time limit. Load the package as an external dependency so its JS finds the
adjacent `.wasm`; default initialization worked in both Node runtimes here. No Qt,
FreeCAD application, native addon ABI, or compiler is needed on this tested path.

The verified package calls are:

```js
const wrapper = await make_gcs_wrapper();
try {
  wrapper.push_primitives_and_params(snapshot);
  const status = wrapper.solve();
  const dof = wrapper.gcs.dof();
  const conflicts = wrapper.get_gcs_conflicting_constraints();
  // Accept only Success (0), no conflicts, and validated finite residuals.
  // Converged (1) only minimizes error; it does not establish a valid solution.
  if (status === SolveStatus.Success && conflicts.length === 0) {
    wrapper.apply_solution();
    const solved = wrapper.sketch_index.get_primitives();
    // Validate and map stable IDs; commit only against the source revision.
  }
} finally {
  wrapper.destroy_gcs_module();
}
```

The adapter should expose `solve(snapshot) -> {status, dof, conflicts, redundant,
partiallyRedundant, geometry, residuals}` with project IDs preserved through an
explicit local mapping. Geometry dependencies must be pushed before references.
Use `set_sketch_param(name, value)` for dimension changes and `clear_data()` for
topology changes; the model remains authoritative. Never apply conflict, invalid,
nonfinite, expired-revision or unsupported results. Only the command layer commits.

The initial product vocabulary should cover only verified points, lines, circles,
horizontal/vertical, distance, radius and included-angle constraints. Public exports
also include coincident, tangent and advanced curves, but they have not all passed
our acceptance tests. The port README documents gaps for some non-driving dimensions,
temporary constraints and multithreaded QR; do not advertise every binding as complete.

Not checked: product adapter/model migration, worker cancellation/timeouts, production
bundling and clean-machine launch, long-lived memory, all curve/constraint types,
real robot assemblies, UI interaction, or source-to-WASM reproducibility.
