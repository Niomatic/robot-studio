# Robot Studio project versioning

Assessment and implementation plan for brief 218 · 2026-11-20

## Decision

One Git commit captures one complete robot revision. A change to a board can
require a matching schematic, board model, firmware and assembly change. The
commit keeps them together under a single project manifest.

Use the installed Git command (2.28 or newer for local history, 2.29 or newer for Fetch and Pull).
The studio creates one opt-in, standard bare Git repository in
`.robotstudio/versions.git` inside the project folder. The active project is edited
by the existing store. Git receives exact package bytes and owns committed history.
Moving the whole folder moves its local history with it. A normal `.robotstudio`
export carries one project revision. Clone loads a remote branch into a new project
folder through the package reader. VS Code's open-source Git extension also calls
the installed Git command. Robot Studio uses its own Project surface and captures
the full robot package before invoking Git. [VS Code Git extension source](https://github.com/microsoft/vscode/blob/main/extensions/git/src/git.ts)
· [Git for Windows](https://gitforwindows.org/).

| Approach | Assessment |
| --- | --- |
| Git at the live package root | Familiar CLI workflow. Today, checkout and pull can race autosave, package caches and design jobs. A parent repository can also capture another project's files. |
| Managed bare Git repository | Standard Git trees, commits, refs and future remotes. A checkpoint writes only Git metadata. Checkout and validation can happen in a disposable folder before touching the live project. **Chosen.** |
| Custom snapshots or commits of exported ZIPs | Preserve versions but lose a practical file-level diff and normal branch and remote workflows. |
| Browser Git library or provider APIs | Useful in other deployments. This browser UI already uses the same local Node server as Electron and MCP. Native Git gives the three surfaces one implementation and the same HTTPS and SSH transports. |

Autosave persists the current project. Undo edits it. A checkpoint records the
model at the instant the request was accepted. A subsequent edit, including an
agent edit, stays in the live project for the next checkpoint.

## What the current package contains

| Evidence | Versioning implication |
| --- | --- |
| `docs/project-format.md`, `src/core/package/pack.ts`, `src/core/package/unpack.ts` | `project.rsproj` plus its manifest entries is a portable source tree. Preserve entry order and exact source bytes. New package kinds need no Git path table. |
| `mechanical/assembly.json`, `mates.json`, wires and motions | Relationships use stable part and port references. Review a part change together with affected constraints, wiring and motions. |
| `electrical/schematic/`, `electrical/pcb/board.json`, `electrical/boards.json` | The primary board's copper lives in `board.json`. Secondary boards can still be embedded in `boards.json`. Diff by board ID and keep the format unchanged in V1. |
| `code/<controller id>/`, `custom/`, `library/` | Firmware is real text. Custom designs and library definitions are part of a checkpoint. The running app can prefer newer local catalog definitions over the copies. Reproducible CAD and EDA output also requires matching library definitions and toolchain versions. |
| Manifest references to models, images and extension files | Include exact binary bytes. Missing files fail a checkpoint even when the regular project reader can show part of the project. Old files left on disk and unlisted output stay outside the tree. Extensions remain data until execution is separately authorized. |
| `agent/annotations.json`, firmware and extensions | These contents may be private. Remote publishing should show what will leave the machine. App settings, approvals, credential stores, logs and unlisted build artifacts are outside the tree. |
| `ProjectStore`, `PackageFolder` | Autosave is debounced and caches written bytes. It can leave files after deletion, and its errors are logged. Capture packed model data plus the required physical files directly. Keep Git checkouts away from the live project. |

The shipped manifests give these sizes for their listed files.

| Project | Files | Total bytes | Largest file |
| --- | ---: | ---: | ---: |
| Hexapod H1 | 75 | 1,506,705 | 845,841 bytes |
| Tripod T2 | 90 | 813,025 | 122,478 bytes |

These fixtures fit ordinary Git. Large STEP and mesh files, simulator assets and
model weights need a size check before publication and possibly an explicit
Git LFS policy. Providers can have different limits and LFS settings.
[GitHub large files](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
· [GitLab LFS](https://docs.gitlab.com/topics/git/lfs/).

## Work packages

Each package names its file boundary, dependencies and acceptance gate.
UI and MCP use the same service. Standard Git transport works across providers.

| Package | Owns | Depends on | Acceptance gate |
| --- | --- | --- | --- |
| V1a · Project capture | `src/server/store.ts`, `src/server/package/snapshot.ts` and package tests | Format 1 | Capture every manifest entry. Include unsaved model edits. Missing inputs and unsafe paths fail. Leave unlisted content and the live files alone. |
| V1b · Local Git | `src/server/versioning/GitRepository.ts` and native tests | V1a contract | An opt-in repository starts empty. Create two checkpoints and list them from a fresh service. Verify exact blobs and deletions with Git. Byte-identical contents reuse HEAD. Projects have independent histories. |
| V1c · Project and agent | `src/server/versioning/ProjectVersioning.ts`, `mcp/versionTools.ts`, additive entries in `http.ts` and `mcp.ts`, `features/project` | V1a, V1b | Project → Versions enables and records history. MCP lists and writes the same history. A stale project revision is refused. The rest of the studio works without Git. |
| V2 · Inspect and recover | `src/server/versioning/changes/`, version read and recovery tools, Project diff and history UI | V1 | Working and historical file comparisons cover mechanics, nets, PCB, code and assets. A revision opens as an independent validated project. Engineering-entity comparisons remain a separate addition. |
| V3 · Publish and clone | `src/server/versioning/remotes/`, Project remote controls and MCP | V1, V2 validation | Preview commit, remote and destination branch. Publish on explicit request. Clone to an independent folder, validating its manifest and assets. The Git transport is exercised against a disposable bare remote. Hosted HTTPS and SSH login remain to be verified. |
| V4 · Branches and incoming updates | `src/server/versioning/workspace.ts`, integration tests and Source Control UI | V2, V3 | Create and switch local branches and apply a clean fast-forward with revision and file checks. Preserve working files on a failed update and report divergent history. |
| V5 · Engineering merge and releases | `src/core/versioning/merge/`, approval and release tools, comparison UI | V4 | Three-way merge validates cross-domain references and surfaces conflicting IDs, deleted dependencies and changed binaries. A release tag identifies the commit used for fabrication, firmware and training outputs. |

### Project Explorer and Git

The [Project tabs mock-up](project-explorer-git-mockup.html) shows the separate
Explorer and Git tabs, keyboard navigation and file and folder context menus.
Explorer keeps its tree and preview, with a contextual command to open the
related studio workspace or reveal the actual package entry in Windows Explorer.
Git keeps Commit, History and Remote together in its own view.

The integrated browser run checked tab switching, preserved Explorer selection
and expansion, native Git commit and history, and navigation from a board to PCB
in both themes. The Windows Explorer request was tested with a recording desktop
hook for both files and folders. The focused regression run passed 71 tests.

### Git workflow

The interactive [Git setup mock-up](project-git-setup-mockup.html) shows the setup
workflow and the top project menu in both themes. The original [Source Control design](project-source-control-mockup.html)
also illustrates History, the remote dialog and publication review.

1. Open **Project → Git → Commit** and choose **Initialize Git**. The studio
   checks for installed Git and initializes this project's managed history. The
   setup flow shows progress through initialization and the first local commit.
2. Review the files and choose **Create first commit**. The message starts with
   an editable default. **Commit** shows added, modified and removed files with
   available diffs. **Commit all** holds the complete design
   package, including STEP and other binaries.
3. **History** shows the ID, message, author and date. Select a commit for a
   comparison with its parent or to open an independent copy. Use the branch
   selector to create a branch or switch between existing local branches.
4. Connecting a remote is optional for local history. For initial publication,
   create an empty repository on the Git host. Open **Project → Git → Remote**,
   choose **Connect remote**, pick GitHub, GitLab, Bitbucket, Azure Repos or Other Git,
   and paste its HTTPS or SSH clone URL. **Test connection** checks repository
   access and reports available branch information. Git Credential Manager
   handles HTTPS sign-in on Windows when the host asks. OpenSSH uses the user's
   configured key and trusted host entry. Hosts can allow anonymous reads.
5. **Publish first commit** opens a review of the destination, branch and full
   commit ID. **Check push access** uses Git's dry-run operation. **Push commit**
   is the action that publishes. From a connected project, **Fetch** updates
   incoming history and **Pull** can apply a fast-forward to a clean project.
6. **Clone project…**, beside **Open project…** in the top project menu, opens a
   remote Robot Studio package in a new local folder.
7. MCP agents use `get_project_versions` to obtain the project ID and live
   revision and call the corresponding tools in `src/server/mcp/versionTools.ts`.
   `test_project_git_remote` gives the same access and dry-run check as the dialog.
   An agent's Push asks the user to approve that exact commit and destination.

History begins on `main`. Checkpoints preserve complete bytes, including
saved metadata. A later engineering comparison can omit timestamp-only changes
from its default view while retaining the exact saved bytes. A valid global
Git name and email identify the author, with a Robot Studio identity as the
fallback. Commits preserve already-tracked ordinary files outside the robot
manifest, such as a repository README, and existing executable modes. The
studio manages the bare repository's configuration.

### Remote collaboration and remaining limits

- Read manifest-listed blobs without applying Git checkout filters or executing
  project code. Validate them with the package and model readers. Large files are
  listed in Changes even when a textual preview is too large. Installed projects
  require actual binary files. LFS hydration is separate work.
- Use a named remote with HTTPS or SSH and Git Credential Manager or the user's
  SSH agent. Keep secrets out of project files, URLs, MCP arguments and logs.
  Verify the final push URL after Git's rewrite rules. Push an explicit ref and
  handle a non-fast-forward rejection without rewriting history.
  [Git push](https://git-scm.com/docs/git-push) · [GitHub remotes](https://docs.github.com/en/get-started/git-basics/about-remote-repositories)
  · [GitLab Git access](https://docs.gitlab.com/topics/git/clone/).
- Show project contents in the publication preview, including notes, firmware
  and extensions. Bind approval to the checked commit, remote and branch. Report
  authentication and provider failures without collecting credentials in the studio.
- Branch switching and fast-forward Pull require the live model and the saved
  package to match the current commit. Apply a validated candidate after confirming
  the same active project revision, write the manifest last, and restore prior
  bytes if activation fails. Reset Undo and invalidate project extension trust
  after replacing work at the same path. Divergent history can be inspected or
  opened as a copy. Resolve merges externally until the engineering merge UI exists.
- Firmware can use line-based merge. Assembly and board files need stable IDs
  and ownership. Detect ID collisions, delete/modify conflicts and broken
  references before normalization can drop them. Pin library definitions and
  identify toolchain versions for reproducible manufacturing releases.

### Git in the top bar and the Source Control window (brief 271)

- **Top bar.** A Git button sits beside the theme and Settings. Its badge counts the uncommitted files, read
  1.5 s after edits settle; a dot marks commits to push or pull. Its panel shows the branch, the last commit with
  its author and age, the remote with its host's mark, commits to push and pull, when the project last fetched or
  pushed, the commit origin is at, and the working changes by area with their lines. Fetch runs from the panel.
  **Open Source Control** opens the window; **Set up Git** opens it on a project without history.
- **Source Control window.** The view `source-control` shows the Project place's Git tab by itself. Agents open it
  with `open_window {"sourceControl": true}`.
- **Engineering areas.** `src/core/versioning/areas.ts` assigns each package path to Mechanical (mechanical/,
  made parts in custom/, guides/, imported models), Schematic & PCB (electrical/, a board's module in custom/),
  Code (code/, controls/, extensions/), AI, Library or Project. Changes carry their `area`. With `stats: true`
  they also carry the lines added and removed: from `diff-tree --numstat` for a commit, and for working changes
  from one `git diff --no-index --numstat` over two scratch folders, the committed bytes read through one
  `cat-file --batch`. Files over the 2 MB diff limit and binary files have no line count.
- **Commit graph.** `project.version.graph` and MCP `get_project_git_graph` page through every local branch and
  the remote's tracked commit in date order, 100 commits at a time, with parents. `src/core/versioning/graph.ts`
  lays them out in lanes. History draws each lane in its own colour, the current commit as a ring, and labels the
  branch heads and `origin/<branch>`.
- **Last sync.** The remote status adds `syncedAt`, the time of the tracking reference that Fetch and Push rewrite.

Verification on 2026-12-01: `npm run typecheck`; the area and lane tests; the versioning end-to-end test now
counts lines for a commit and a working edit and reads the graph after a branch; the windows test opens and docks
Source Control. An isolated sandbox with a Hexapod H1 history (two branches, a simulated GitHub origin two
commits behind, edits in three areas) was inspected in dark and light themes at 1400 and 980 px: the top-bar panel,
the grouped changes with their diffs, and the graph. After a commit over MCP the badge cleared and the push dot
appeared. On that 468-part project the working change list took about 75 ms, the line counts about 130 ms more
in Git processes, and the graph about 225 ms. Hosted Fetch from the panel was not exercised against a real host.

## V1 verification

- 58 focused tests passed, covering package capture, native Git, UI/MCP requests,
  store history and recovery. Native Git recorded both shipped sample packages
  and each tree matched its manifest.
- An isolated headless browser enabled history, recorded a checkpoint, and
  showed the result in both themes.
- A native Git push transferred a browser-created checkpoint to a disposable
  local bare remote. The two branch heads matched. Hosted authentication and
  in-app push and clone are V3 work.

## Connected workflow verification

- 75 focused tests passed. The whole workflow commits, pushes, clones, fetches,
  fast-forwards and switches branches against a disposable native Git remote.
  The fixtures check clean and dirty workflows, rollback, and preservation of
  a README maintained by a separate Git checkout.
- The H1 and T2 sample trees were committed and read back byte for byte against
  their complete manifests. The browser check exercised working and committed
  diffs, paged through 33 commits, switched branches, linked a URL and opened a
  prior revision as a copy. Dark and light modes were inspected.
- Hosted HTTPS and SSH account sign-in remain unverified. The remote tests cover
  transport-independent Git behavior and validate provider URL inputs.

## Guided setup verification

- The interactive mock-up was exercised in both themes before implementation.
  An isolated Edge run then checked the product's initial Git state, editable
  first commit, clean state, files and history, provider and protocol selection,
  Clone and publish dialogs, and keyboard dismissal and focus restoration.
- 75 focused tests passed. Native Git checked an empty and a populated remote,
  checked push access without updating refs, then pushed and cloned using
  temporary repositories. The MCP/renderer test also refused a URL with
  embedded credentials and checked activity redaction.
- Hosted sign-in and actual publication to hosted accounts were left for
  account-level verification. The running local server advertised
  `test_project_git_remote` through MCP.
