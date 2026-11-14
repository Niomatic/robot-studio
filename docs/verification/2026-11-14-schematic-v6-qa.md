# Schematic v6 isolated QA

Verified on 2026-11-14 against an immutable source copy in
`D:\Robot-Studio\.worktrees\verification-build`. The live checkout's `out` directory
and the owner's open project were not used for mutation tests or build outputs.

## Source identity

- Capture: `2026-11-14T13:12:55.018Z`; repository baseline
  `c973505c591d2eb6552741d8e63608fae8d2426b` plus the captured working tree.
- Inputs: 445 source/configuration/notice files, including all eight WebP hardware
  illustrations. Dependencies and native tools use the existing read-only junctions.
- SHA-256 before and after QA:
  `ddaa4a12f79924275f12dbdbd685fc4270e1efc40d321f87c560826a3f2df67b`.
- Snapshot drift: none. Frozen v6 schematic UI, domain, MCP and artwork source drift:
  none. Documentation changes are excluded from source identity.

The complete file manifest and per-asset hashes are in
`schematic-v6-qa-source.json`; command results and the root drift comparison are in
`schematic-v6-qa-result.json`.

## Results

| Check | Result | Duration |
| --- | --- | --- |
| Isolated TypeScript check | Passed | 3.43 s |
| Complete headless run | 414 passed; two environment-blocked files required the retry below | 111.74 s |
| Same-snapshot retry of only MCP e2e and LanguageWorkspace | 25 passed, no skips | 5.25 s |
| Isolated production build | Passed; all eight artwork outputs match their source bytes | 4.49 s |
| Consolidated unique test cases | **423 passed, 0 failed, 1 optional skip; 424 cases in 77 files** | Baseline plus targeted retry |

The initial Windows sandbox denied a temporary localhost connection (`EACCES`) and
temporary junction creation (`EPERM`). Only the two affected files were rerun with
host permission, without source or test changes. Their results replace those files'
initial results; all other complete-run results remain intact. This is consolidated
coverage, not a claim that the initial sandbox invocation exited successfully.

The sole remaining skip is the explicitly enabled real installed Arduino target
compilation-database test. Its installed-board context gate remains open.
`numTotalTestSuites=151` in the baseline JSON includes nested describe groups;
the actual test-file count is 77.

Raw evidence is preserved separately:

- `schematic-v6-qa-typecheck.log`
- `schematic-v6-qa-tests.log` and `schematic-v6-qa-tests.json`
- `schematic-v6-qa-delta.log` and `schematic-v6-qa-delta.json`
- `schematic-v6-qa-combined.json` (unique cases and retry provenance)
- `schematic-v6-qa-build.log`

The full run includes the unchanged strict 20-preview overview regression, layout
CAS/history/persistence checks, native KiCad hierarchy/device connectivity and the
generated H1 engineering tests. Native H1 retained all 30 exact net endpoint sets,
zero copper-clearance findings, 116 ERC findings and six DRC findings. Fabrication
files were generated; unresolved engineering findings still prevent certification
as ready to manufacture or as hardware validated.

## Concurrent root changes

The root source hash after QA was
`ecdf81b4996f99d6279059c80d44604177540df7855a02860d1ac211f2595ba1`.
Its seven changed paths belong to the external mechanical/sample work:

- `src/core/samples/hexapod/dims.ts`
- `src/core/samples/hexapod/index.ts`
- `src/core/samples/hexapod/kit.ts`
- `src/core/samples/hexapod/mechanics.ts`
- `src/core/samples/hexapod/parts.ts`
- `src/core/samples/hexapod/covers.ts` (new)
- `src/server/samples/hexapod.test.ts`

These changes were preserved. They were not resynchronised into the QA copy or
retested here. Full consolidated coverage and the build above apply to the immutable
pre-external-change snapshot. A0 separately repeated current-root typecheck,
diff-check and read-only live smoke after this drift; all passed, with 125 tools and
451 live parts. A0's actual browser evidence is in the main v6 verification report.
