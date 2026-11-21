import { z } from 'zod';
import { BOARD_PHASES, BUILD_STEPS, ROUTE_LABEL, benchTools, boardFiles, boardPhases, bringUp, buildPlan, makeGroupTitle, makeIssues, plannedFiles, purchaseTotals, refRanges, shopMachines, solderGroups, stepLine, stepStatus, unfitted, type BuildStepId, type KitLine } from '@core/build';
import { MAX_ASSEMBLY_STEPS } from '@core/commands/assemblySteps';
import { extensionSummary } from '@core/commands/extensions';
import { PLATFORM_INFO } from '@core/extensions';
import { MAKING_OP, MAKING_OPS } from '@core/making';
import { STANDARD_MAKING_GUIDES, type MakingGuideRef } from '@core/makingGuides';
import { GUIDED_SHOPS, processGuide } from '@core/processGuides';
import { SHOPS, SHOP_INFO, type Shop } from '@core/shops';
import { materialSettingText } from '@core/materialSettings';
import { EMPTY_WORKSHOP, calibrationText, compensation } from '@core/workshop';
import type { McpContext, ToolRegistrar } from '../mcp';
import { makingGuideSchema } from './makingGuideSchema';

const step = z.enum(BUILD_STEPS as [BuildStepId, ...BuildStepId[]]);
const shop = z.enum(SHOPS as [Shop, ...Shop[]]);

const kit = (lines: KitLine[]) => lines.map((k) => ({ quantity: k.quantity, name: k.name, module: k.moduleId, parts: refRanges(k.refs), made: k.made, ...(k.fastener ? { fastener: true } : {}) }));

function guideSummary(guide?: MakingGuideRef) {
  if (!guide?.details) return guide;
  return {
    ...guide,
    details: guide.details.map(({ images, ...detail }) => ({
      ...detail,
      ...(images && { images: images.map(({ alt, caption }) => ({ alt, caption })) }),
    })),
  };
}

