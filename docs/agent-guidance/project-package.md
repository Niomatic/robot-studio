## 6d. The project package (briefs 90–93)

The standard is `docs/project-format.md`; read it before touching how a project is saved.
What was decided, and what has to stay true:

- **One model, told in files.** The project in memory is still one document (principle 1).
  `packProject` (`src/core/package/pack.ts`) tells it as the files of the package and
  `unpackProject` reads them back; `unpack(pack(p))` is `p`. A part is listed once, in
  `mechanical/assembly.json`; what belongs to another concern (its symbol, its route as a
  wire, its build target) is kept in that concern's folder **by part id**, never as a second
  copy of the part.
- **The manifest names every file, and a reader goes by it alone.** Each entry says what the
  file `holds` (project keys, fields of parts, a motion, a module, a source file, an asset).
  The reader needs no table of paths, so the layout can grow: a new key gets a new file in
  `pack.ts` and older packages still open. A key nobody gave a file is kept in the manifest's
  `settings` — nothing is ever dropped by the package layer; `normalizeProject` remains the
  one gate for what a project may contain.
- **Nothing outside the folder.** Imported STEP files are in `assets/models` (they used to be
  in the app's data folder), and `library/` carries a copy of every standard part in use.
- **Two kinds of file the project only names.** An imported model (`holds: "asset"`) and a file
  of an extension (`holds: "file"`, brief 133) are bytes on disk that the project document does
  not carry: it lists them, a save never rewrites them, and they are not in the undo history. A
  file of an extension keeps its own path under `extensions/<id>/` and is written only by
  `ExtensionService`; `ProjectStore.adopt` takes such files for a project built in memory (the
  sample's generator), and `openCopy` and the archive carry them like the rest.
- **The library is live.** The app uses its own definition of a standard part when it has one
  of that id and the package's copy when it has not (`ProjectStore.carry`); every save
  refreshes the copies. Pinning a project to its own copies is an open question for the
  owner — it would make a project independent of the app's version, and would also mean a
  catalog fix no longer reaches open projects by itself.
- **Samples are packages** in `samples/`, found by listing that folder; the app has no list
  of them. They are opened as copies with an identity of their own.
- **Never lose a project to a bad read.** A package that fails to load is refused whole and
  the folder is left exactly as it was; an empty project is never saved into it.
- **Merging with work that changes the schema** (section 7, the shared checkout): new keys of
  `Project` and new fields of `PartInstance` need nothing to be saved — give them their file
  in `pack.ts` when they belong to a folder. `store.ts`, `http.ts` (`FileKind`, the
  `project.*` methods) and `SolidService.assetsFor` / `importStep` were rewritten for the
  package: keep the package's version of the load / save path when resolving a conflict.

---

