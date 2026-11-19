import { z } from 'zod';
import { basename } from 'node:path';
import { slicePlan } from '@core/build';
import { printerLinkSpec, printerLinkSpecs } from '@core/printerLink';
import { PRUSASLICER, durationText, slicerName, slicerSpecs, twoCompensationText, xyCompensationText, type SliceResult, type SlicerCore } from '@core/slicing';
import { machinesFor, type Machine } from '@core/workshop';
import type { McpContext, ToolRegistrar } from '../mcp';
import { discoverPrinters } from '../printer/discover';
import type { AddonService } from '../addons/AddonService';
import type { PrinterService } from '../printer/PrinterService';
import type { SlicerService } from '../slicer/SlicerService';
import type { WorkshopService } from '../workshop/WorkshopService';
import { settleWithin } from './settle';

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(0)} MB`;

const CORE = z.string().max(24);

/**
 * MCP tools for slicing printed parts (brief 174): whether each slicer is there — PrusaSlicer, the app's own, and
 * those the added add-ons bring —, installing its program, the profiles a printer of the workshop is sliced with,
 * and slicing a part into G-code.
 */
export function registerSlicerTools(tool: ToolRegistrar, ctx: McpContext, slicer: SlicerService, workshop: WorkshopService, printers?: PrinterService, addons?: AddonService): void {
  /** How a sliced file reaches a printer; whether the key it asks for is kept — never the key. A kind whose add-on is not added says so. */
  const linkView = (m: Machine) => {
    const spec = printerLinkSpec(m.link!.kind);
    if (!spec) return { ...m.link, addOnMissing: `Its link is of the kind "${m.link!.kind}", which comes with an add-on that is not added on this computer: list_addons, install_addon.` };
    return { ...m.link, is: spec.label, canStartPrints: spec.canStart, ...(spec.key ? { keyEntered: !!printers?.withKey.includes(m.id) } : {}) };
  };

  /** The slicers that would come with an add-on that is offered and not added. */
  const moreSlicers = () => (addons?.state.offers ?? []).filter((offer) => offer.state === 'new').flatMap((offer) => (offer.provides.slicers ?? []).map((s) => ({ core: s.id, slicer: s.name, addon: offer.id, source: offer.source })));

  const { store, approvals } = ctx;

  /** A slice as an agent reads it, and whether the part or the printer's setup changed since. */
  const view = (r: SliceResult) => {
    const def = store.lookup(r.moduleId);
    const machine = workshop.state.machines.find((m) => m.id === r.machine);
    const now = def && machine ? slicePlan(def, machine) : undefined;
    return {
      module: r.moduleId,
      part: def?.name ?? r.moduleId,
      machine: r.machine,
      slicer: slicerName(r.core),
      profiles: { printer: r.printer, print: r.print, filament: r.filament },
      ...(r.time_s !== undefined ? { time_s: r.time_s, time: durationText(r.time_s) } : {}),
      ...(r.filament_g !== undefined ? { filament_g: r.filament_g } : {}),
      ...(r.filament_mm !== undefined ? { filament_m: Math.round(r.filament_mm / 10) / 100 } : {}),
      gcode: r.path,
      options: r.options.join(' '),
      ...(r.warnings.length ? { warnings: r.warnings } : {}),
      ...(r.plate ? { plate: r.plate, plateNote: workshop.state.machines.find((m) => m.id === r.machine)?.plate === r.plate ? 'The bed plate said to be on this printer (set_machine "plate"): the file is for that plate, and for no other.' : 'Nobody said which bed plate is on this printer, so the studio chose: the one its printer profile names, else the first the filament is printed on. OrcaSlicer heats the bed for it. Tell the person which plate the file is for; when they say which plate they print on, keep it with set_machine "plate".' } : {}),
      ...(r.material ? { material: r.material } : {}),
      ...(r.generic ? { generic: true, note: 'Sliced with a generic profile from the machine\'s own numbers: its speeds and start G-code are PrusaSlicer\'s defaults, not its maker\'s.' } : {}),
      at: r.at,
      upToDate: now?.key === r.key,
    };
  };

  tool(
    'get_slicer',
    {
      description:
        'The slicers of this computer, which turn a printed part into the G-code a printer runs: PrusaSlicer, the app\'s own, and any slicer an added add-on brings (OrcaSlicer comes so: for Bambu Lab and the many makers PrusaSlicer has no profiles of). For each: whether its program is installed and which version; then which profiles of which slicer each 3D printer of the workshop is sliced with, how each printer is reached, and the parts sliced since the app started, each with its print time, filament and whether it is still current. A slicer that is offered as an add-on and not added is named too (slicersAsAddOns).',
    },
    async () => {
      const state = await slicer.current();
      const one = (core: SlicerCore) => {
        const status = state.cores[core] ?? { available: false, installable: null, installing: false };
        return {
          core,
          name: slicerName(core),
          is: slicerSpecs().find((spec) => spec.id === core)?.what,
          installed: status.available,
          ...(status.version ? { version: status.version, path: status.path, installedByRobotStudio: status.managed } : {}),
          ...(status.available || !status.installable ? {} : { install: `install_slicer${core === PRUSASLICER.id ? '' : ` with core "${core}"`} downloads ${status.installable.file} (${megabytes(status.installable.sizeBytes)}) from ${status.installable.source}, checked against a pinned SHA-256, after the person's yes.` }),
          ...(status.lastFailure ? { lastFailure: status.lastFailure } : {}),
        };
      };
      return {
        slicers: slicerSpecs().map((spec) => one(spec.id)),
        ...(moreSlicers().length ? { slicersAsAddOns: moreSlicers(), slicersAsAddOnsNote: 'These slicers come with add-ons that are not added on this computer: install_addon (it waits for the person\'s yes), then install_slicer with its core for its program.' } : {}),
        which: 'PrusaSlicer is the first slicer: a printer is sliced with it unless its profiles name another (set_machine "slicer" with that slicer\'s core), and it makes the generic profile of a printer no slicer knows. A slicer of an add-on is there once its add-on is added and its program installed.',
        printers: machinesFor(workshop.state, '3d-print').map((m) => ({
          machine: m.id,
          name: m.name,
          ...(m.slicer ? { slicer: { core: m.slicer.core ?? 'prusaslicer', ...m.slicer } } : { slicedWith: 'a generic profile', note: 'It names no profiles of its maker, so it is sliced with a generic profile made from its own numbers (bed, height, nozzle, firmware) and PrusaSlicer\'s filament template for each material. Where a slicer has its maker\'s profiles (list_slicer_profiles with "query": the model\'s name — it looks in every installed slicer) set them with set_machine "slicer": they are tuned to it. A maker PrusaSlicer does not ship (Bambu Lab …) is in OrcaSlicer, which comes as an add-on: when it is missing, add it with install_addon (list_addons) and then its program with install_slicer core "orcaslicer". Do this yourself; do not ask the person what the printer is.' }),
          ...(m.slicer ? { materialsWithoutFilament: m.materials.filter((material) => !Object.keys(m.slicer!.filaments).some((k) => k.toLowerCase() === material.toLowerCase())) } : {}),
          // How a sliced file reaches it; whether the key its web interface asks for is kept — never the key.
          ...(m.plate ? { plate: m.plate } : {}),
          ...(m.link ? { link: linkView(m) } : { linkNote: 'Nothing says how files reach it yet: set_machine with "link", as the person tells you.' }),
        })),
        sliced: state.slices.map(view),
        anyPrinter: 'Every 3D printer of the workshop can be sliced for: with its maker\'s profiles where PrusaSlicer ships them, else with a generic profile from the machine\'s own numbers — standard G-code in the dialect of its firmware (Marlin, Klipper, RepRapFirmware). A file reaches any printer through a folder (its SD card or USB stick); PrusaLink, OctoPrint and Moonraker are uploaded to directly; a printer reached its maker\'s own way gets its link from an add-on (list_addons).',
        linkKinds: printerLinkSpecs().map((spec) => ({ kind: spec.kind, is: spec.label, what: spec.what, ...(spec.fields?.length ? { fields: spec.fields.map((f) => ({ key: f.key, is: f.label, ...(f.kind === 'list' ? { list: true } : {}), ...(f.hint ? { hint: f.hint } : {}) })) } : {}), ...(spec.key ? { asksFor: spec.key.label } : {}), canStartPrints: spec.canStart })),
        limits: 'PrusaSlicer moves every wall by one number (XY size compensation): a calibration that wants holes opened and outsides shrunk by different amounts is met half-way, and get_workshop says what stays off; a slicer with a number for each (OrcaSlicer, an add-on) meets both. One piece is sliced per file. send_to_printer hands a sliced file to its printer, after the person\'s yes.',
      };
    },
  );

  tool(
    'install_slicer',
    {
      description: 'Installs a slicer\'s program into Robot Studio\'s own tools folder: the pinned official release of PrusaSlicer (about 107 MB, from github.com/prusa3d/PrusaSlicer) or, with "core", of a slicer an added add-on brings — the release that add-on\'s manifest pins (OrcaSlicer: about 202 MB, from github.com/OrcaSlicer/OrcaSlicer) — downloaded and checked against its pinned SHA-256 before it is unpacked. It waits for the person\'s approval in the window, then runs as a background job (a few minutes). A slicer whose add-on is not added yet is added first: install_addon. Install another slicer when a printer of the workshop is one PrusaSlicer has no profiles of.',
      input: { core: CORE.optional().describe('Which slicer, by its id as get_slicer gives it; left out: PrusaSlicer') },
      write: true,
    },
    async (a) => {
      const core: SlicerCore = a.core ?? PRUSASLICER.id;
      const name = slicerName(core);
      const status = (await slicer.current()).cores[core];
      if (!status) throw new Error(`"${core}" is not a slicer of this computer. ${moreSlicers().some((more) => more.core === core) ? `It comes with an add-on that is not added: install_addon first (list_addons).` : `Slicers: ${slicerSpecs().map((spec) => spec.id).join(', ')}.`}`);
      if (status.available) return { installed: true, version: status.version, note: `${name} is there already.` };
      const pkg = status.installable;
      if (!pkg) throw new Error(`Robot Studio has no pinned ${name} build for this platform. Ask the person to install ${name} themselves.`);
      await approvals.require('install', `Install ${name} ${pkg.version}`, `An agent wants to download ${pkg.file} (${megabytes(pkg.sizeBytes)}) from ${pkg.source} into Robot Studio's data folder, to slice 3D-printed parts. The download is checked against a pinned checksum before it is used. ${name} is licensed ${pkg.licence}.`);
      const done = await settleWithin(slicer.install(core).then((s) => ({ installed: !!s.cores[core]?.available, version: s.cores[core]?.version })), `Installing ${name}`, 'get_slicer');
      return done;
    },
  );

  tool(
    'list_slicer_profiles',
    {
      description:
        'The profiles a slicer ships, to choose a printer\'s from — read from the slicer itself, so only profiles that go together are listed. "core" says which slicer, by its id (get_slicer): PrusaSlicer when left out. Step by step: with nothing, the vendors (makers of printers) it has profiles for; with "query", the printer models whose name matches ("ender 3", "mk4", "p1s") — in every installed slicer when no core is given, each answer naming its core; with vendor, its printer models and their variants (a variant is a nozzle: "0.4"); with vendor, model and variant, the printer profiles (each with the bed it says the printer has — compare it with the machine), the print profiles, and the filament profiles ("filter" narrows them: "petg"; "materials" asks for a suggestion for each material). Then keep the choice with set_machine "slicer": { core, vendor, model, variant, printer, print, filaments: { "PETG": "<a filament profile>" } } (core only for OrcaSlicer). A printer no installed slicer has a profile for is sliced for all the same, with a generic profile made from the machine\'s own numbers: nothing has to be chosen, and the person is not asked.',
      input: {
        core: CORE.optional().describe('Which slicer, by its id; left out: PrusaSlicer (a "query" then looks in every installed slicer)'),
        query: z.string().optional().describe('Words of a printer model\'s name, across all vendors'),
        vendor: z.string().optional(),
        model: z.string().optional(),
        variant: z.string().optional().describe('The nozzle variant; left out: the model\'s first'),
        printer: z.string().optional().describe('A printer profile, when the model has several; left out: its first'),
        filter: z.string().optional().describe('Words a filament profile\'s name must hold'),
        materials: z.array(z.string()).max(24).optional().describe('Materials to suggest a filament profile for'),
      },
    },
    async (a) => {
      const core: SlicerCore = a.core ?? PRUSASLICER.id;
      const name = slicerName(core);
      if (!a.vendor) {
        const words = (a.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
        if (!words.length) {
          const vendors = await slicer.vendors(core);
          return { core, vendors: vendors.map((v) => ({ vendor: v.id, name: v.name, models: v.models.length })), next: 'Give "vendor" for its printer models, or "query" to find a model by name.' };
        }
        // A printer is looked for by name in the slicer named, else in every slicer that is installed.
        const state = await slicer.current();
        const cores = a.core ? [core] : slicerSpecs().map((spec) => spec.id).filter((c) => state.cores[c]?.available);
        const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');
        const found = (await Promise.all((cores.length ? cores : [core]).map(async (c) => (await slicer.vendors(c)).flatMap((v) => v.models.filter((m) => words.every((w) => squash(`${v.name} ${m.name} ${m.id}`).includes(squash(w)))).map((m) => ({ core: c, vendor: v.id, model: m.id, name: m.name, variants: m.variants })))))).flat();
        const missing = [...slicerSpecs().filter((spec) => !state.cores[spec.id]?.available).map((spec) => `${spec.name} is not installed (install_slicer${spec.id === PRUSASLICER.id ? '' : ` with core "${spec.id}"`})`), ...moreSlicers().map((more) => `${more.slicer} comes with the add-on ${more.addon}, which is not added (install_addon)`)];
        return { models: found.slice(0, 60), total: found.length, ...(found.length ? {} : { note: `No installed slicer has a profile for a printer of that name.${missing.length ? ` Not looked in: ${missing.join('; ')}.` : ''} The printer is sliced with a generic profile made from its own numbers all the same.` }) };
      }
      const vendors = await slicer.vendors(core);
      const vendor = vendors.find((v) => v.id.toLowerCase() === a.vendor!.toLowerCase());
      if (!vendor) throw new Error(`${name} has no profiles of a vendor "${a.vendor}". Vendors: ${vendors.map((v) => v.id).join(', ')}.`);
      if (!a.model) return { vendor: vendor.id, name: vendor.name, models: vendor.models.map((m) => ({ model: m.id, name: m.name, variants: m.variants })) };
      const model = vendor.models.find((m) => m.id.toLowerCase() === a.model!.toLowerCase());
      if (!model) throw new Error(`${vendor.name} has no printer model "${a.model}". Models: ${vendor.models.map((m) => m.id).join(', ')}.`);
      const variant = a.variant ?? model.variants[0];
      const got = await slicer.profiles({ core, vendor: vendor.id, model: model.id, variant, printer: a.printer, materials: a.materials });
      const words = (a.filter ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const filaments = got.filaments.filter((f) => words.every((w) => f.toLowerCase().includes(w)));
      return {
        core,
        vendor: vendor.id,
        model: model.id,
        name: model.name,
        variant,
        variants: model.variants,
        printers: got.printers,
        printer: got.printer,
        prints: got.prints,
        filaments: filaments.slice(0, 80),
        filamentsInAll: filaments.length,
        ...(filaments.length > 80 ? { note: 'More filament profiles than are listed: narrow them with "filter" ("petg", "generic").' } : {}),
        ...(Object.keys(got.suggested).length ? { suggested: got.suggested } : {}),
      };
    },
  );

  tool(
    'slice_part',
    {
      description:
        'Slices one 3D-printed part of the project and writes its G-code — with the slicer the printer\'s profiles name, PrusaSlicer or one an add-on brings: the exact solid from the CAD kernel, turned onto the bed as the part\'s print settings say (set_making print.down), the part\'s own layer height, walls, infill and supports laid over the printer\'s profiles, and the printer\'s calibration for the part\'s material as the slicer\'s compensation (PrusaSlicer: one number for every wall; a slicer that has two: one for holes and one for outsides). It is sliced for the printer the workshop prints on (or "machine"): with its maker\'s profiles when it names them (set_machine "slicer", with a filament profile for the part\'s material), else with a generic profile made from the machine\'s own bed, height, nozzle and firmware and PrusaSlicer\'s filament template for the material — the answer then says "generic": true. One piece per file; the answer gives the print time, the filament in grams and metres, the G-code file and what PrusaSlicer warned of. Give "folder" (an existing folder, full path) to write the file there; otherwise it goes into the app\'s exports folder. A part that does not fit the print volume as it is turned is refused. Long slices answer "pending": get_slicer then lists the result.',
      input: { moduleId: z.string().describe('A made part whose process is 3d-print'), machine: z.string().optional().describe('A 3D printer of the workshop, by id or name'), folder: z.string().optional() },
    },
    async (a) => {
      const done = await settleWithin(slicer.slice(a.moduleId, { machine: a.machine, folder: a.folder }), 'Slicing the part', 'get_slicer');
      if ('pending' in done) return done;
      const machine = workshop.state.machines.find((m) => m.id === done.machine);
      const def = store.lookup(done.moduleId);
      const plan = machine && def ? slicePlan(def, machine) : undefined;
      return { ...view(done), ...(plan?.xy ? { calibration: xyCompensationText(plan.xy) } : plan?.both ? { calibration: twoCompensationText(plan.both, slicerName(done.core)) } : {}) };
    },
  );

  if (!printers) return;
  tool(
    'find_printers',
    {
      description:
        'Looks for 3D printers on the local network by itself, for about eight seconds: asks, by multicast DNS, who offers a printer\'s web interface — PrusaLink, OctoPrint and Klipper\'s Moonraker announce themselves so — and asks every added add-on that finds its maker\'s printers its own way (the Bambu Lab add-on listens for the notices those printers send of themselves). It answers with each one found: the kind of link it is, the name it gives itself, the address it answers at, what it says of itself and the "fields" its link takes that were read off the network (a serial number). Use it instead of asking the person for an address: give a printer of the workshop its link with set_machine "link" { kind, address, fields } from what is found, matching by name or model where several answer. Nothing but the one question leaves this computer. A printer that does not announce itself (one on another network segment, one that is switched off, a PrusaLink that is turned off in the printer\'s settings) is not found: its link is then a folder, or the address the person reads off its screen. A printer that shows itself only its maker\'s own way is found once its add-on is installed: the answer names the add-ons that would look further (list_addons, install_addon).',
    },
    async () => {
      const found = await discoverPrinters(8000, addons?.finders() ?? []);
      const linked = new Set(workshop.state.machines.flatMap((m) => (m.link ? [m.link.address] : [])));
      // The add-ons that are offered and not added, and would find more: said, never added by themselves.
      const further = (addons?.state.offers ?? []).filter((offer) => offer.state === 'new' && offer.provides.printerLinks?.some((link) => link.finds)).map((offer) => ({ addon: offer.id, name: offer.name, source: offer.source }));
      return { found: found.map((p) => ({ ...p, ...(linked.has(p.address) ? { linkedAlready: true } : {}) })), ...(found.length ? {} : { note: 'Nothing announced itself as a printer on this network. A folder (the printer\'s card or stick) works for every printer.' }), ...(further.length ? { notLookedFor: further, notLookedForNote: 'These add-ons are not installed; each finds its maker\'s printers its own way. Install one with install_addon when the person has such a printer — it waits for their yes.' } : {}) };
    },
  );

  tool(
    'send_to_printer',
    {
      description:
        'Hands the sliced G-code of a part to its 3D printer, as the printer\'s link says (set_machine "link"): copied into a folder — an SD card or a USB stick — uploaded to the printer\'s own web interface on the local network (PrusaLink, OctoPrint, Klipper\'s Moonraker), or handed to the driver an add-on brings for a printer that is reached its maker\'s own way (list_addons: a Bambu Lab printer gets the file onto its card by FTP and is started through its own broker, fed from the slot of its AMS that holds the part\'s material). The answer may carry a "note" — what the person has to know of it, such as a printer that was told to print and does not say whether it does: pass it on. Only the slice of the part as it is now is sent: slice_part first. "start" true also tells the printer to print it at once — only when the person asked for that: the bed has to be clear and the right filament loaded, which you cannot see. It always waits for the person\'s approval in the window, which says what is sent where. A printer that asks for a key (an API key, an access code) needs the person to have entered it in Build → Workshop (get_slicer → printers → link.keyEntered); never ask for it yourself. A link whose add-on is not installed on this computer is refused, saying so.',
      write: true,
      input: { moduleId: z.string().describe('A sliced 3D-printed part'), machine: z.string().optional().describe('A 3D printer of the workshop, by id or name'), start: z.boolean().optional().describe('Also start printing it; default false: the file is only put there') },
    },
    async (a) => {
      // Everything that would refuse it is said before the person is asked.
      const { machine, link, slice, label, says } = printers.describe(a.moduleId, { machine: a.machine, start: a.start === true });
      const part = store.lookup(a.moduleId)?.name ?? a.moduleId;
      const where = link.kind === 'folder' ? `copy it into ${link.address}` : `send it to ${machine.name} at ${link.address} (${label})`;
      await approvals.require('print', a.start ? `Print ${part} on ${machine.name}` : `Send ${part} to ${machine.name}`, `An agent wants to take ${basename(slice.path)} — ${part}, sliced for "${slice.printer}"${slice.time_s ? `, ${durationText(slice.time_s)} of printing` : ''} — and ${where}${a.start ? ', and start printing it at once. Check that the bed is clear and the right filament is loaded.' : '. The print is not started.'}${says ? ` ${says}` : ''}`);
      return settleWithin(printers.send(a.moduleId, { machine: machine.id, start: a.start === true }), 'Sending the file', 'list_background_jobs');
    },
  );
}
