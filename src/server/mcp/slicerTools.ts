import { z } from 'zod';
import { basename } from 'node:path';
import { slicePlan } from '@core/build';
import { PRINTER_LINK } from '@core/printerLink';
import { durationText, xyCompensationText, type SliceResult } from '@core/slicing';
import { machinesFor } from '@core/workshop';
import type { McpContext, ToolRegistrar } from '../mcp';
import { discoverPrinters } from '../printer/discover';
import type { PrinterService } from '../printer/PrinterService';
import type { SlicerService } from '../slicer/SlicerService';
import type { WorkshopService } from '../workshop/WorkshopService';
import { settleWithin } from './settle';

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(0)} MB`;

/**
 * MCP tools for slicing printed parts with PrusaSlicer (brief 174): whether the slicer is there, installing it,
 * the profiles a printer of the workshop is sliced with, and slicing a part into G-code.
 */
export function registerSlicerTools(tool: ToolRegistrar, ctx: McpContext, slicer: SlicerService, workshop: WorkshopService, printers?: PrinterService): void {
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
      profiles: { printer: r.printer, print: r.print, filament: r.filament },
      ...(r.time_s !== undefined ? { time_s: r.time_s, time: durationText(r.time_s) } : {}),
      ...(r.filament_g !== undefined ? { filament_g: r.filament_g } : {}),
      ...(r.filament_mm !== undefined ? { filament_m: Math.round(r.filament_mm / 10) / 100 } : {}),
      gcode: r.path,
      options: r.options.join(' '),
      ...(r.warnings.length ? { warnings: r.warnings } : {}),
      ...(r.generic ? { generic: true, note: 'Sliced with a generic profile from the machine\'s own numbers: its speeds and start G-code are PrusaSlicer\'s defaults, not its maker\'s.' } : {}),
      at: r.at,
      upToDate: now?.key === r.key,
    };
  };

  tool(
    'get_slicer',
    {
      description:
        'The slicer of this computer — PrusaSlicer, which turns a printed part into the G-code a printer runs: whether it is installed (and what install_slicer would download), for every 3D printer of the workshop the PrusaSlicer profiles it is sliced with (printer, print and one filament profile for each material) or that it has none yet, what its calibration comes to in PrusaSlicer, and every part sliced since the app started with its print time, filament and G-code file — "upToDate" false means the part, its print settings or the printer\'s setup changed since. Read it before slice_part.',
    },
    async () => {
      const state = await slicer.current();
      return {
        slicer: 'PrusaSlicer',
        installed: state.status.available,
        ...(state.status.version ? { version: state.status.version, path: state.status.path, installedByRobotStudio: state.status.managed } : {}),
        ...(state.status.available || !state.status.installable ? {} : { install: `install_slicer downloads ${state.status.installable.file} (${megabytes(state.status.installable.sizeBytes)}) from ${state.status.installable.source}, checked against a pinned SHA-256, after the person's yes.` }),
        ...(state.status.lastFailure ? { lastFailure: state.status.lastFailure } : {}),
        printers: machinesFor(workshop.state, '3d-print').map((m) => ({
          machine: m.id,
          name: m.name,
          ...(m.slicer ? { slicer: m.slicer } : { slicedWith: 'a generic profile', note: 'It names no profiles of its maker, so it is sliced with a generic profile made from its own numbers (bed, height, nozzle, firmware) and PrusaSlicer\'s filament template for each material. Where PrusaSlicer has its maker\'s profiles (list_slicer_profiles with the model\'s name) set them with set_machine "slicer": they are tuned to it. Do this yourself; do not ask the person.' }),
          ...(m.slicer ? { materialsWithoutFilament: m.materials.filter((material) => !Object.keys(m.slicer!.filaments).some((k) => k.toLowerCase() === material.toLowerCase())) } : {}),
          // How a sliced file reaches it; whether the key its web interface asks for is kept — never the key.
          ...(m.link ? { link: { ...m.link, is: PRINTER_LINK[m.link.kind].label, canStartPrints: PRINTER_LINK[m.link.kind].canStart, ...(PRINTER_LINK[m.link.kind].key !== 'none' ? { keyEntered: !!printers?.withKey.includes(m.id) } : {}) } } : { linkNote: 'Nothing says how files reach it yet: set_machine with "link", as the person tells you.' }),
        })),
        sliced: state.slices.map(view),
        anyPrinter: 'Every 3D printer of the workshop can be sliced for: with its maker\'s profiles where PrusaSlicer ships them, else with a generic profile from the machine\'s own numbers — standard G-code in the dialect of its firmware (Marlin, Klipper, RepRapFirmware). A file reaches any printer through a folder (its SD card or USB stick); PrusaLink, OctoPrint and Moonraker are uploaded to directly.',
        limits: 'PrusaSlicer moves every wall by one number (XY size compensation): a calibration that wants holes opened and outsides shrunk by different amounts is met half-way, and get_workshop says what stays off. One piece is sliced per file. send_to_printer hands a sliced file to its printer, after the person\'s yes.',
      };
    },
  );

  tool(
    'install_slicer',
    {
      description: 'Installs PrusaSlicer into Robot Studio\'s own tools folder: the pinned official release, downloaded from github.com/prusa3d/PrusaSlicer and checked against a pinned SHA-256 before it is unpacked. It waits for the person\'s approval in the window, then runs as a background job (about 107 MB; a few minutes). Nothing else can be downloaded with it.',
      write: true,
    },
    async () => {
      const state = await slicer.current();
      if (state.status.available) return { installed: true, version: state.status.version, note: 'PrusaSlicer is there already.' };
      const pkg = state.status.installable;
      if (!pkg) throw new Error('Robot Studio has no pinned PrusaSlicer build for this platform. Ask the person to install PrusaSlicer and to point ROBOT_STUDIO_PRUSASLICER at its console program.');
      await approvals.require('install', `Install PrusaSlicer ${pkg.version}`, `An agent wants to download ${pkg.file} (${megabytes(pkg.sizeBytes)}) from ${pkg.source} into Robot Studio's data folder, to slice 3D-printed parts. The download is checked against a pinned checksum before it is used. PrusaSlicer is licensed ${pkg.licence}.`);
      const done = await settleWithin(slicer.install().then((s) => ({ installed: s.status.available, version: s.status.version })), 'Installing PrusaSlicer', 'get_slicer');
      return done;
    },
  );

  tool(
    'list_slicer_profiles',
    {
      description:
        'The profiles PrusaSlicer ships, to choose a printer\'s from — asked of PrusaSlicer itself, so only profiles that go together are listed. Step by step: with nothing, the vendors (makers of printers) it has profiles for; with "query", the printer models whose name matches ("ender 3", "mk4"); with vendor, its printer models and their variants (a variant is a nozzle: "0.4"); with vendor, model and variant, the printer profiles (each with the bed it says the printer has — compare it with the machine), the print profiles, and the filament profiles ("filter" narrows them: "petg"; "materials" asks for a suggestion for each material). Then keep the choice with set_machine "slicer": { vendor, model, variant, printer, print, filaments: { "PETG": "<a filament profile>" } }. A printer PrusaSlicer has no profile for is sliced for all the same, with a generic profile made from the machine\'s own numbers: nothing has to be chosen, and the person is not asked.',
      input: {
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
      const vendors = await slicer.vendors();
      if (!a.vendor) {
        const words = (a.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
        if (!words.length) return { vendors: vendors.map((v) => ({ vendor: v.id, name: v.name, models: v.models.length })), next: 'Give "vendor" for its printer models, or "query" to find a model by name.' };
        const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');
        const found = vendors.flatMap((v) => v.models.filter((m) => words.every((w) => squash(`${v.name} ${m.name} ${m.id}`).includes(squash(w)))).map((m) => ({ vendor: v.id, model: m.id, name: m.name, variants: m.variants })));
        return { models: found.slice(0, 60), total: found.length, ...(found.length ? {} : { note: 'PrusaSlicer has no profile for a printer of that name. Its parts are sliced in the printer\'s own slicer, from their STL files.' }) };
      }
      const vendor = vendors.find((v) => v.id.toLowerCase() === a.vendor!.toLowerCase());
      if (!vendor) throw new Error(`PrusaSlicer has no profiles of a vendor "${a.vendor}". Vendors: ${vendors.map((v) => v.id).join(', ')}.`);
      if (!a.model) return { vendor: vendor.id, name: vendor.name, models: vendor.models.map((m) => ({ model: m.id, name: m.name, variants: m.variants })) };
      const model = vendor.models.find((m) => m.id.toLowerCase() === a.model!.toLowerCase());
      if (!model) throw new Error(`${vendor.name} has no printer model "${a.model}". Models: ${vendor.models.map((m) => m.id).join(', ')}.`);
      const variant = a.variant ?? model.variants[0];
      const got = await slicer.profiles({ vendor: vendor.id, model: model.id, variant, printer: a.printer, materials: a.materials });
      const words = (a.filter ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const filaments = got.filaments.filter((f) => words.every((w) => f.toLowerCase().includes(w)));
      return {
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
        'Slices one 3D-printed part of the project with PrusaSlicer and writes its G-code: the exact solid from the CAD kernel, turned onto the bed as the part\'s print settings say (set_making print.down), the part\'s own layer height, walls, infill and supports laid over the printer\'s profiles, and the printer\'s calibration for the part\'s material as XY size compensation. It is sliced for the printer the workshop prints on (or "machine"): with its maker\'s profiles when it names them (set_machine "slicer", with a filament profile for the part\'s material), else with a generic profile made from the machine\'s own bed, height, nozzle and firmware and PrusaSlicer\'s filament template for the material — the answer then says "generic": true. One piece per file; the answer gives the print time, the filament in grams and metres, the G-code file and what PrusaSlicer warned of. Give "folder" (an existing folder, full path) to write the file there; otherwise it goes into the app\'s exports folder. A part that does not fit the print volume as it is turned is refused. Long slices answer "pending": get_slicer then lists the result.',
      input: { moduleId: z.string().describe('A made part whose process is 3d-print'), machine: z.string().optional().describe('A 3D printer of the workshop, by id or name'), folder: z.string().optional() },
    },
    async (a) => {
      const done = await settleWithin(slicer.slice(a.moduleId, { machine: a.machine, folder: a.folder }), 'Slicing the part', 'get_slicer');
      if ('pending' in done) return done;
      const machine = workshop.state.machines.find((m) => m.id === done.machine);
      const def = store.lookup(done.moduleId);
      const plan = machine && def ? slicePlan(def, machine) : undefined;
      return { ...view(done), ...(plan?.xy ? { calibration: xyCompensationText(plan.xy) } : {}) };
    },
  );

  if (!printers) return;
  tool(
    'find_printers',
    {
      description:
        'Looks for 3D printers on the local network by itself, for about eight seconds: asks, by multicast DNS, who offers a printer\'s web interface — PrusaLink, OctoPrint and Klipper\'s Moonraker announce themselves so — and listens for the notices Bambu Lab printers send of themselves. It answers with each one found: the kind of link it is, the name it gives itself, the address it answers at and, for a Bambu Lab printer, its serial number, its model and whether it is in LAN or cloud mode. Use it instead of asking the person for an address: give a printer of the workshop its link with set_machine "link" { kind, address, serial } from what is found, matching by name or model where several answer. Nothing but the one question leaves this computer. A printer that does not announce itself (one on another network segment, one that is switched off, a PrusaLink that is turned off in the printer\'s settings) is not found: its link is then a folder, or the address the person reads off its screen.',
    },
    async () => {
      const found = await discoverPrinters();
      const linked = new Set(workshop.state.machines.flatMap((m) => (m.link ? [m.link.address] : [])));
      return { found: found.map((p) => ({ ...p, ...(linked.has(p.address) ? { linkedAlready: true } : {}) })), ...(found.length ? {} : { note: 'Nothing announced itself as a printer on this network. A folder (the printer\'s card or stick) works for every printer.' }) };
    },
  );

  tool(
    'send_to_printer',
    {
      description:
        'Hands the sliced G-code of a part to its 3D printer, as the printer\'s link says (set_machine "link"): copied into a folder — an SD card or a USB stick — uploaded to the printer\'s own web interface on the local network (PrusaLink, OctoPrint, Klipper\'s Moonraker), or — a Bambu Lab printer — put onto its card by FTP: the G-code as it is, to be started at its screen, or with "start" as a project file (the G-code as the one plate of a 3MF) that its own broker is told to print. That printer does not say whether it obeyed, and with newer firmware it starts a print from the network only in LAN Only Mode with Developer Mode on, which the person switches at its screen: the answer then carries a "note" — pass it on. Its G-code comes from a generic profile (PrusaSlicer ships none for Bambu Lab), which no such printer has printed yet: say so. Only the slice of the part as it is now is sent: slice_part first. "start" true also tells the printer to print it at once — only when the person asked for that: the bed has to be clear and the right filament loaded, which you cannot see. It always waits for the person\'s approval in the window, which says what is sent where. A printer whose web interface asks for an API key, and a Bambu Lab printer\'s access code, needs the person to have entered it in Build → Workshop (get_slicer → printers → link.keyEntered); never ask for it yourself.',
      write: true,
      input: { moduleId: z.string().describe('A sliced 3D-printed part'), machine: z.string().optional().describe('A 3D printer of the workshop, by id or name'), start: z.boolean().optional().describe('Also start printing it; default false: the file is only put there') },
    },
    async (a) => {
      // Everything that would refuse it is said before the person is asked.
      const { machine, link, slice } = printers.plan(a.moduleId, a.machine);
      const part = store.lookup(a.moduleId)?.name ?? a.moduleId;
      const where = link.kind === 'folder' ? `copy it into ${link.address}` : `upload it to ${machine.name} at ${link.address} (${PRINTER_LINK[link.kind].label})`;
      await approvals.require('print', a.start ? `Print ${part} on ${machine.name}` : `Send ${part} to ${machine.name}`, `An agent wants to take ${basename(slice.path)} — ${part}, sliced for "${slice.printer}"${slice.time_s ? `, ${durationText(slice.time_s)} of printing` : ''} — and ${where}${a.start ? ', and start printing it at once. Check that the bed is clear and the right filament is loaded.' : '. The print is not started.'}`);
      return settleWithin(printers.send(a.moduleId, { machine: machine.id, start: a.start === true }), 'Sending the file', 'list_background_jobs');
    },
  );
}
