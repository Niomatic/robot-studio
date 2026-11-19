import { z } from 'zod';
import { durationText } from '@core/slicing';
import type { McpContext, ToolRegistrar } from '../mcp';
import { GcodeService } from '../gcode/GcodeService';

/**
 * MCP tool for simulating G-code (brief 211): what a program does when the machine runs it, worked out move by move —
 * a part's slice, or a G-code file Robot Studio wrote — and, on request, the same simulation opened in the person's window.
 */
export function registerGcodeTools(tool: ToolRegistrar, ctx: McpContext, gcode: GcodeService): void {
  tool(
    'simulate_gcode',
    {
      description:
        "Simulates a G-code program as the machine runs it: every move of a 3D printer (its E axis, layers and the features the slicer named) or of a mill, router or laser (rapids, feeds, arcs, inches, relative moves, drilling cycles, spindle and tools). Give moduleId for the slice of a printed part (the newest, or the one for machine), or path for a G-code file Robot Studio wrote (in its exports or build folder). Answers what the program does: printer or mill, layers and layer height, where the work is (bounds and size, mm), how long it takes (the slicer's own estimate spread over the moves where the file has its progress marks, else at the commanded feeds), filament, the length of work and travel, the time each feature takes, the tools, and findings — beads off the bed, a print higher than the printer, cuts beyond a mill's travel (machine names the workshop machine to hold it against; a slice is held against its printer). show: true also opens the simulation in the person's window, playing — capture_view then shows it.",
      input: {
        moduleId: z.string().max(120).optional(),
        path: z.string().max(1000).optional(),
        machine: z.string().max(120).optional(),
        show: z.boolean().optional(),
      },
    },
    async (a) => {
      if (!a.moduleId === !a.path) throw new Error('Give moduleId (a sliced part) or path (a G-code file Robot Studio wrote), one of them.');
      let source;
      if (a.moduleId) source = gcode.ofSlice(a.moduleId, a.machine);
      else {
        // An agent reads only what the studio wrote: a file the person picks is theirs to open in the window.
        const folders = [ctx.solids.exportsDir, ctx.build.state.folder];
        if (!folders.some((f) => GcodeService.inside(a.path!, f))) throw new Error(`An agent may simulate only G-code Robot Studio wrote, in ${folders.join(' or ')}. A file of the person's own they open in the window: Build → Make → a sliced part → Simulate → Open a G-code file….`);
        source = gcode.ofFile(a.path!);
      }
      const summary = await gcode.summary(source, a.machine);
      if (a.show) ctx.windows?.tell('build', { type: 'toolpath', source });
      return {
        file: { title: source.title, path: source.path, bytes: source.bytes, from: source.from, ...(source.machine ? { machine: source.machine } : {}), ...(source.slicer ? { slicer: source.slicer, profiles: source.profiles } : {}), ...(source.stale ? { upToDate: false, note: 'The part or its printer changed since this slice was made: slice_part again for what would be printed now.' } : {}) },
        time: durationText(summary.time_s),
        ...summary,
        ...(a.show ? { shown: ctx.windows ? 'Opened in the person\'s window, playing.' : 'No window is connected to show it in.' } : {}),
      };
    },
  );
}
