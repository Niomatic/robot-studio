import { z } from 'zod';
import { BUILD_STEPS, ROUTE_LABEL, buildPlan, makeGroupTitle, plannedFiles, refRanges, stepStatus, type BuildStepId } from '@core/build';
import { extensionSummary } from '@core/commands/extensions';
import type { McpContext, ToolRegistrar } from '../mcp';

const step = z.enum(BUILD_STEPS as [BuildStepId, ...BuildStepId[]]);

/** MCP tools for the Build place: what it takes to build the robot, and writing those files. */
export function registerBuildTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store, build, diagnostics, firmware } = ctx;

  tool(
    'get_build_plan',
    {
      description:
        'What it takes to build the robot, in the order it is done — read from the design, the same as the Build place shows: (1) make: the custom parts by process and material, how many, how each is made and the files it is written as (STL for printing, STEP for CNC and the rest; none when a part has no exact solid); (2) board: the circuit board and whether it is ready to order; (3) buy: the standard parts by standard group and the wire as a cut list; (4) program: each controller and how its program gets onto it (built in with open-source tools, copied onto a Linux computer, or the maker\'s tool). Each step has a state (ready / todo / none) and a sentence. Also the apps and tools made for this robot (its extensions), the build folder and the files export_build writes.',
    },
    () => {
      const plan = buildPlan(store.project, store.lookup);
      const status = (s: BuildStepId) => stepStatus(s, plan, diagnostics.state.issues, firmware.state);
      return {
        robot: plan.robot,
        folder: build.state.folder,
        make: {
          ...status('make'),
          groups: plan.make.map((g) => ({ title: makeGroupTitle(g.process, g.material), pieces: g.pieces, mass_g: g.mass_g, parts: g.items.map((i) => ({ module: i.moduleId, name: i.name, quantity: i.quantity, files: i.formats.map((f) => `${i.file}.${f}`), note: i.note })) })),
        },
        board: { ...status('board'), ...(plan.board ? { facts: plan.board } : {}) },
        buy: {
          ...status('buy'),
          lines: plan.buy.map((l) => ({ group: l.group, quantity: l.quantity, name: l.name, module: l.moduleId, where: refRanges(l.refs) })),
          wires: plan.wires.map((w) => ({ name: w.name, module: w.moduleId, pieces: w.lengths_mm.length, lengths_mm: w.lengths_mm, total_m: Math.round(w.total_mm) / 1000 })),
        },
        program: {
          ...status('program'),
          controllers: plan.program.map((p) => ({ part: p.partId, board: p.board, route: p.route, how: `${ROUTE_LABEL[p.route]}: ${p.how}`, fqbn: p.fqbn, compiled: firmware.binaries(p.partId).length > 0, folder: p.folder })),
        },
        // What was made for this robot beside the four steps: its apps and tools (list_extensions has the whole of each).
        extensions: (store.project.extensions ?? []).map((e) => extensionSummary(store.project, e)),
        files: plannedFiles(plan).map((f) => f.path),
      };
    },
  );

  tool(
    'export_build',
    {
      description:
        'Writes the build folder: every file it takes to build the robot — the made parts as STL / STEP named after the part and how many, the circuit board\'s Gerber / drill / parts list / positions / KiCad files, the shopping list as PDF and CSV, and each controller\'s sources, pin map, compiled program (when it was built from its current code) and a HOW-TO. Give "steps" to write only some of them. Give "folder" (an existing folder, full path) to write the build into a new folder inside it; otherwise it goes where the window last chose, or into the app\'s exports folder. It never writes into a folder that holds files it did not write. The project is not changed.',
      input: {
        steps: z.array(step).optional().describe('Which steps to write; all four when left out'),
        folder: z.string().optional().describe('An existing folder; the build folder is made inside it'),
      },
    },
    (a) => build.export(a.steps, a.folder),
  );
}
