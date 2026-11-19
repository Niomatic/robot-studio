# Robot Studio add-ons

An add-on is something Robot Studio does that is **not everybody's**: one maker's printer, a machine's controller, a
file format — code that would make the app heavier for all the people who never need it. It is not part of the app.
It is installed on a computer when the person there needs it, and loaded only then.

## The three layers

| Layer | What goes there | Where it lives |
| --- | --- | --- |
| **The app** | What every robot needs, and the contracts everything else plugs into: the workshop, slicing through a slicer, a file handed to a printer through a link, looking for printers on the network. | The app itself. |
| **Programs** | A program the studio only runs: a slicer, a compiler, KiCad. | Outside the app: downloaded where it is used, a pinned release checked against its SHA-256, after the person's yes (`src/server/slicer/releases.ts`, `src/server/firmware/releases.ts`). |
| **Add-ons** | Code that is one maker's alone, or heavy and not universal. | This folder, or any address that publishes one like it. Installed into the data folder, on need. |

Before adding machine-specific code to the app, ask which layer it is. A printer's link that only one maker's printers
speak is an add-on; a slicer is a program; "send a file to a printer" is the app.

## What an add-on is

A folder with a manifest and code:

```
bambu-lab/
  addon.json     the manifest
  index.mjs      the code: an ES module that exports activate(host)
```

and a source lists its add-ons in `index.json`. This folder is such a source: it can be published as it stands — at an
https address, or as a GitHub repository — and added in Settings → Add-ons. The add-ons in the copy of this folder
that sits beside the app are offered there too ("Beside Robot Studio"): offered, not installed.

### The manifest (`addon.json`)

| Field | |
| --- | --- |
| `format`, `formatVersion` | `"robot-studio-addon"`, `1` |
| `id` | Publisher and name in lowercase: `robotstudio.bambu-lab`. Never changes. |
| `name`, `version`, `description` | What the person is shown. The version is three numbers; a higher one is offered as an update. |
| `publisher`, `license` | Optional. |
| `host` | The version of the host contract the code is written for (now `1`). An add-on for a newer contract is refused. |
| `main` | The `.mjs` file that is loaded. |
| `files` | Every file of the add-on with its `bytes` and `sha256`. What is installed is what the manifest describes, to the byte; a file changed after it was installed is not run. |
| `provides` | What the add-on brings, **as data** (below). |

`npm run addons` seals this folder: it writes the size and SHA-256 of every listed file into each manifest and writes
`index.json` from the manifests. Run it after changing an add-on; the tests fail while the folder is not sealed.
`.gitattributes` keeps `addons/` byte for byte.

### What it brings is declared, not coded (`provides`)

A window never runs an add-on's code. What the window draws of an add-on, and what the core checks by, is declared
in the manifest; the code runs in the server only.

`printerLinks` — ways a sliced file reaches a printer:

```json
{
  "kind": "bambu",
  "label": "Bambu Lab (LAN)",
  "what": "a Bambu Lab printer on the local network: …",
  "reach": "host",
  "example": "192.168.1.60",
  "key": { "label": "Access code", "hint": "As the printer's screen shows it", "required": true },
  "canStart": true,
  "startNeeds": "what starting a print from here takes of the printer",
  "finds": "how its printers show themselves on the network",
  "fields": [
    { "key": "serial", "label": "Serial number", "hint": "…", "pattern": "^[A-Za-z0-9]{8,24}$" },
    { "key": "ams", "label": "AMS", "kind": "list", "item": "Slot", "max": 16, "of": "material", "hint": "…" }
  ]
}
```

- `reach` is `"host"` (a bare address of the local network) or `"web"` (a web address there). An add-on cannot reach
  beyond the local network, and cannot take the place of a link of the app (`folder`, `prusalink`, `octoprint`,
  `moonraker`).
- `key` is the secret the printer asks for. The person enters it in the window; the server keeps it apart from the
  workshop and hands it to the add-on only while a file is sent to that printer. It is never shown to an agent.
- `fields` is what else a link holds: a line of text (with an optional `pattern`), or a short `list` of them. The
  window draws them, the core validates them, agents set them as `link.fields`.

### The code, and the host contract

```js
export function activate(host) {
  host.printerLink({
    kind: 'bambu',                         // a kind the manifest declares
    async send(job) { … return { file, note }; },
    async find(waitMs) { … return [{ kind, name, address, fields, says }]; },   // optional
    says(link, about) { … return 'one sentence'; },                            // optional
  });
}
```

`src/server/addons/host.ts` is the contract, with every type. An add-on gets nothing but what the contract hands it:
no project, no file of the person's, no key but the one of the printer a file is being sent to.

- Plain JavaScript (`.mjs`) on Node's own modules. There is nothing to build and no `node_modules`: an add-on is
  loaded as it is installed.
- `activate` has ten seconds; it registers a driver for every kind the manifest declares, and for nothing else.
- A driver says what goes wrong in words a person can act on (`throw new Error(…)`), and what the person has to know
  of a success in `note`.

### A new kind of thing an add-on can bring

Today an add-on brings printer links. A machine controller, a file format, a slicer adapter are added the same way,
without changing what exists:

1. the declared half — a key of `AddonProvides` in `src/core/addons.ts`, validated there;
2. the coded half — a method of `AddonHost` and its driver type in `src/server/addons/host.ts` (add, never change; raise
   `ADDON_HOST` when an add-on has to be able to tell);
3. the service of the app that uses it asks `AddonService` for the driver, as `PrinterService` does;
4. what the window shows of it is drawn from the declared half.

## What is promised, and what is not

- An add-on is a **program**: once installed it runs on the person's computer with the studio's own rights. There is
  no sandbox and no signature. It is installed by the person, in the window — or by an agent's request, which waits
  for the person's yes and can only name an add-on of a source that is already there, never an address.
- Every file is held to the size and SHA-256 its manifest gives, before it is written and again before it is
  loaded. That guards against a damaged or half-fetched file, not against a publisher one should not have trusted.
- An update that cannot be loaded leaves the version that was there. Taking an add-on out removes its files; a
  printer keeps the link it had, which cannot be used until the add-on is installed again.
- No address is built into the app: until one is named, add-ons are offered from the folder beside the app and from
  the addresses a person adds.
