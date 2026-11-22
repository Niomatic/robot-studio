## 7. Working rules for agents

- Run `npm run typecheck` before you say something is done. Run the app and look at it
  (or call the MCP tool `capture_view` and look at the image it returns) before you say
  a UI change works — and before you say the owner's window is showing anything.
- `npm test` runs the headless tests (core logic and an MCP end-to-end run on a private
  server). New logic gets a test there. `npm run mcp:smoke` checks the *running* app;
  keep both passing.
- Do not add a dependency for something that is 30 lines of code.
- Do not rename part ids, command types, or MCP tool names without the owner's say-so —
  saved projects and agents depend on them.
- Never commit, push, or delete user data unless the owner asks. That includes every
  file in the app's `projects` folder — **also demo projects a test created**: the owner
  may have opened and edited one. (An agent deleted a superseded demo file on
  2026-11-13 that had been modified after the test wrote it. Do not repeat this.)
- `npm run mcp:smoke -- --demo` switches the running app to a new project. Do not run
  it while the owner may be working in the window; the read-only `npm run mcp:smoke` is
  always safe.
- When the owner states a new requirement or preference, record it in section 1.
- **"Evaluate" means: bring `docs/progress-report.html` up to date** (brief 87). The
  page works out every percentage from the milestones in its `REPORT` data — a number
  is never typed in. Re-score each milestone against the code and the tests as they are
  (run the tests, count, look — not from memory, and never upward without evidence);
  when the goal needs something the list does not hold, add the milestone rather than
  let the list flatter the number; update the facts; append a snapshot to `history`
  (date, commit, the overall figure and each area's) and keep the old ones; then look
  at the page in both themes. Tell the owner what moved and why.

- After changing `src/core/samples`, the catalog parts a sample uses, or the package layout, run
  `npm run samples` — the app opens the samples from `samples/`, not from the code.
- **The checkout is shared, a commit is not.** Several agents work in this one folder,
  and their uncommitted work sits in the same files. Asked to commit, commit your own
  work only: add your own files, and for a file you share stage `HEAD` plus your lines
  (write that content as a blob: `git hash-object -w --path=<file>`, then
  `git update-index --cacheinfo`) — the working tree is never touched. Check what you
  staged on its own before committing: `git checkout-index -a --prefix=<scratch>/`,
  link `node_modules` and `eda/node_modules` into it, type-check and run the tests
  there. Remove those links as links (never `rm -rf` a folder that holds one: it
  empties the real `node_modules`). Commit 25d300f was made this way.
  Where two agents add at the same place of a file (the briefs in section 1 are such a
  place) one hunk holds both: read the headings of what is staged before committing —
  on 2026-11-14 the other agent's briefs 73–75 had been written right under 71 and 72.
- **Write the AGENTS.md part of a change after rebasing onto `main`.** The briefs, the status rows, `_Last updated` and the
  Tests row are where every agent adds: commit the code on the worktree's branch, rebase it, and only then write this file on
  top of main's — the number of the next brief is main's too (and the main checkout's working file may hold a newer one).
- **Finished work in a worktree goes to `main` and into the main checkout** (brief 103).
  Commit it on the worktree's branch, rebase it onto the local `main` (other agents commit
  there too) and type-check and test it there. Check that a fresh clone of that commit
  builds: `git clone` it into a scratch folder, `npm ci`, type-check, test. Then bring it
  into `D:\Robot-Studio` without touching the other agents' uncommitted work. For each file
  the commit changes, three-way merge the working file, `main`'s version and the commit's
  (`git merge-file -p`), write the result to a temporary file and rename it over the
  working file. Then set those paths in the index to the commit's blobs
  (`git update-index --cacheinfo`) and move `main` with
  `git update-ref refs/heads/main <commit> <old>`. A worktree session cannot edit
  `D:\Robot-Studio` with the editor (a guard refuses), which is why these steps are git
  commands. Push when the owner asks (brief 26).
  Check that `main` is still the commit you merged against **right before writing the
  files**, not only at `update-ref`. Other agents merge into the same checkout. On
  2026-11-15 `main` moved between a dry run and the write: `update-ref` refused, as it
  should, but the files written from the stale dry run had already replaced two files the
  other merge had just brought in. The repair: rebase, merge each working file with the
  stale commit's blob as base and the rebased blob as theirs, and set the index again.

---

