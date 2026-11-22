import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Command } from '@core/commands';
import type { ToolInfo } from '@core/protocol';
import type { ApprovalBroker } from './Approvals';
import type { BoardService } from './board/BoardService';
import type { BoardRobotService } from './board/BoardRobot';
import type { BuildService } from './build/BuildService';
import type { DiagnosticsService } from './diagnostics/DiagnosticsService';
import type { ExtensionService } from './extensions/ExtensionService';
import type { ModelHub } from './ai/ModelHub';
import type { ModelService } from './ai/ModelService';
import type { ModelTrials } from './ai/runtime/ModelTrials';
import type { PolicyPlayer } from './ai/runtime/PolicyPlayer';
import type { TrainingService } from './training/TrainingService';
import type { TaskService } from './training/TaskService';
import type { JointSweepAnalyzer } from './diagnostics/JointSweepAnalyzer';
import type { MotionSweep } from './diagnostics/MotionSweep';
import type { PhysicsAnalyzer } from './diagnostics/PhysicsAnalyzer';
import type { PhysicsShapes } from './sim/PhysicsShapes';
import type { FirmwareService } from './firmware/FirmwareService';
import type { KicadService } from './kicad/KicadService';
import type { ClearanceService } from './solids/ClearanceService';
import type { DrawingService } from './solids/DrawingService';
import type { WireService } from './wires/WireService';
import type { LanguageService } from './language/LanguageService';
import type { SerialMonitor } from './serial/SerialMonitor';
import type { RunService } from './python/RunService';
import type { EnvironmentService } from './python/EnvironmentService';
import type { SettingsService } from './settings/SettingsService';
import { registerSettingsTools } from './mcp/settingsTools';
import { registerAnnotationTools } from './mcp/annotationTools';
import { ANNOTATIONS_PER_ANSWER, annotationsForAnswer, queuedAnnotations } from '@core/annotations';
import { annotationContext } from '@core/annotationContext';
import { registerRunTools } from './mcp/runTools';
import { registerEnvironmentTools } from './mcp/environmentTools';
import { registerSerialTools } from './mcp/serialTools';
import { registerClearanceTools } from './mcp/clearanceTools';
import { registerDrawingTools } from './mcp/drawingTools';
import type { BoardFiles } from './board/BoardFiles';
import { registerKicadTools } from './mcp/kicadTools';
import { registerLanguageTools } from './mcp/languageTools';
import { registerAnalysisTools } from './mcp/analysisTools';
import { registerAssemblyTools } from './mcp/assemblyTools';
import { registerBuildTools } from './mcp/buildTools';
import { registerAddonTools } from './mcp/addonTools';
import { registerAiTools } from './mcp/aiTools';
import { registerAiExampleTools } from './mcp/aiExampleTools';
import { registerAiDestinationTools } from './mcp/aiDestinationTools';
import { registerAiDeploymentTools } from './mcp/aiDeploymentTools';
import type { AiDeploymentService } from './ai/deployment/DeploymentService';
import type { StatusLightExample } from './ai/StatusLightExample';
import { registerTrainingTools } from './mcp/trainingTools';
import { registerTaskTools } from './mcp/taskTools';
import { registerSlicerTools } from './mcp/slicerTools';
import { registerGcodeTools } from './mcp/gcodeTools';
import { registerWorkshopTools } from './mcp/workshopTools';
import { registerExtensionTools } from './mcp/extensionTools';
import { registerWireTools } from './mcp/wireTools';
import { boardById } from '@core/boards';
import { registerCatalogTools } from './mcp/catalogTools';
import { registerProjectLibraryTools } from './mcp/projectLibraryTools';
import { registerStandardTools } from './mcp/standardTools';
import { registerBearingTools } from './mcp/bearingTools';
import { registerFastenerTools } from './mcp/fastenerTools';
import { registerLibraryTools } from './mcp/libraryTools';
import { registerLibraryBrowseTools } from './mcp/libraryBrowseTools';
import type { LibraryService } from './library/LibraryService';
import type { PrinterService } from './printer/PrinterService';
import type { AddonService } from './addons/AddonService';
import type { SlicerService } from './slicer/SlicerService';
import type { GcodeService } from './gcode/GcodeService';
import type { WorkshopService } from './workshop/WorkshopService';
import { registerBoardTools } from './mcp/boardTools';
import { registerSchematicTools } from './mcp/schematicTools';
import { registerSchematicWriteTools } from './mcp/schematicWriteTools';
import { registerElectricalReviewTools } from './mcp/electricalReviewTools';
import { registerComputeTools } from './mcp/computeTools';
import { registerSchematicAppearanceTools } from './mcp/schematicAppearanceTools';
import { registerSchematicOverviewTools } from './mcp/schematicOverviewTools';
import { registerPcbConfigurationTools } from './mcp/pcbConfigurationTools';
import { registerPcbHoleTools } from './mcp/pcbHoleTools';
import { registerElectricalTools } from './mcp/electricalTools';
import { registerFirmwareFileTools } from './mcp/firmwareFileTools';
import { registerFirmwareTools } from './mcp/firmwareTools';
import { registerGroupTools } from './mcp/groupTools';
import { INSTRUCTIONS } from './mcp/instructions';
import { COMPACT_INSTRUCTIONS, registerCompactTools, type CatalogTool } from './mcp/compactTools';
import { registerJointTools } from './mcp/jointTools';
import { registerMateTools } from './mcp/mateTools';
import { registerControlTools } from './mcp/controlTools';
import { registerMotionTools } from './mcp/motionTools';
import { registerNetTools } from './mcp/netTools';
import { registerPackageTools } from './mcp/packageTools';
import { registerVersionTools } from './mcp/versionTools';
import type { ProjectVersioning } from './versioning/ProjectVersioning';
import { registerAddPartTool, registerPartTools } from './mcp/partTools';
import { registerPcbTools } from './mcp/pcbTools';
import { registerPcbZoneTools } from './mcp/pcbZoneTools';
import { registerPcbFinishingTools } from './mcp/pcbFinishingTools';
import { registerPcbGraphicTools } from './mcp/pcbGraphicTools';
import { registerPcbOutlineTools, registerPcbRuleTools } from './mcp/pcbRuleTools';
import type { ZoneFillService } from './zones/ZoneFillService';
import type { DrcService } from './board/DrcService';
import type { ErcService } from './kicad/ErcService';
import { registerDrcTools } from './mcp/drcTools';
import { registerErcTools } from './mcp/ercTools';
import { registerKicadLibraryTools } from './mcp/kicadLibraryTools';
import { registerComponentTools } from './mcp/componentTools';
import { registerDesignBlockTools } from './mcp/designBlockTools';
import type { DesignBlocks } from './blocks/DesignBlocks';
import type { KicadLibraries } from './kicad/KicadLibraries';
import { registerPnsTools } from './mcp/pnsTools';
import type { PnsRoutingService } from './pns/PnsRoutingService';
import { registerPhysicsTools } from './mcp/physicsTools';
import { registerActuatorTools } from './mcp/actuatorTools';
import { registerSensorTools } from './mcp/sensorTools';
import { registerDriveBaseTools } from './mcp/driveBaseTools';
import { registerProjectTools } from './mcp/projectTools';
import { registerRecentTools } from './mcp/recentTools';
import { registerJobTools } from './mcp/jobTools';
import type { RecentProjects } from './recent/RecentProjects';
import { registerSolidTools } from './mcp/solidTools';
import { registerWindowTools } from './mcp/windowTools';
import type { SampleService } from './samples/SampleService';
import type { SolidService } from './solids/SolidService';
import type { ProjectStore } from './store';
import type { WindowService } from './windows/WindowService';
import type { Jobs } from './jobs/Jobs';