/** MCP tools for the Build place: what it takes to build the robot, the rules of each shop, the assembly steps, and writing the build folder. */
export function registerBuildTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store, build, diagnostics, firmware } = ctx;

  tool(
    'get_build_plan',
    {
      description:
        'What it takes to build the robot, in the order it is done — read from the design, the same as the Build place shows: (1) buy: the standard parts by standard group and the wire as a cut list, with any purchase links and approximate prices recorded by set_purchase_details, plus cost totals in each original currency and the number of lines without prices; (2) make: the custom parts by shop (3D printing, laser cutting, CNC milling, CNC turning, sheet metal) and material — each with its size, its route step by step, its threads and fits and the files it is written as — the bench work done after the machines with the tools it takes, what the parts still leave unsaid or ask of their shop that it cannot do, and every circuit board through its three phases — order (is it ready for a board house), assemble (what is soldered on, in the order it is soldered, and the page that shows what goes where) and test (its rails, its test points and the bring-up checklist); (3) program: every controller — on which board, or a bought board — and how its program gets onto it; (4) assemble: the steps written for it (set_assembly_steps) and the kit of every sub-assembly in the order they are built, and the parts no step fits yet; (5) apps: the apps and tools made for this robot, by where they run. Each step has a state (ready / todo / none) and a sentence. Also the build folder and the files export_build writes.',
    },
    () => {
      const { project, lookup } = store;
      const plan = buildPlan(project, lookup);
      const issues = diagnostics.state.issues;
      // The machines of this computer's workshop: a made part has to fit the one it comes off.
      const workshop = ctx.workshop?.state ?? EMPTY_WORKSHOP;
      const status = (s: BuildStepId) => stepStatus(s, plan, issues, firmware.state, workshop);
      const controller = (p: (typeof plan.controllers)[number]) => ({ part: p.partId, board: p.board, route: p.route, how: `${ROUTE_LABEL[p.route]}: ${p.how}`, fqbn: p.fqbn, compiled: firmware.binaries(p.partId).length > 0, folder: p.folder });
      const loose = unfitted(project, lookup);
      return {
        robot: plan.robot,
        folder: build.state.folder,
        buy: {
          ...status('buy'),
          cost: purchaseTotals(plan),
          lines: plan.buy.map((l) => ({ group: l.group, quantity: l.quantity, name: l.name, module: l.moduleId, where: refRanges(l.refs), ...(l.purchase ? { purchase: l.purchase } : {}) })),
          wires: plan.wires.map((w) => ({ name: w.name, module: w.moduleId, pieces: w.lengths_mm.length, lengths_mm: w.lengths_mm, total_m: Math.round(w.total_mm) / 1000, ...(w.purchase ? { purchase: w.purchase } : {}) })),
        },
        make: {
          ...status('make'),
          groups: plan.make.map((g) => ({
            shop: g.shop,
            title: makeGroupTitle(g.shop, g.material),
            machine: SHOP_INFO[g.shop].machine,
            pieces: g.pieces,
            mass_g: g.mass_g,
            parts: g.items.map((i) => ({ module: i.moduleId, name: i.name, quantity: i.quantity, size_mm: i.size_mm, stock: i.stock, tolerance: i.tolerance, threads: i.threads, fits: i.fits, print: i.print, route: i.steps.map((s) => stepLine(s)), steps: i.steps.map((s) => ({ ...s, guide: guideSummary(s.guide) })), files: i.formats.map((f) => `${i.file}.${f}`) })),
          })),
          bench: plan.bench.map((b) => ({ work: MAKING_OP[b.op].label, part: b.part, quantity: b.quantity, what: b.what, tool: b.tool, guide: guideSummary(b.guide) })),
          tools: benchTools(plan.bench),
          // What a workshop would have to ask: complete each with set_making / set_tolerances until none is left.
          unsaid: makeIssues(issues).map((i) => ({ code: i.code, message: i.message })),
          // Each shop's machine in this workshop, the parts that do not fit it as they are usually made, and its calibration (get_workshop has the whole).
          machines: shopMachines(plan.make, workshop).map((s) => ({
            shop: s.shop,
            machine: s.machine ? { id: s.machine.id, name: s.machine.name, size_mm: s.machine.size } : null,
            ...(s.machine ? {} : { note: 'No machine is set up for this shop in the workshop (set_machine): nothing checks whether its parts fit.' }),
            notFitting: s.parts.filter((p) => p.fit.fits !== 'yes').map((p) => ({ part: p.name, fits: p.fit.fits, why: p.fit.text })),
            ...(s.unknownMaterials.length ? { materialsNotSetUp: s.unknownMaterials } : {}),
            calibrations: s.calibrations.map((c) => ({ material: c.material, source: c.source, says: calibrationText(c), slicer: compensation(c) })),
            // How the machine works the materials of these parts (set_machine_material): what is set on it, or what its slicer is told.
            materialSettings: s.settings.map((m) => materialSettingText(s.machine!.kind, m)),
          })),
          guides: 'Read the shop rules with get_process_guide and discover illustrated steps with list_making_guides. Each part’s steps and bench show its guide, phase notes and image captions. Use get_module for the original guide with image data.',
          // The circuit boards are made here too (brief 214): ordered, soldered, checked before they go into the robot.
          boards: plan.boards.map((b, i) => {
            const phases = boardPhases(b, issues, i === 0);
            return {
              id: b.id,
              name: b.name,
              folder: b.facts ? boardFiles(plan, b).folder : undefined,
              ...(b.facts ? { facts: b.facts } : {}),
              phases: Object.fromEntries(BOARD_PHASES.map((p) => [p, phases[p]])),
              // In the order it is soldered: surface-mount, through-hole, then the modules on their headers.
              soldered: solderGroups(b).flatMap((g) => g.lines.map((p) => ({ quantity: p.quantity, name: p.name, mount: p.mount, side: p.side, parts: refRanges(p.refs) }))),
              ...(b.facts ? { assemblyGuide: boardFiles(plan, b).guide } : {}),
              rails: b.rails,
              testPoints: b.testPoints,
              bringUp: b.facts ? bringUp(b) : [],
              controllers: b.controllers.map((c) => c.partId),
            };
          }),
        },
        program: {
          ...status('program'),
          controllers: [...plan.boards.flatMap((b) => b.controllers.map((c) => ({ ...controller(c), on: b.name }))), ...plan.controllers.map((c) => ({ ...controller(c), on: 'a bought board, on no board of the robot' }))],
        },
        assemble: {
          ...status('assemble'),
          steps: plan.assembly.steps.map((s, i) => ({ n: i + 1, title: s.title, text: s.text, assembly: s.assembly, tools: s.tools, fits: kit(s.kit) })),
          tools: plan.assembly.tools,
          // The order the design itself gives: every sub-assembly before the one it goes into.
          outline: plan.assembly.stages.map((s) => ({ id: s.id, title: s.title, where: s.path, builtAlike: s.count > 1 ? s.count : undefined, takes: s.takes, pieces: s.pieces, joints: s.joints, kit: kit(s.kit) })),
          wires: plan.assembly.wires,
          ...(plan.assembly.steps.length && loose.length ? { notFitted: refRanges(loose.map((p) => p.id), 400), notFittedNote: 'Parts no written step fits (fasteners and wires are not counted): name each in the step that fits it.' } : {}),
        },
        apps: {
          ...status('apps'),
          platforms: plan.apps.map((g) => ({ platform: g.platform, label: PLATFORM_INFO[g.platform].label, apps: g.apps.map((e) => extensionSummary(project, e)) })),
        },
        files: plannedFiles(plan).map((f) => f.path),
      };
    },
  );

  tool(
    'set_purchase_details',
    {
      description: 'Record the exact purchase listing and any sourced approximate price for a bought module in this project. Get the module ID from get_build_plan → buy. Record a price only when a source for the exact part supports it. Use the original currency and give the amount per part or per metre of wire stock. Divide a pack price by its count or stock length. The view labels it as an estimate and shows the source. Include the date you checked when known. Omit a field to keep it. Pass null to clear it.',
      write: true,
      input: {
        moduleId: z.string().min(1),
        url: z.string().nullable().optional().describe('The HTTP(S) product listing to open from Buy'),
        estimate: z.object({
          amount: z.number().finite().nonnegative().describe('Approximate amount per item, or per metre for wire'),
          currency: z.string().describe('Three-letter currency code, such as USD or AED'),
          sourceUrl: z.string().describe('The HTTP(S) listing showing the price used for the estimate'),
          checkedAt: z.string().optional().describe('Date you checked the price, YYYY-MM-DD'),
        }).strict().nullable().optional(),
      },
    },
    (a) => store.dispatch({ type: 'purchase.set', ...a }, 'mcp'),
  );

  tool(
    'list_making_guides',
    {
      description: 'Discover standard illustrated manufacturing guides, their compatible operations and their numbered phases. Filter by op to choose a guide for a route step. Use set_making_guide to assign the id and optionally add project notes or embedded images to any phase.',
      input: { op: z.enum(MAKING_OPS).optional().describe('One manufacturing operation, such as insert or drill') },
    },
    (a) => ({
      guides: STANDARD_MAKING_GUIDES.filter((guide) => !a.op || guide.operations.some((op) => op === a.op))
        .map((guide) => ({ ...guide, phases: guide.phases.map((phase, index) => ({ ...phase, phase: index + 1 })) })),
    }),
  );

  tool(
    'set_making_guide',
    {
      description: 'Replace the illustrated guide on one existing manufacturing step, keeping the rest of the route and its attachments. Read manufacturing.steps in get_module to choose the one-based step number and preserve any existing guide details you want to keep. Use a compatible id from list_making_guides or custom frames. Either can have per-phase details with text and embedded images. Null detaches the explicit assignment; Build can still show a matching standard guide when inferred from the operation.',
      write: true,
      privateArgs: ['guide'],
      input: {
        moduleId: z.string().describe('A made part of this project'),
        step: z.number().int().min(1).describe('One-based index in the part’s manufacturing.steps'),
        guide: makingGuideSchema.nullable(),
      },
    },
    (a) => {
      const part = store.project.customModules.find((module) => module.id === a.moduleId);
      if (!part) throw new Error(`“${a.moduleId}” is not a custom module of this project.`);
      const steps = part.manufacturing?.steps;
      const index = a.step - 1;
      if (!steps?.[index]) throw new Error(`${part.name} has no manufacturing step ${a.step}. Read get_module for its current route.`);
      store.dispatch({
        type: 'module.making', id: a.moduleId,
        steps: steps.map((step, i) => i === index ? { ...step, guide: a.guide ?? undefined } : step),
      }, 'mcp');
      const guide = store.lookup(a.moduleId)?.manufacturing?.steps?.[index]?.guide;
      return { moduleId: a.moduleId, step: a.step, guide: guideSummary(guide) ?? null };
    },
  );

  tool(
    'get_process_guide',
    {
      description:
        `The rules a made part is designed by, for the shop it is made in — ${GUIDED_SHOPS.map((s) => `${s} (${SHOP_INFO[s].label})`).join(', ')}: what the machine can and cannot make (wall and hole sizes, overhangs, corner radii, depths, bend radii), how a thread is put into the part (a 3D-printed part takes a heat-set insert or a nut, never a small tapped thread — with the table of insert holes), what tolerance it holds, and what its stock is. Read the guide of a shop before you design a part for it, and again when run_checks reports make.print_thread, make.fit_step, make.print_tolerance or make.laser_hole. Without "shop": every shop with its machine and a summary. They are rules of thumb from the sources named: the workshop's own limits and the data sheet of what is bought win — ask the person which printer, laser and machines they have, and how large.`,
      input: { shop: shop.optional().describe('The shop: where the part gets its shape. Left out: an overview of all of them') },
    },
    (a) => {
      if (!a.shop) return { shops: SHOPS.map((s) => ({ shop: s, ...SHOP_INFO[s], ...(processGuide(s) ? { summary: processGuide(s)!.summary, rules: processGuide(s)!.rules.map((r) => r.title) } : {}) })), how: 'A part\'s shop follows from its process (set_making) and, for a machined part, from the first step of its route: "mill" or "turn".' };
      const guide = processGuide(a.shop);
      if (!guide) return { shop: a.shop, ...SHOP_INFO[a.shop], rules: [], note: a.shop === 'pcb' ? 'A circuit board is made by a board house from its fabrication files: its rules are the PCB\'s (get_pcb_configuration, run_pcb_drc).' : 'No rules are written for this shop: say in the part\'s route how it is made.' };
      return { ...SHOP_INFO[a.shop], ...guide };
    },
  );

  tool(
    'set_assembly_steps',
    {
      description:
        `Write how the robot is put together: the whole sequence, in the order it is done (at most ${MAX_ASSEMBLY_STEPS} steps; it replaces what was written; null takes it away). Each step has a title that is an instruction ("Press the bearings into the femur"), a text for how and what to watch (the order of the screws, thread-locker, a servo to be centred before its horn goes on), the sub-assembly it works on (by id or name; left out for the robot as a whole), the parts it fits (designators — each part in one step only) and the tools it takes ("2.5 mm hex key", "soldering iron"). Write it as someone who has to build the robot from a table of parts would need it: sub-assemblies first, inside out — what is pressed or melted in before what is screwed on, electronics before the covers, the wires last — and never a step that cannot be reached any more once an earlier one is done. get_build_plan → assemble shows the steps, the kit of each sub-assembly and the parts no step fits yet; the Build place shows them to the person, and export_build writes them.`,
      write: true,
      input: {
        steps: z
          .array(
            z
              .object({
                title: z.string().min(1).describe('What is done, as an instruction'),
                text: z.string().optional().describe('How, and what to watch'),
                assembly: z.string().optional().describe('The sub-assembly it works on, by id or name'),
                parts: z.array(z.string()).optional().describe('Designators of the parts fitted in this step'),
                tools: z.array(z.string()).optional(),
              })
              .strict(),
          )
          .nullable(),
      },
    },
    (a) => store.dispatch({ type: 'assembly.steps.set', steps: a.steps }, 'mcp'),
  );

  tool(
    'export_build',
    {
      description:
        'Writes the build folder: every file it takes to build the robot, one folder per step — 1-buy (the shopping list as PDF and CSV), 2-make (each made part in its shop\'s folder in the formats of its process and its drawing, named after the part and how many; bench-work.txt; and boards/<board>/ for every circuit board: fabrication — Gerbers and drill file, zipped, ODB++, IPC-2581, the test netlist —, assembly — parts list, positions, and assembly-guide.html, a page that shows what goes where to solder it by hand —, test — the bring-up checklist —, and the KiCad board), 3-program (each controller\'s sources, pin map, compiled program when it was built from its current code, and a HOW-TO), 4-assemble (assembly.txt: the written steps and the kit of every sub-assembly) and 5-apps (the files of the apps made for the robot). Give "steps" to write only some of them. Give "folder" (an existing folder, full path) to write the build into a new folder inside it; otherwise it goes where the window last chose, or into the app\'s exports folder. It never writes into a folder that holds files it did not write. The project is not changed.',
      input: {
        steps: z.array(step).optional().describe('Which steps to write; all five when left out'),
        folder: z.string().optional().describe('An existing folder; the build folder is made inside it'),
      },
    },
    (a) => build.export(a.steps, a.folder),
  );
}