/** Registers one MCP tool; shared by the per-domain tool files in ./mcp/. */
export type ToolRegistrar = <S extends z.ZodRawShape>(
  name: string,
  opts: { description: string; write?: boolean; input?: S; privateArgs?: readonly string[]; openWorld?: boolean },
  handler: (args: z.infer<z.ZodObject<S>>) => unknown | Promise<unknown>,
) => void;

export interface McpContext {
  aiDeployments?: AiDeploymentService;
  store: ProjectStore;
  versions?: ProjectVersioning;
  /** The person's own settings (brief 180); absent in tests that build a context without them — every setting then follows its default. */
  settings?: SettingsService;
  solids: SolidService;
  samples: SampleService;
  /** The projects opened lately (the Home page's list); absent in contexts built without one. */
  recent?: RecentProjects;
  diagnostics: DiagnosticsService;
  travel: JointSweepAnalyzer;
  motions: MotionSweep;
  board: BoardService;
  /** The boards in the robot, kept as their PCBs are (brief 181); absent in contexts built without one. */
  boardRobot?: BoardRobotService;
  nativeRouter?: PnsRoutingService;
  zones?: ZoneFillService;
  /** KiCad's design-rule check of a board, kept per board (brief 158). */
  drc?: DrcService;
  /** KiCad's electrical rule check of the schematic, kept (brief 166). */
  erc?: ErcService;
  kicadLibraries?: KicadLibraries;
  /** The design blocks kept on this computer (brief 166, S3f). */
  designBlocks?: DesignBlocks;
  /** A KiCad schematic or project opened as a new project (brief 166, S3d). */
  openKicad?: (path: string, origin: string) => Promise<Record<string, unknown>>;
  build: BuildService;
  /** The machines of this computer's workshop (brief 174); set once the server has made it. */
  workshop?: WorkshopService;
  /** PrusaSlicer, for the printed parts (brief 174). */
  slicer?: SlicerService;
  /** Hands a sliced file to a printer (brief 174). */
  printers?: PrinterService;
  /** G-code simulated: a part's slice, or a file (brief 211). */
  gcode?: GcodeService;
  physics: PhysicsAnalyzer;
  /** The kernel's hulls and surfaces of the parts, for the robot description (package L2). */
  physicsShapes?: PhysicsShapes;
  firmware: FirmwareService;
  kicad?: KicadService;
  /** A board's files one at a time (brief 211). */
  boardFiles?: BoardFiles;
  clearance?: ClearanceService;
  /** Manufacturing drawings of solid parts; absent in tests that build a context without them. */
  drawings?: DrawingService;
  wires?: WireService;
  language?: LanguageService;
  /** The window's serial monitor; agents read what came in, only the person sends. */
  serial?: SerialMonitor;
  /** The Run console: Python run on this computer, files deployed to a Linux controller. */
  runs?: RunService;
  environments?: EnvironmentService;
  /** The apps and tools made for this robot: their files in the project folder, and running them. */
  extensions?: ExtensionService;
  /** The robot's AI models and the hub they can be taken from (brief 220). */
  models?: ModelService;
  statusLightExample?: StatusLightExample;
  modelHub?: ModelHub;
  modelTrials?: ModelTrials;
  policyPlayer?: PolicyPlayer;
  /** Training runs (package AI4): the trainers in effect, and the runs they make. */
  training?: TrainingService;
  tasks?: TaskService;
  /** The library packages a person added, and their sources; absent in tests that build a context without them. */
  libraries?: LibraryService;
  /** The add-ons of this computer (brief 200); set once the server has made it. */
  addons?: AddonService;
  approvals: ApprovalBroker;
  /** The windows of the studio; absent in tests that build a context without them. */
  windows?: WindowService;
  /** The server's background work (brief 154); absent in tests that build a context without it. */
  jobs?: Jobs;
  version: string;
  /** Present when running inside the desktop app. `window` is the one to capture: "main", or the id of a window of its own. */
  captureScreenshot?: (maxWidth: number, workspace?: string, window?: string) => Promise<{ data: Buffer; mimeType: string }>;
}

export type ToolResult = { content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[]; isError?: boolean };
export type McpProfile = 'full' | 'compact';

/**
 * Builds a fresh MCP server bound to the store. The HTTP layer creates one per request
 * (stateless Streamable HTTP), so nothing here may keep per-connection state.
 */
export function createMcpServer(ctx: McpContext, registry?: ToolInfo[], profile: McpProfile = 'full'): McpServer {
  const { store } = ctx;
  const compact = profile === 'compact';
  const catalog = compact ? new Map<string, CatalogTool>() : undefined;
  const server = new McpServer({ name: 'robot-studio', version: ctx.version }, { instructions: compact ? COMPACT_INSTRUCTIONS : INSTRUCTIONS });

  const summarize = (args: Record<string, unknown>): string => {
    const parts: string[] = [];
    for (const [k, v] of Object.entries(args)) {
      if (v === undefined) continue;
      let s = typeof v === 'string' ? v : JSON.stringify(v);
      if (s.length > 60) s = `${s.slice(0, 57)}…`;
      parts.push(`${k}=${s}`);
    }
    return parts.join(' ').slice(0, 220);
  };

  function bindTool<S extends z.ZodRawShape>(
    name: string,
    opts: { description: string; write?: boolean; input?: S; privateArgs?: readonly string[]; openWorld?: boolean },
    handler: (args: z.infer<z.ZodObject<S>>) => unknown | Promise<unknown>,
  ): CatalogTool {
    const write = opts.write ?? false;
    /**
     * While notes of the person are queued, every answer carries them (brief 204) — as a block of its own, so no tool's own
     * answer changes shape. The first answer that carries a note marks it sent, so the window can say the agent has it.
     */
    const withNotes = (result: ToolResult): ToolResult => {
      if (name === 'list_annotations') return result;
      const project = store.project, lookup = store.lookup;
      const notes = annotationsForAnswer(project, (note) => annotationContext(project, note, lookup));
      if (!notes) return result;
      const unsent = queuedAnnotations(store.project).slice(0, ANNOTATIONS_PER_ANSWER).filter((note) => !note.sentAt).map((note) => note.id);
      if (unsent.length) store.dispatch({ type: 'annotation.sent', ids: unsent }, 'mcp');
      return { ...result, content: [...result.content, { type: 'text', text: JSON.stringify(notes) }] };
    };
    return {
      name,
      // Strict (brief 170): an argument a tool does not take is refused by its name, not dropped — dropped, a call half did what was asked.
      description: opts.description,
      inputSchema: z.strictObject(opts.input ?? {}),
      annotations: { readOnlyHint: !write, openWorldHint: opts.openWorld ?? false },
      invoke: async (args): Promise<ToolResult> => {
        const t0 = Date.now();
        const revBefore = store.rev;
        const excluded = opts.privateArgs;
        const logged = excluded ? Object.fromEntries(Object.entries(args ?? {}).filter(([key]) => !excluded.includes(key))) : args;
        try {
          const out = await handler(args as z.infer<z.ZodObject<S>>);
          store.log({ tool: name, summary: summarize(logged ?? {}), write, ok: true, ms: Date.now() - t0 });
          if (out && typeof out === 'object' && 'content' in (out as object)) return withNotes(out as ToolResult);
          // A change to the design is answered with what it did to the list of issues.
          // A note acknowledged is no change of the design (brief 204).
          if (store.rev !== revBefore && name !== 'acknowledge_annotations' && out && typeof out === 'object' && !Array.isArray(out)) {
            const feedback = await ctx.diagnostics.feedback();
            if (feedback.pending || feedback.new_issues || feedback.resolved) return withNotes({ content: [{ type: 'text', text: JSON.stringify({ ...out, design_feedback: feedback }) }] });
          }
          return withNotes({ content: [{ type: 'text', text: JSON.stringify(out) }] });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          store.log({ tool: name, summary: summarize(logged ?? {}), write, ok: false, ms: Date.now() - t0, error: message });
          return withNotes({ isError: true, content: [{ type: 'text', text: message }] });
        }
      },
    };
  }

  const exposeTool: ToolRegistrar = (name, opts, handler) => {
    const bound = bindTool(name, opts, handler);
    server.registerTool(name, bound, bound.invoke);
  };

  const tool: ToolRegistrar = (name, opts, handler) => {
    registry?.push({ name, description: opts.description.split('\n')[0], write: opts.write ?? false });
    if (catalog) catalog.set(name, bindTool(name, opts, handler));
    else exposeTool(name, opts, handler);
  };

  const run = (cmd: Command) => store.dispatch(cmd, 'mcp');

  // The order of these calls is the order of the tool list, for agents and in the UI.
  registerProjectTools(tool, ctx, run);
  registerSettingsTools(tool, ctx, run);
  registerAnnotationTools(tool, ctx, run);
  registerPackageTools(tool, ctx);
  registerVersionTools(tool, ctx);
  registerRecentTools(tool, ctx);
  registerJobTools(tool, ctx);
  registerCatalogTools(tool, ctx, run);
  registerProjectLibraryTools(tool, ctx, run);
  registerStandardTools(tool, run, () => boardById(ctx.store.project).id);
  registerBearingTools(tool, run);
  registerFastenerTools(tool, run);
  if (ctx.libraries) registerLibraryTools(tool, ctx.libraries, ctx.approvals);
  registerLibraryBrowseTools(tool, (id) => ctx.store.lookup(id));
  registerBoardTools(tool, ctx, run);
  registerSchematicTools(tool, ctx, run);
  registerSchematicWriteTools(tool, ctx, run);
  registerElectricalReviewTools(tool, ctx);
  registerComputeTools(tool, ctx);
  registerSchematicAppearanceTools(tool, ctx, run);
  registerSchematicOverviewTools(tool, ctx, run);
  registerPcbConfigurationTools(tool, ctx, run);
  registerPcbHoleTools(tool, ctx, run);
  registerElectricalTools(tool, ctx);
  registerSolidTools(tool, ctx);
  if (ctx.clearance) registerClearanceTools(tool, ctx.clearance);
  if (ctx.drawings) registerDrawingTools(tool, ctx.drawings, run);
  registerAddPartTool(tool, run);
  registerAssemblyTools(tool, ctx, run);
  registerGroupTools(tool, ctx, run);
  registerWireTools(tool, ctx, run);
  registerPartTools(tool, ctx, run);
  registerMateTools(tool, run);
  registerJointTools(tool, ctx, run);
  registerMotionTools(tool, ctx, run);
  registerControlTools(tool, ctx, run);
  registerPhysicsTools(tool, ctx);
  registerActuatorTools(tool, ctx, run);
  registerSensorTools(tool, ctx, run);
  registerDriveBaseTools(tool, ctx, run);
  registerNetTools(tool, ctx, run);
  registerFirmwareFileTools(tool, ctx, run);
  if (ctx.models) registerAiTools(tool, ctx, ctx.models, ctx.modelHub, run, ctx.modelTrials, ctx.policyPlayer);
  if (ctx.statusLightExample) registerAiExampleTools(tool, ctx.statusLightExample);
  registerAiDestinationTools(tool, ctx, run);
  if (ctx.aiDeployments) registerAiDeploymentTools(tool, ctx, ctx.aiDeployments);
  if (ctx.training) registerTrainingTools(tool, ctx, ctx.training);
  if (ctx.tasks) registerTaskTools(tool, ctx, ctx.tasks);
  registerLanguageTools(tool, ctx, run);
  registerFirmwareTools(tool, ctx, run);
  if (ctx.serial) registerSerialTools(tool, ctx.serial);
  if (ctx.runs) registerRunTools(tool, ctx, ctx.runs, run);
  if (ctx.environments && ctx.runs) registerEnvironmentTools(tool, ctx, ctx.environments, ctx.runs);
  registerPcbTools(tool, ctx, run);
  registerPcbZoneTools(tool, ctx, run);
  registerPcbFinishingTools(tool, ctx, run);
  if (ctx.drc) registerDrcTools(tool, ctx.drc, ctx);
  if (ctx.erc) registerErcTools(tool, ctx.erc, store, run);
  if (ctx.kicadLibraries) registerKicadLibraryTools(tool, ctx.kicadLibraries, run);
  if (ctx.kicadLibraries) registerComponentTools(tool, ctx, ctx.kicadLibraries, run);
  if (ctx.designBlocks) registerDesignBlockTools(tool, ctx, ctx.designBlocks, run);
  registerPcbGraphicTools(tool, ctx, run);
  registerPcbRuleTools(tool, ctx, run);
  registerPcbOutlineTools(tool, run);
  if (ctx.nativeRouter) registerPnsTools(tool, ctx.nativeRouter);
  if (ctx.kicad) registerKicadTools(tool, ctx.kicad, ctx.boardFiles);
  registerAnalysisTools(tool, ctx);
  registerBuildTools(tool, ctx);
  if (ctx.workshop) registerWorkshopTools(tool, ctx, ctx.workshop);
  if (ctx.workshop && ctx.slicer) registerSlicerTools(tool, ctx, ctx.slicer, ctx.workshop, ctx.printers, ctx.addons);
  if (ctx.gcode) registerGcodeTools(tool, ctx, ctx.gcode);
  if (ctx.addons) registerAddonTools(tool, ctx.addons, ctx.approvals);
  if (ctx.extensions) registerExtensionTools(tool, ctx, ctx.extensions);
  registerWindowTools(tool, ctx);

  if (catalog) registerCompactTools(server, exposeTool, catalog);
  return server;
}

/** Names and one-line descriptions of every tool, for the UI. */
export function describeTools(ctx: McpContext): ToolInfo[] {
  const registry: ToolInfo[] = [];
  createMcpServer(ctx, registry);
  return registry;
}
