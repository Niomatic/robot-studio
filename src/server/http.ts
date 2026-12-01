import type { DriveFrame } from '@core/drive';
import { createReadStream, existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { WebSocket, WebSocketServer } from 'ws';
import { MAKE_FORMATS, type BuildStepId } from '@core/build';
import { boardById } from '@core/boards';
import type { Command } from '@core/commands';
import { isHistoryScope } from '@core/history';
import { ARCHIVE_EXTENSION } from '@core/package';
import { DEFAULT_PORT, MCP_COMPACT_PATH, MCP_PATH, UI_SOCKET_PATH, type ClientRequest, type RobotPartsAction, type ServerInfo, type ServerPush } from '@core/protocol';
import type { PcbDrcResult } from '@core/pcbDrc';
import { WORKSPACES, type UiState, type Workspace } from '@core/types';
import { parseView, type CodeTarget, type WindowView } from '@core/windows';
import { ApprovalBroker } from './Approvals';
import { DiagnosticsService } from './diagnostics/DiagnosticsService';
import { InterferenceAnalyzer } from './diagnostics/InterferenceAnalyzer';
import { motionOf } from '@core/motion';
import { BoardService } from './board/BoardService';
import { BoardRobotService } from './board/BoardRobot';
import type { PackageEntryKind } from './package/entryPath';
import type { Vec3 } from '@core/types';
import type { AiTask } from '@core/ai/types';
import { PnsRoutingService } from './pns/PnsRoutingService';
import { PnsUiSessions } from './pns/PnsUiSessions';
import { ZoneFillService, type ZoneFillArgs } from './zones/ZoneFillService';
import { DrcService } from './board/DrcService';
import { ErcService } from './kicad/ErcService';
import { KicadLibraries } from './kicad/KicadLibraries';
import { symbolOriginAt } from '@core/schematic';
import { isKicadPath, openKicadSchematic } from './kicad/KicadSchematicImport';
import { componentFor, saveComponent, type ComponentPlace } from './kicad/components';
import { DesignBlocks, placeDesignBlock, saveDesignBlock } from './blocks/DesignBlocks';
import type { ComponentSpec } from '@core/componentSpec';
import type { SchematicErcResult } from '@core/schematicErc';
import { nativeStepSchema } from './mcp/pnsTools';
import { exportDownloadFile } from './board/exportDownload';
import { BuildService } from './build/BuildService';
import { exchangeRateReader } from './build/exchangeRates';
import { BOARD_FILE_FORMATS, BoardFiles, type BoardFileFormat } from './board/BoardFiles';
import type { Shop } from '@core/shops';
import { BoardAnalyzer } from './diagnostics/BoardAnalyzer';
import { JointSweepAnalyzer } from './diagnostics/JointSweepAnalyzer';
import { MotionSweep } from './diagnostics/MotionSweep';
import { PhysicsAnalyzer } from './diagnostics/PhysicsAnalyzer';
import { WireService } from './wires/WireService';
import { WireAnalyzer } from './diagnostics/WireAnalyzer';
import { createDrive } from './sim/DriveClient';
import { DriveService } from './sim/DriveService';
import { PhysicsShapes } from './sim/PhysicsShapes';
import { ruleAnalyzer } from './diagnostics/RuleAnalyzer';
import { createEda } from './eda/EdaClient';
import { createCompute } from './compute/ComputeClient';
import { ExtensionService } from './extensions/ExtensionService';
import { ModelHub } from './ai/ModelHub';
import { ModelService } from './ai/ModelService';
import { StatusLightExample } from './ai/StatusLightExample';
import { AiDeploymentService } from './ai/deployment/DeploymentService';
import { aiLanInterfaces } from './ai/deployment/StatusLightLan';
import type { DeploymentRequest } from '@core/ai/deployment';
import type { StatusLightSample } from '@core/ai/statusLight';
import { ModelTrials } from './ai/runtime/ModelTrials';
import { OnnxRuntime } from './ai/runtime/OnnxRuntime';
import { PolicyPlayer } from './ai/runtime/PolicyPlayer';
import { createScriptTrainer } from './training/scriptTrainer';
import { TrainingService } from './training/TrainingService';
import { TaskService } from './training/TaskService';
import { settled } from './sim/robotDescription';
import { buildRobotModel } from '@core/robotModel';
import { FirmwareService } from './firmware/FirmwareService';
import { KicadService } from './kicad/KicadService';
import { LanguageService, type CodeQuery, type CodeRename } from './language/LanguageService';
import { applyRename } from './language/applyRename';
import { createKernel } from './kernel/KernelClient';
import { DrawingService, type DrawingFormat } from './solids/DrawingService';
import { ToleranceAnalyzer } from './diagnostics/ToleranceAnalyzer';
import { sheetSvg } from '@core/drawing/svg';
import { RecentProjects } from './recent/RecentProjects';
import { SampleService } from './samples/SampleService';
import { SolidService } from './solids/SolidService';
import { ClearanceService } from './solids/ClearanceService';
import { createMcpServer, describeTools, type McpContext } from './mcp';
import { AddonService } from './addons/AddonService';
import { LibraryService } from './library/LibraryService';
import { discoverPrinters } from './printer/discover';
import { PrinterService } from './printer/PrinterService';
import { SlicerService } from './slicer/SlicerService';
import { GcodeService } from './gcode/GcodeService';
import { PRUSASLICER, type SlicerCore } from '@core/slicing';

/** The slicer a request of the window names: PrusaSlicer when it names none, or one that is not a slicer. */
const coreGiven = (core: unknown): SlicerCore => (typeof core === 'string' && core ? core : PRUSASLICER.id);
import { WorkshopService } from './workshop/WorkshopService';
import { SerialMonitor, type LineEnding } from './serial/SerialMonitor';
import { RunService } from './python/RunService';
import { EnvironmentService } from './python/EnvironmentService';
import { environmentBase } from './python/environmentBase';
import { ProjectStore } from './store';
import { WindowService, type WindowClient } from './windows/WindowService';
import { Jobs } from './jobs/Jobs';
import { SettingsService } from './settings/SettingsService';
import { ProjectVersioning } from './versioning/ProjectVersioning';

export type FileKind = 'project' | 'archive' | 'step' | 'stl' | '3mf' | 'pdf' | 'svg' | 'dxf' | 'zip' | 'xml' | 'd356' | 'gcode' | 'model';

/** Native capabilities supplied by the desktop shell. All optional: the server also runs headless. */
export interface ServerHooks {
  captureScreenshot?: McpContext['captureScreenshot'];
  /** `startDir` is where the dialog opens; `kind` chooses the file types offered. */
  pickOpenFile?: (startDir: string | undefined, kind: FileKind) => Promise<string | null>;
  pickSaveFile?: (suggestedName: string, kind: FileKind) => Promise<string | null>;
  /** A folder to write into; `startDir` is where the dialog opens, `title` what it asks. */
  pickFolder?: (startDir: string | undefined, title?: string) => Promise<string | null>;
  revealPath?: (path: string) => void;
  revealProjectEntry?: (path: string, kind: PackageEntryKind) => void | Promise<void>;
  /** Windows of their own (brief 115): opened on one view (under the cursor when it was dragged out), brought forward, closed. */
  openWindow?: (view: WindowView, atCursor: boolean) => void;
  focusWindow?: (id: string) => void;
  closeWindow?: (id: string) => void;
  /** Opens the system's voice typing on the field that has the focus: a note spoken in the desktop app (brief 204). */
  dictate?: () => Promise<void>;
}

export interface ServerOptions {
  dataDir: string;
  version: string;
  port?: number;
  hooks?: ServerHooks;
  /** Open the first sample when this data folder has never held a project (the app's first run). */
  firstRunSample?: boolean;
  /** The folder of the sample packages; the `samples` folder beside the app when absent. */
  samplesDir?: string;
  /** The folder of the add-ons that came beside the app, offered and not installed; the `addons` folder beside it when absent. */
  addonsDir?: string;
  /** The folder of the runtimes that came beside the app (runtimes/onnx: ONNX Runtime); the `runtimes` folder beside it when absent. */
  runtimesDir?: string;
}

export interface StudioServer {
  port: number;
  store: ProjectStore;
  info: ServerInfo;
  close(): Promise<void>;
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** How much of a file the Project place is sent to show. */
const MAX_PREVIEW_CHARS = 400_000;

/** Only this machine may talk to the server: guards against DNS rebinding and drive-by web pages. */
function isLocalRequest(req: IncomingMessage): boolean {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
  if (!LOOPBACK.has(host)) return false;
  const origin = req.headers.origin;
  if (!origin || origin === 'null' || origin.startsWith('file://')) return true;
  try {
    return LOOPBACK.has(new URL(origin).hostname.toLowerCase()) || new URL(origin).hostname === '::1';
  } catch {
    return false;
  }
}

function readBody(req: IncomingMessage, limit = 8 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

const rpcError = (res: ServerResponse, status: number, message: string) => json(res, status, { jsonrpc: '2.0', error: { code: -32000, message }, id: null });

function listen(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (p: number, attemptsLeft: number) => {
      const onError = (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && attemptsLeft > 0) tryPort(p + 1, attemptsLeft - 1);
        else reject(err);
      };
      server.once('error', onError);
      server.listen(p, '127.0.0.1', () => {
        server.off('error', onError);
        resolve((server.address() as AddressInfo).port); // the real port: tests ask for 0 = any free one
      });
    };
    tryPort(port, 10);
  });
}

export async function startServer(opts: ServerOptions): Promise<StudioServer> {
  const store = new ProjectStore(opts.dataDir);
  const versions = new ProjectVersioning(store, () => broadcast({ type: 'project-versions' }), () => extensions.revokeProjectTrust());
  // The person's own settings, for every project (brief 180); a project's own are in the project.
  const settings = new SettingsService(opts.dataDir);
  store.generator = `Robot Studio ${opts.version}`;
  const hooks = opts.hooks ?? {};
  const chooseModelPath = (folder = false): Promise<string | null> => {
    if (folder && hooks.pickFolder) return hooks.pickFolder(undefined, 'Choose a folder with model files');
    if (!folder && hooks.pickOpenFile) return hooks.pickOpenFile(undefined, 'model');
    throw new Error('Choosing a file needs the desktop app. Type its full path instead.');
  };
  const wss = new WebSocketServer({ noServer: true });
  const firmware = new FirmwareService(store, opts.dataDir);
  const kernel = createKernel();
  const solids = new SolidService(store, kernel, opts.dataDir);
  const eda = createEda();
  // The background work of every service, shown at the foot of the window and listed for agents (brief 154).
  const jobs = new Jobs();
  const board = new BoardService(store, eda, solids.exportsDir, jobs);
  const nativeRouter = new PnsRoutingService(store, eda, { jobs });
  const zones = new ZoneFillService(store, eda, { jobs });
  const drc = new DrcService(store, eda, jobs, zones);
  const kicad = new KicadService(store, eda, solids.exportsDir);
  // A board's files one at a time (brief 211): a board house's, an assembler's, another EDA program's.
  const boardFiles = new BoardFiles(store, board, kicad);
  const erc = new ErcService(store, jobs, join(dirname(solids.exportsDir), 'tools'));
  const kicadLibraries = new KicadLibraries(jobs, join(dirname(solids.exportsDir), 'tools'));
  // One worker thread for the pure computations too heavy for this one (brief 154).
  const compute = createCompute();
  const designBlocks = new DesignBlocks(store.dataDir);
  const openKicad = (path: string, origin: string) => openKicadSchematic(path, { store, libraries: kicadLibraries, compute, jobs, toolsDir: join(dirname(solids.exportsDir), 'tools') }, origin);
  const clearance = new ClearanceService(store, kernel, solids);
  const drawings = new DrawingService(store, kernel, solids);
  const language = new LanguageService(store, opts.dataDir);
  // The robot's AI models (brief 220): their files in the project folder, read and recorded; they go with the code of the computer they run on.
  const models = new ModelService(store);
  const modelHub = new ModelHub(store, models, jobs, { base: process.env.ROBOT_STUDIO_MODEL_HUB });
  const environments = new EnvironmentService(opts.dataDir, jobs);
  const runs = new RunService(store, opts.dataDir, (partId) => models.deployFiles(partId), environments);
  // The apps and tools made for this robot: their files in the project folder, and what their buttons start.
  const extensions = new ExtensionService(store, runs, opts.dataDir, hooks.revealPath);
  const serial = new SerialMonitor(() => (firmware.state.toolchain.available ? (firmware.state.toolchain.path ?? null) : null));
  const samples = new SampleService(store, solids, eda, opts.samplesDir);
  // The projects opened lately, for the Home page and for agents.
  const recent = new RecentProjects(store, opts.dataDir);
  // Everything it takes to build the robot, written into one folder (the Build place).
  const build = new BuildService(store, solids, board, firmware, solids.exportsDir, drawings, boardFiles);
  build.defaultParent = () => settings.values['build.folder'] ?? '';
  const exchangeRates = exchangeRateReader();
  const interference = new InterferenceAnalyzer(kernel, (features) => solids.assetsFor(features));
  const travel = new JointSweepAnalyzer(interference);
  const motions = new MotionSweep(interference);
  // The physics engine, in a worker thread where the app has one: the live drive, and the standing analysis after a change.
  const engine = createDrive();
  // What the physics model collides as: the kernel's hulls of the parts made here (package L2).
  const physicsShapes = new PhysicsShapes(solids);
  const physics = new PhysicsAnalyzer(engine, physicsShapes);
  // The robot driven in the physics engine for the Controls place: runs only while a window asks for it.
  const drive = new DriveService(store, engine, physicsShapes);
  // Wires against the solids they run past: which one runs into what, and moving one clear.
  const wires = new WireService(store, solids, opts.dataDir, compute, jobs);
  // Wires that are not shown are not worked on (brief 207): hiding the Wires group takes them out of every calculation.
  const wiresShown = (): boolean => store.ui.groups.wiring !== 'hidden';
  const diagnostics = new DiagnosticsService(store, [ruleAnalyzer, interference], [new BoardAnalyzer(board), new WireAnalyzer(wires, wiresShown), new ToleranceAnalyzer(drawings), physics, travel], jobs);
  const approvals = new ApprovalBroker(() => wss.clients.size > 0);
  // Which places and files are in a window of their own, and where a place is shown when it is asked for.
  const windows = new WindowService(store, { open: hooks.openWindow, focus: hooks.focusWindow, close: hooks.closeWindow });
  // The boards in the robot follow their PCBs (brief 181): built again once no window is on the PCB place any more.
  const boardRobot = new BoardRobotService(store, solids, jobs, () => windows.shows('pcb'));
  windows.on('change', () => boardRobot.consider());
  // The library packages a person added from a source, and the sources themselves (brief 148).
  const libraries = new LibraryService(store);
  const mcpCtx: McpContext = { store, versions, settings, solids, samples, recent, diagnostics, travel, motions, board, boardRobot, nativeRouter, zones, drc, erc, kicadLibraries, designBlocks, openKicad, build, kicad, boardFiles, clearance, drawings, wires, language, serial, runs, extensions, libraries, physics, firmware, approvals, windows, jobs, version: opts.version, captureScreenshot: hooks.captureScreenshot };
  mcpCtx.physicsShapes = physicsShapes;
  mcpCtx.environments = environments;
  // The machines of this computer's workshop, and a printer's calibrations (brief 174): not part of a project.
  const workshop = new WorkshopService(opts.dataDir, kernel, solids.exportsDir);
  mcpCtx.workshop = workshop;
  workshop.on('change', () => broadcast({ type: 'workshop', workshop: workshop.state }));
  // Add-ons (briefs 200, 202): what is one maker's alone, or not for everybody — added on this computer when the person needs it.
  const addons = new AddonService(opts.dataDir, jobs, opts.addonsDir);
  mcpCtx.addons = addons;
  // The robot's AI models and the hub they are taken from (brief 220): set here, away from the context's one long line that every service shares.
  mcpCtx.models = models;
  mcpCtx.modelHub = modelHub;
  // Trying a model on this computer (package AI3): each runtime a file, listed here.
  const onnx = new OnnxRuntime(opts.runtimesDir ?? join(process.cwd(), 'runtimes'));
  const modelRuntimes = [onnx];
  const modelTrials = new ModelTrials(store, models, jobs, modelRuntimes);
  mcpCtx.modelTrials = modelTrials;
  const statusLightExample = new StatusLightExample(store, models, modelTrials);
  mcpCtx.statusLightExample = statusLightExample;
  const deployments = new AiDeploymentService(store, models, onnx);
  mcpCtx.aiDeployments = deployments;
  // A policy played on the robot in the studio's own physics, by the wiring its exporter wrote.
  const policyPlayer = new PolicyPlayer(store, models, jobs, modelRuntimes, (project, lookup) => physics.mjcf(project, lookup));
  mcpCtx.policyPlayer = policyPlayer;
  // Training runs (package AI4): Robot Studio trains nothing itself — the app's script trainer and the trainers of the added add-ons name the programs, this runs and follows them.
  // Learning tasks made from the robot (package AI5): the trainer's add-on writes the task's code from a brief of the robot; the robot's URDF is written beside it.
  const scriptTrainer = createScriptTrainer(() => runs.projectInterpreter());
  const tasks = new TaskService(store, async (project, lookup) => settled(buildRobotModel(project, lookup, await physicsShapes.of(project, lookup, { visuals: true }))), () => [scriptTrainer, ...addons.trainerDrivers()]);
  mcpCtx.tasks = tasks;
  const training = new TrainingService(store, models, jobs, () => [scriptTrainer, ...addons.trainerDrivers()], join(dirname(solids.exportsDir), 'tools'), tasks);
  mcpCtx.training = training;
  // The slicers, for the printed parts: found or installed, then run as background jobs. PrusaSlicer is the app's own; others come with add-ons.
  const slicer = new SlicerService(store, kernel, solids, workshop, jobs, opts.dataDir, () => addons.slicerDrivers(), () => addons.start());
  mcpCtx.slicer = slicer;
  slicer.on('change', () => broadcast({ type: 'slicer', slicer: slicer.state }));
  // A printer added without profiles gets its maker's by itself, where the slicer is there and finds them (brief 185).
  workshop.on('change', () => void slicer.matchAll().catch(() => undefined));
  // A sliced file handed to its printer: a folder, or the printer's web interface on the local network.
  const printers = new PrinterService(workshop, (moduleId, machine) => slicer.currentResult(moduleId, machine), jobs, opts.dataDir, (kind) => addons.linkDriver(kind));
  mcpCtx.printers = printers;
  // G-code simulated (brief 211): a part's slice, or a file the person picked — read only when it was registered here.
  const gcode = new GcodeService(store, slicer, workshop, compute);
  mcpCtx.gcode = gcode;
  void firmware.refresh();
  if (opts.firstRunSample && store.fresh) void samples.open(undefined, 'load').catch((e) => console.error('[robot-studio] could not open the sample robot:', e));

  const http = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (!isLocalRequest(req)) return rpcError(res, 403, 'Robot Studio only accepts connections from this machine.');

      if (url.pathname === '/health') {
        return json(res, 200, { name: 'robot-studio', version: opts.version, mcp: MCP_PATH, project: store.project.name, parts: store.project.parts.length });
      }

      if (url.pathname === '/exports/download' && req.method === 'GET') {
        try {
          const file = exportDownloadFile(solids.exportsDir, url.searchParams.get('path'));
          res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': file.bytes, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
          createReadStream(file.path).on('error', () => res.destroy()).pipe(res);
          return;
        } catch { return json(res, 404, { error: 'Export file unavailable.' }); }
      }

      // Display meshes of solid parts, fetched by the UI. The hash names one exact geometry, so it can be cached forever.
      const mesh = /^\/mesh\/([a-f0-9]{24})$/.exec(url.pathname);
      if (mesh && req.method === 'GET') {
        const data = await solids.mesh(mesh[1]);
        if (!data) return json(res, 404, { error: 'No such mesh' });
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': data.byteLength,
          'cache-control': 'public, max-age=31536000, immutable',
          ...(req.headers.origin ? { 'access-control-allow-origin': req.headers.origin } : {}), // already checked to be local
        });
        return void res.end(data);
      }

      // A G-code file the window simulates (brief 211): only one registered by GcodeService, by its token.
      const gcodeFile = /^\/gcode\/([a-f0-9]{24})$/.exec(url.pathname);
      if (gcodeFile && req.method === 'GET') {
        const file = gcode.file(gcodeFile[1]);
        if (!file) return json(res, 404, { error: 'No such G-code file.' });
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'content-length': file.bytes, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(req.headers.origin ? { 'access-control-allow-origin': req.headers.origin } : {}) });
        createReadStream(file.path).on('error', () => res.destroy()).pipe(res);
        return;
      }

      if (url.pathname === MCP_PATH || url.pathname === MCP_COMPACT_PATH) {
        if (req.method !== 'POST') {
          res.setHeader('allow', 'POST');
          return rpcError(res, 405, 'Method not allowed. This MCP endpoint is stateless: use POST.');
        }
        let body: unknown;
        try {
          body = JSON.parse(await readBody(req));
        } catch {
          return rpcError(res, 400, 'Body must be valid JSON.');
        }
        // Stateless Streamable HTTP: a fresh server + transport per request, so a restart
        // of the app never leaves agents holding a dead session.
        const server = createMcpServer(mcpCtx, undefined, url.pathname === MCP_COMPACT_PATH ? 'compact' : 'full');
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        res.on('close', () => {
          void transport.close();
          void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, body);
        return;
      }

      json(res, 404, { error: 'Not found' });
    } catch (e) {
      console.error('[robot-studio] request failed:', e);
      if (!res.headersSent) rpcError(res, 500, 'Internal server error');
    }
  });

  const port = await listen(http, opts.port ?? DEFAULT_PORT);

  const info: ServerInfo = {
    version: opts.version,
    port,
    mcpUrl: `http://127.0.0.1:${port}${MCP_PATH}`,
    mcpCompactUrl: `http://127.0.0.1:${port}${MCP_COMPACT_PATH}`,
    dataDir: opts.dataDir,
    libraryDir: store.libraryDir,
    tools: describeTools(mcpCtx),
    samples: samples.list(),
    desktop: !!hooks.pickOpenFile,
  };

  // ───────────── UI sync over WebSocket ─────────────

  const send = (ws: WebSocket, msg: ServerPush) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  const broadcast = (msg: ServerPush, except?: WebSocket) => {
    const text = JSON.stringify(msg);
    for (const ws of wss.clients) if (ws !== except && ws.readyState === WebSocket.OPEN) ws.send(text);
  };

  http.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== UI_SOCKET_PATH || !isLocalRequest(req)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  store.on('project', (origin: string) => {
    deployments.projectChanged();
    broadcast({ type: 'project', origin, ...store.state });
  });
  store.on('catalog', () => broadcast({ type: 'catalog', catalog: store.catalog, libraryErrors: store.libraryErrors }));
  libraries.on('change', () => broadcast({ type: 'libraries', libraries: libraries.state, data: libraries.data }));
  // Started here, once there is somebody to tell: a service made above starts nothing by itself.
  let addonSlicers = '';
  addons.on('change', () => {
    broadcast({ type: 'addons', addons: addons.state });
    // A slicer came or went with an add-on: the slicers are looked for again.
    const now = addons.slicerDrivers().map((s) => s.spec.id).join(',');
    if (now !== addonSlicers) {
      addonSlicers = now;
      void slicer.refresh().catch(() => undefined);
    }
  });
  void addons.start().catch((e) => console.error('[robot-studio] the add-ons could not be started:', e));
  store.on('activity', (entry) => broadcast({ type: 'activity', entry }));
  store.on('view', (action: 'fit') => broadcast({ type: 'view', action }));
  store.on('section-look', (target: string, index: number) => broadcast({ type: 'view', action: 'section-look', target, index }));
  diagnostics.on('change', () => broadcast({ type: 'diagnostics', state: diagnostics.state }));
  drc.on('result', (boardId: string, result: PcbDrcResult | null) => broadcast({ type: 'drc', boardId, result }));
  erc.on('result', (result: SchematicErcResult | null) => broadcast({ type: 'erc', result }));
  settings.on('change', () => broadcast({ type: 'settings', settings: settings.values }));
  // Progress comes many times a second; the windows hear of it at most every 100 ms, and at once when the list empties.
  let jobsTimer: NodeJS.Timeout | null = null;
  const sendJobs = () => { jobsTimer = null; broadcast({ type: 'jobs', jobs: jobs.list }); };
  jobs.on('change', () => {
    if (!jobs.list.length) { if (jobsTimer) clearTimeout(jobsTimer); sendJobs(); return; }
    jobsTimer ??= setTimeout(sendJobs, 100);
  });
  // A training run moves on many times a second; the windows hear of it at most four times a second.
  let trainingTimer: NodeJS.Timeout | null = null;
  training.on('change', () => {
    trainingTimer ??= setTimeout(() => { trainingTimer = null; broadcast({ type: 'training', running: training.running }); }, 250);
  });
  firmware.on('state', () => broadcast({ type: 'firmware', state: firmware.state }));
  firmware.on('log', (jobId: number, text: string) => broadcast({ type: 'job-log', jobId, text }));
  // An upload needs the port the monitor holds: the monitor lets go of it first.
  firmware.on('port', () => serial.close());
  serial.on('state', (state) => broadcast({ type: 'serial', state }));
  serial.on('data', (text: string) => broadcast({ type: 'serial-data', text }));
  environments.on('changed', (state) => broadcast({ type: 'python.environments', state }));
  runs.on('state', (state) => broadcast({ type: 'run', state }));
  runs.on('output', (text: string) => broadcast({ type: 'run-output', text }));
  approvals.on('change', () => broadcast({ type: 'approvals', requests: approvals.requests }));
  windows.on('change', () => broadcast({ type: 'windows', windows: windows.list }));
  drive.on('frame', (frame: DriveFrame) => broadcast({ type: 'sim', frame }));
  drive.on('stopped', (reason: string | null) => broadcast({ type: 'sim', frame: null, ...(reason ? { reason } : {}) }));
  // UI state set by an agent goes to every window; what a window reports goes to the others only (see ui.update).
  let wiresWereShown = wiresShown();
  store.on('ui', (ui: UiState, origin: string) => {
    if (origin !== 'ui') broadcast({ type: 'ui', ui });
    // The wires hidden: what the windows were waiting for is let go, and the design's issues are told without them. Shown again: they are looked at again.
    if (wiresShown() === wiresWereShown) return;
    wiresWereShown = !wiresWereShown;
    if (!wiresWereShown) for (const ws of wss.clients) wires.forget(askerOf(ws));
    diagnostics.recheck('view');
  });

  const currentProject = (projectId?: string) => { if (projectId !== undefined && projectId !== store.project.id) throw new Error('The project changed before the PCB operation started. Retry on the current board.'); };
  const deploymentTarget = (p: DeploymentRequest): [string, string] => {
    if ((p?.projectId !== undefined && p.projectId !== store.project.id)
      || (p?.projectPath !== undefined && p.projectPath !== store.filePath)) {
      throw new Error('The project changed. Reopen the model in the current project.');
    }
    if (typeof p?.id !== 'string' || typeof p?.destinationId !== 'string') throw new Error('Choose a model and destination for the deployment.');
    return [p.id, p.destinationId];
  };
  /** A window by a name of its own, for what it is waiting for (the wires of the pose it shows). */
  const askers = new WeakMap<WebSocket, string>();
  let askerSeq = 0;
  const askerOf = (ws: WebSocket): string => askers.get(ws) ?? (askers.set(ws, `window:${++askerSeq}`), askers.get(ws)!);
  const methods: Record<string, (params: any, from: WindowClient & { ws: WebSocket }) => unknown | Promise<unknown>> = {
    // Each place keeps its own Undo and Redo (brief 191): a window says where a change was made, and which place's history it steps.
    dispatch: (p: { cmd: Command; scope?: unknown; filePath?: string; source?: { projectId: string; revision: number } }) => {
      if (p.filePath !== undefined && p.filePath !== store.filePath) throw new Error('The open project changed.');
      if (p.source && (p.source.projectId !== store.project.id || p.source.revision !== store.rev)) throw new Error('The project changed while the edit was being prepared. Try again with the current design.');
      return store.dispatch(p.cmd, 'ui', isHistoryScope(p?.scope) ? p.scope : undefined);
    },
    undo: (p?: { scope?: unknown }) => store.undo('ui', isHistoryScope(p?.scope) ? p.scope : undefined),
    redo: (p?: { scope?: unknown }) => store.redo('ui', isHistoryScope(p?.scope) ? p.scope : undefined),
    // Windows share what they show of the robot; the place is the main window's alone, so a window of its own never sets it.
    'ui.update': (p: Partial<UiState> & { sectionProjectId?: string }, from) => {
      if (p.sectionViews && p.sectionProjectId !== undefined && p.sectionProjectId !== store.project.id) throw new Error('The project changed before the section view was updated.');
      const ui = store.setUi(from.view ? { ...p, workspace: undefined } : p, 'ui');
      broadcast({ type: 'ui', ui, from: 'window' }, from.ws);
      return ui;
    },
    // Windows of their own (brief 115).
    'window.open': (p: { view: string; atCursor?: boolean }) => windows.open(p?.view, !!p?.atCursor),
    'window.close': (p: { id: string }) => windows.close(String(p?.id)),
    'window.dock': (_p, from) => {
      if (!from.view) throw new Error('This is the main window.');
      windows.dock(from.view);
    },
    // A person asks for a place from any window: it is shown where it lives, and that window comes forward.
    'window.show': (p: { workspace: Workspace; code?: CodeTarget; robot?: RobotPartsAction }) => {
      if (!WORKSPACES.includes(p?.workspace)) throw new Error('No such place.');
      const code = p.code && parseView(`file:${p.code.partId}:${p.code.path}`) ? { partId: p.code.partId, path: p.code.path, line: Number(p.code.line) || 1 } : undefined;
      const robot = p.robot;
      if (robot) {
        if (p.workspace !== 'assembly' || robot.filePath !== store.filePath) throw new Error('The open robot project changed.');
        if (robot.kind === 'place') {
          if (!store.project.customModules.some((module) => module.id === robot.moduleId)) throw new Error('This design is no longer in the project.');
          if (robot.assemblyId !== undefined && !store.project.assemblies.some((assembly) => assembly.id === robot.assemblyId)) throw new Error('This sub-assembly is no longer in the project.');
        } else if (robot.kind !== 'show' || !Array.isArray(robot.ids) || robot.ids.length > store.project.parts.length || robot.ids.some((id) => typeof id !== 'string')) {
          throw new Error('Choose parts from the open project to show.');
        }
      }
      windows.show(p.workspace, { origin: 'window', focus: true, code, robot });
    },
    // A note spoken in the desktop app (brief 204): the system's voice typing types into it.
    'ui.dictate': async () => {
      if (!hooks.dictate) throw new Error('Speaking a note needs the desktop app on Windows, or a browser that listens (Chrome, Edge).');
      await hooks.dictate();
      return { opened: true };
    },
    // The person's settings (brief 180): set from the Settings place; a project's own go through dispatch (settings.project).
    'settings.set': (p: { values: unknown }) => settings.set(p?.values),
    'settings.chooseFolder': async (p: { title?: string }) => {
      if (!hooks.pickFolder) throw new Error('Choosing a folder needs the desktop app. Type its full path instead.');
      const folder = await hooks.pickFolder(settings.values['build.folder'] || undefined, p?.title ?? 'Choose a folder');
      return folder ? { folder } : { cancelled: true };
    },
    'project.new': (p: { name?: string }) => store.newProject(p?.name, 'ui', settings.inEffect()),
    'project.sample': (p: { id?: string }) => samples.open(p?.id, 'ui'),
    // The project as its package: what the Project place lists, and one of its files as it would be saved now.
    'project.files': () => store.listing(),
    'project.file': (p: { path: string }) => ({ path: p.path, text: store.fileText(p.path)?.slice(0, MAX_PREVIEW_CHARS) ?? null }),
    'project.version.status': () => versions.status(),
    'project.version.initialize': (p: unknown) => versions.initialize(p),
    'project.version.commit': (p: unknown) => versions.commit(p),
    'project.version.changes': (p: unknown) => versions.changes(p),
    'project.version.history': (p: unknown) => versions.history(p),
    'project.version.graph': (p: unknown) => versions.graph(p),
    'project.version.diff': (p: unknown) => versions.diff(p),
    'project.version.remote': (p: unknown) => versions.configure(p),
    'project.version.testRemote': (p: unknown) => versions.testRemote(p),
    'project.version.push': (p: unknown) => versions.push(p),
    'project.version.fetch': (p: unknown) => versions.fetch(p),
    'project.version.pull': (p: unknown) => versions.pull(p, 'ui'),
    'project.version.createBranch': (p: unknown) => versions.createBranch(p),
    'project.version.switchBranch': (p: unknown) => versions.switchBranch(p, 'ui'),
    'project.version.openRevision': (p: unknown) => versions.openRevision(p, 'ui'),
    'project.version.clone': (p: unknown) => versions.clone(p, 'ui'),
    // The Home page: the projects opened lately, and a picture of the one being left.
    'recent.list': () => recent.list(),
    'recent.open': (p: { path: string }) => recent.open(p.path, 'ui'),
    'recent.forget': (p: { path: string }) => recent.forget(p.path),
    'recent.thumbnail': (p: { image: string }) => recent.saveThumbnail(p.image),
    'motion.check': (p: { motion: string }) => motions.check(store.project, store.lookup, motionOf(store.project, p.motion)),
    'wires.settle': (p?: { ids?: string[] }) => wires.settle(p?.ids, 'ui'),
    // Each window asks for the pose it shows: what it asked for before and shows no longer is not laid.
    'wires.shapes': (p: { values?: Record<string, number>; have?: Record<string, string> } | undefined, from) => (wiresShown() ? wires.shapes(p?.values, p?.have, askerOf(from.ws)) : { wires: {}, same: [], pending: 0, more: 0 }),
    'sim.start': () => drive.start(),
    'sim.targets': (p: { joints?: Record<string, number>; baseVelocity?: unknown }) => drive.setTargets(p?.joints ?? {}, p?.baseVelocity),
    'sim.stop': () => drive.stop(),
    'sim.grab': (p: { part: string; local: [number, number, number]; target: [number, number, number] } | null) => drive.grab(p ?? null),
    // A policy of the project drives the robot instead of the window's targets (package AI3); null gives the joints back.
    'sim.pilot': (p: { id: string; command?: unknown } | null) => (p ? policyPlayer.fly(drive, String(p.id), p.command) : policyPlayer.release(drive)),
    'sim.command': (p: unknown) => policyPlayer.steer(p),
    'jobs.cancel': (input: { id: number }) => ({ cancelled: jobs.cancel(input.id) }),
    'pcb.native.status': () => nativeRouter.status(),
    'pcb.zones.status': () => zones.status(),
    'pcb.zones.fill': (input: { projectId?: string; boardId?: string }) => zones.fill(input, 'ui'),
    'pcb.drc.run': (input: { projectId?: string; boardId?: string }) => drc.run(input, 'ui'),
    'sch.erc.run': (input: { projectId?: string }) => erc.run(input),
    // KiCad's own libraries (brief 166, S3d): searched, a symbol's details, a part of one added.
    'kicad.symbols.search': (input: { query: string; limit?: number }) => kicadLibraries.search(String(input?.query ?? ''), input?.limit),
    'kicad.symbols.details': (input: { library: string; name: string }) => kicadLibraries.details(input.library, input.name),
    'kicad.symbols.preview': (input: { library: string; name: string; footprint?: string | null }) => kicadLibraries.module(input.library, input.name, input.footprint),
    // `at` is the point right-clicked on the sheet: the symbol is centred there.
    'kicad.symbols.add': async (input: { library: string; name: string; footprint?: string | null; partName?: string; boardId?: string; sheetId?: string; at?: { x: number; y: number } }) => {
      const { module, warnings } = await kicadLibraries.module(input.library, input.name, input.footprint);
      return { ...store.dispatch({ type: 'part.addModule', module, ...(input.partName ? { name: input.partName } : {}), ...(input.boardId ? { boardId: input.boardId } : {}), ...(input.sheetId ? { schematicSheetId: input.sheetId } : {}), ...(input.at ? { schematic: symbolOriginAt(module, input.at) } : {}) }, 'ui'), warnings };
    },
    // A component defined from nothing (brief 166, S3e): KiCad's footprints searched, the module as it would be, saved.
    'kicad.footprints.search': (input: { query: string; pins?: number; limit?: number }) => kicadLibraries.searchFootprints(String(input?.query ?? ''), input?.pins, input?.limit),
    'component.preview': (input: { spec: ComponentSpec; moduleId?: string }) => componentFor(input.spec, input.moduleId, { store, libraries: kicadLibraries }),
    'component.save': (input: { spec: ComponentSpec; moduleId?: string; place?: ComponentPlace }) => saveComponent(input.spec, { moduleId: input.moduleId, place: input.place }, { store, libraries: kicadLibraries, run: (command) => store.dispatch(command, 'ui') }),
    // Design blocks (brief 166, S3f): kept on this computer, saved from the open project, placed on a page of it.
    'blocks.list': () => designBlocks.list(),
    'blocks.get': (input: { id: string }) => designBlocks.get(String(input?.id ?? '')),
    'blocks.save': (input: { ids: string[]; name: string; description?: string; replace?: string }) => saveDesignBlock(store, designBlocks, input),
    'blocks.place': (input: { id: string; boardId?: string; sheetId?: string; at?: { x: number; y: number } }) => placeDesignBlock(designBlocks, (command) => store.dispatch(command, 'ui'), input),
    'blocks.remove': (input: { id: string }) => designBlocks.remove(String(input?.id ?? '')),
    'pcb.zones.stitch': (input: Required<Pick<ZoneFillArgs, 'stitching'>> & ZoneFillArgs) => { if (!input?.stitching) throw new Error('Stitching needs its settings.'); return zones.fill(input, 'ui'); },
    'pcb.zones.start': (input: { projectId?: string; boardId?: string }) => zones.start(input, 'ui'),
    'pcb.zones.job': (input: { id: string }) => zones.job(input.id),
    'pcb.zones.cancel': (input: { id: string }) => zones.cancel(input.id),
    'pcb.native.begin': (input) => nativeRouter.begin(input),
    'pcb.native.drag': (input) => nativeRouter.beginDrag(input),
    'pcb.native.step': (input) => { const args = nativeStepSchema.parse(input); return nativeRouter.operation(args.sessionId, args.operation, args.params); },
    'pcb.native.finish': (input: { sessionId: string }) => nativeRouter.finish(input.sessionId, 'ui'),
    'board.robot.place': (p: { boardId?: string; assemblyId?: string; name?: string; position?: Vec3; rotation?: Vec3; replace?: string }) => boardRobot.place(p ?? {}, 'ui'),
    'board.robot.sync': () => boardRobot.sync(),
    'board.route': (p?: { boardId?: string; projectId?: string }) => { currentProject(p?.projectId); return board.autoroute('ui', p?.boardId); },
    'pcb.path.check': (p: unknown) => board.checkPath(p, 'window'),
    'pcb.path.commit': (p: unknown) => board.commitPath(p, 'ui'),
    'pcb.copper.update': (p: unknown) => board.updateCopper(p, 'ui'),
    'board.export': (p?: { boardId?: string; projectId?: string }) => { currentProject(p?.projectId); return board.exportFabrication(p?.boardId); },
    'board.kicad': (p?: { boardId?: string; projectId?: string }) => { currentProject(p?.projectId); return board.exportKicad(p?.boardId); },
    'kicad.status': () => kicad.status(),
    'kicad.schematic': (p?: { boardId?: string }) => kicad.exportSchematic(p?.boardId),
    'kicad.exportPlace': () => ({ ...kicad.exportPlace(), canChoose: !!hooks.pickFolder }),
    'kicad.chooseExportFolder': async () => {
      if (!hooks.pickFolder) throw new Error("Choosing a folder needs the desktop app. The export is written into the app's exports folder.");
      const folder = await hooks.pickFolder(kicad.exportPlace().folder, 'Where to export the schematic');
      return folder ? kicad.chooseExportFolder(folder) : { cancelled: true };
    },
    'kicad.exportSchematic': (p: { boardId?: string; formats: unknown }) => kicad.startSchematicExport({ boardId: p?.boardId, formats: p?.formats }),
    'kicad.reveal': (p: { path?: string }) => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      // Only a folder a schematic export of this run wrote is ever opened.
      if (!p?.path || !kicad.wrote(p.path)) throw new Error('Not a folder this export wrote.');
      hooks.revealPath(p.path);
      return { path: p.path };
    },
    'kicad.check': (p: { kind: 'erc' | 'drc'; boardId?: string; projectId?: string }) => { currentProject(p.projectId); return kicad.startCheck(p.kind, p.boardId); },
    'kicad.fabrication': (p?: { boardId?: string; projectId?: string }) => { currentProject(p?.projectId); return kicad.startFabrication(p?.boardId); },
    'kicad.model': (p: { format: 'step' | 'glb'; boardId?: string; projectId?: string }) => { currentProject(p.projectId); return kicad.startModel(p.format, p.boardId); },
    'kicad.job': (p: { id: string }) => kicad.job(p.id),
    'kicad.cancel': (p: { id: string }) => kicad.cancel(p.id),
    'language.status': () => language.status(),
    'language.query': (p: CodeQuery) => language.query(p),
    'language.rename': (p: CodeRename) => applyRename(language, store, p, 'ui'),
    'serial.state': () => ({ ...serial.state, text: serial.read() }),
    'serial.open': (p: { partId: string; port: string; baud: number }) => serial.open(p),
    'serial.send': (p: { text: string; ending?: LineEnding }) => serial.send(p.text, p.ending),
    'serial.close': () => serial.close(),
    'serial.clear': () => serial.clear(),
    'python.interpreters': (p?: { refresh?: boolean }) => runs.interpreters(!!p?.refresh),
    'python.systemInterpreters': (p?: { refresh?: boolean }) => runs.systemInterpreters(!!p?.refresh),
    'python.choose': (p: { path: string }) => runs.choose(p?.path),
    'python.environments': () => environments.list(),
    'python.environmentCreate': async (p: { name: string; path: string }) => environments.create(p?.name, await environmentBase(runs, p?.path)),
    'python.environmentRegister': async (p: { name: string; path: string }) => environments.register(p?.name, await environmentBase(runs, p?.path, true)),
    'python.environmentRename': (p: { id: string; name: string }) => environments.rename(p?.id, p?.name),
    'python.environmentRemove': (p: { id: string }) => environments.remove(p?.id),
    'python.environmentInstall': (p: { id: string; packageSpec: string; confirmed?: boolean }) => {
      if (p?.confirmed !== true) throw new Error('Confirm the package installation in Settings → Environments first.');
      return environments.install(environments.prepareInstall(p.id, p.packageSpec));
    },
    'run.python': (p: { partId: string; path: string }) => runs.run(p?.partId, p?.path),
    'run.deploy': (p: { partId: string }) => runs.deploy(p?.partId),
    'run.stop': () => runs.stop(),
    'run.send': (p: { text: string }) => runs.send(p?.text),
    'run.state': () => ({ ...runs.state, text: runs.read() }),
    // Library packages (brief 148). Only the window adds a source: an address is the person's to give.
    'library.state': async (p: { refresh?: boolean }) => {
      if (p?.refresh) await libraries.refreshAll();
      return libraries.state;
    },
    'library.addSource': (p: { url: string }) => libraries.addSource(String(p?.url ?? '')),
    'library.removeSource': (p: { url: string }) => libraries.removeSource(String(p?.url)),
    'library.install': (p: { url: string; id: string }) => libraries.install(String(p?.url), String(p?.id)),
    'library.remove': (p: { id: string }) => libraries.remove(String(p?.id)),
    // Extensions (brief 133). A button pressed in the window is the person's own doing; the first press of an extension still asks (see ExtensionService.run).
    'extension.state': () => extensions.state(),
    'extension.run': (p: { id: string; action?: string; allow?: boolean }) => extensions.run(String(p?.id), p?.action, p?.allow === true),
    'extension.remove': (p: { id: string }) => extensions.remove(String(p?.id), false, 'ui'),
    // The AI place (brief 220). What a model is — its name, where it runs — is changed by commands; these are its files.
    'ai.state': () => models.state(),
    'ai.model.choose': async (p?: { folder?: boolean }) => ({ path: await chooseModelPath(p?.folder) }),
    'ai.model.preview': (p?: { path?: string; folder?: boolean }) => {
      const path = typeof p?.path === 'string' ? p.path.trim() : '';
      if (!path) throw new Error('Give the full path of the model file or folder.');
      return models.preview(p?.folder ? { folder: path } : { files: [{ from: path }] });
    },
    'ai.model.add': async (p: { path?: string; folder?: boolean; id?: string; name?: string; task?: AiTask; runsOn?: string }) => {
      let path = typeof p?.path === 'string' && p.path.trim() ? p.path.trim() : null;
      if (!path) {
        path = await chooseModelPath(p?.folder);
        if (!path) return { cancelled: true };
      }
      const { path: _path, folder, ...meta } = p ?? {};
      return models.add({ ...meta, ...(folder ? { folder: path } : { files: [{ from: path }] }) }, 'ui');
    },
    // A model hub (Hugging Face): the person's own click is their yes to the download.
    'ai.hub.search': async (p: { query?: string; pipeline?: string }) => ({ models: await modelHub.search(String(p?.query ?? '').trim() || undefined, p?.pipeline || undefined) }),
    'ai.hub.repo': (p: { repo: string }) => modelHub.repo(String(p?.repo)),
    'ai.hub.download': (p: { repo: string; revision?: string; files?: string[]; id?: string; name?: string; task?: AiTask; runsOn?: string }) => modelHub.download({ ...p, repo: String(p?.repo) }, 'ui'),
    'ai.example.add': (p?: { name?: string }) => statusLightExample.add('ui', p?.name),
    'ai.example.run': (p: { id: string; sample: StatusLightSample }) => statusLightExample.run(String(p?.id), p?.sample, 'ui'),
    'ai.deployment.state': (p: DeploymentRequest) => deployments.state(...deploymentTarget(p)),
    'ai.deployment.interfaces': () => aiLanInterfaces(),
    'ai.deployment.credentials': (p: DeploymentRequest) => deployments.credentials(...deploymentTarget(p)),
    'ai.deployment.deploy': (p: DeploymentRequest) => deployments.deploy(...deploymentTarget(p)),
    'ai.deployment.test': (p: DeploymentRequest & { sample: StatusLightSample }) => deployments.test(...deploymentTarget(p), p.sample),
    'ai.deployment.monitor': (p: DeploymentRequest & { enabled: boolean }) => {
      if (typeof p?.enabled !== 'boolean') throw new Error('Choose whether to enable deployment sampling.');
      return deployments.monitor(...deploymentTarget(p), p.enabled);
    },
    'ai.deployment.stop': (p: DeploymentRequest) => deployments.stop(...deploymentTarget(p)),
    'ai.model.remove': (p: { id: string; deleteFiles?: boolean }) => models.remove(String(p?.id), p?.deleteFiles === true, 'ui'),
    'ai.model.reread': (p: { id: string }) => models.reread(String(p?.id), 'ui'),
    // Trying a model here: what can run it, the last result of this session, and a run.
    'ai.runtime': () => modelTrials.state(),
    'ai.trial': (p: { id: string }) => modelTrials.of(String(p?.id)),
    'ai.trial.run': (p: { id: string; spec?: unknown }) => modelTrials.run(String(p?.id), p?.spec, 'ui'),
    // A policy played on the robot in the physics: the last run of this session, and a run.
    'ai.play': (p: { id: string }) => policyPlayer.of(String(p?.id)),
    'ai.play.run': (p: { id: string; spec?: unknown }) => policyPlayer.simulate(String(p?.id), p?.spec),
    // Training runs (package AI4): the person's own click is their yes to starting one.
    'ai.trainers': async () => ({ trainers: await training.trainers() }),
    'ai.train.state': () => ({ running: training.running }),
    'ai.train.of': (p: { id: string; lines?: number }) => training.of(String(p?.id), Number(p?.lines ?? 80)),
    'ai.train.start': (p: { name?: string; trainer?: string; recipe?: unknown }) => training.start(p ?? {}, 'ui'),
    'ai.train.stop': (p: { id: string }) => training.stop(String(p?.id)),
    'ai.train.remove': (p: { id: string; deleteFiles?: boolean }) => training.remove(String(p?.id), 'ui', p?.deleteFiles === true),
    'ai.tasks': () => ({ tasks: tasks.states().map(({ task, fresh, edited, missing }) => ({ id: task.id, fresh, edited, missing })) }),
    'ai.task.generate': (p: { trainer?: string; kind?: string; name?: string; options?: unknown }) => tasks.generate(p ?? {}, 'ui'),
    'ai.task.regenerate': (p: { id: string; force?: boolean }) => tasks.regenerate(String(p?.id), { force: p?.force === true }, 'ui'),
    'ai.task.file': (p: { id: string; path: string }) => tasks.read(String(p?.id), p?.path),
    'ai.task.remove': (p: { id: string; deleteFiles?: boolean }) => tasks.remove(String(p?.id), 'ui', p?.deleteFiles === true),
    'ai.task.reveal': (p: { id: string }) => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      hooks.revealPath(tasks.dir(tasks.of(String(p?.id)).id));
      return { ok: true };
    },
    'ai.model.reveal': (p: { id: string }) => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      // Only the folder of a model of the open project is ever opened.
      const path = models.folderOf(String(p?.id));
      hooks.revealPath(path);
      return { path };
    },
    'extension.reveal': (p: { id: string }) => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      // Only the folder of an extension of the open project is ever opened.
      const path = extensions.folderOf(String(p?.id));
      hooks.revealPath(path);
      return { path };
    },
    'exports.reveal': (p: { path?: string }) => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      // Only what Robot Studio wrote itself is ever opened.
      if (!p?.path?.startsWith(solids.exportsDir)) throw new Error('Not an export of Robot Studio.');
      hooks.revealPath(p.path);
      return { path: p.path };
    },
    // The workshop (brief 174): the window asks for it when it shows the Build place, and is told when it changes.
    'workshop.get': () => workshop.state,
    'workshop.setMachine': (p: Record<string, unknown>) => workshop.setMachine(p ?? {}),
    'workshop.removeMachine': (p: { id: string }) => workshop.removeMachine(String(p?.id)),
    'workshop.choose': (p: { shop: Shop; id: string | null }) => workshop.choose(p.shop, p.id ?? null),
    'workshop.setCalibration': (p: { id: string; calibration: Record<string, unknown> }) => workshop.setCalibration(String(p?.id), p?.calibration ?? {}).machine,
    'workshop.removeCalibration': (p: { id: string; material: string }) => workshop.removeCalibration(String(p?.id), String(p?.material)),
    'workshop.setMaterial': async (p: { id: string; setting: Record<string, unknown> }) => {
      await slicer.checkPrintProfile(workshop.machine(String(p?.id)), typeof p?.setting?.print_profile === 'string' ? p.setting.print_profile : undefined);
      return workshop.setMaterialSetting(String(p?.id), p?.setting ?? {}).machine;
    },
    'workshop.removeMaterial': (p: { id: string; material: string; thickness_mm?: number }) => workshop.removeMaterialSetting(String(p?.id), String(p?.material), typeof p?.thickness_mm === 'number' ? p.thickness_mm : undefined),
    'workshop.gauge': async () => {
      if (!hooks.pickSaveFile) return workshop.writeGauge();
      const path = await hooks.pickSaveFile('calibration-gauge.stl', 'stl');
      return path ? workshop.writeGauge(path) : { cancelled: true };
    },
    // The slicer (brief 174). Installing it from the window is the person's own doing: it needs no second yes.
    'slicer.get': () => slicer.current(),
    'slicer.install': (p?: { core?: SlicerCore }) => slicer.install(coreGiven(p?.core)),
    'slicer.vendors': (p?: { core?: SlicerCore }) => slicer.vendors(coreGiven(p?.core)),
    'slicer.profiles': (p: { core?: SlicerCore; vendor: string; model: string; variant: string; printer?: string; materials?: string[] }) => slicer.profiles({ core: coreGiven(p?.core), vendor: String(p?.vendor), model: String(p?.model), variant: String(p?.variant), ...(p?.printer ? { printer: String(p.printer) } : {}), materials: Array.isArray(p?.materials) ? p.materials.map(String).slice(0, 24) : [] }),
    // A printer's profiles are kept only when every name is one the slicer has.
    'slicer.setup': async (p: { id: string; slicer: unknown }) => workshop.setMachine({ id: String(p?.id), slicer: p?.slicer === null ? null : await slicer.checked(p?.slicer) }),
    'slicer.slice': (p: { moduleId: string; machine?: string }) => slicer.slice(String(p?.moduleId), p?.machine ? { machine: String(p.machine) } : {}),
    // Sending a sliced file to its printer. From the window it is the person's own doing; the key of a printer's web interface is entered only here.
    'printer.keys': () => printers.withKey,
    // The simulation of a part's slice, or of a G-code file the person picks (brief 211).
    'toolpath.slice': (p: { moduleId: string; machine?: string }) => gcode.ofSlice(String(p?.moduleId), p?.machine ? String(p.machine) : undefined),
    'toolpath.file': async () => {
      if (!hooks.pickOpenFile) throw new Error('Opening a G-code file needs the desktop app.');
      const path = await hooks.pickOpenFile(undefined, 'gcode');
      return path ? gcode.ofFile(path) : { cancelled: true };
    },
    'printer.find': () => discoverPrinters(8000, addons.finders()),
    // Add-ons. Installing one from the window is the person's own doing: it is code that then runs on this computer.
    'addons.state': async (p: { refresh?: boolean }) => (p?.refresh ? addons.refresh() : addons.state),
    'addons.addSource': (p: { url: string }) => addons.addSource(String(p?.url ?? '')),
    'addons.removeSource': (p: { url: string }) => addons.removeSource(String(p?.url)),
    'addons.install': (p: { source: string; id: string }) => addons.install(String(p?.source), String(p?.id)),
    'addons.remove': (p: { id: string }) => addons.remove(String(p?.id)),
    'printer.setKey': (p: { id: string; key: string | null }) => printers.setKey(String(p?.id), p?.key ?? null),
    'printer.send': (p: { moduleId: string; machine?: string; start?: boolean }) => printers.send(String(p?.moduleId), { ...(p?.machine ? { machine: String(p.machine) } : {}), start: p?.start === true }),
    'printer.revealFolder': async (p: { machine: string; folder: string }) => {
      if (!hooks.revealProjectEntry && !hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      if (typeof p?.machine !== 'string' || typeof p?.folder !== 'string') throw new Error('The printer and its destination folder are required.');
      const folder = printers.folderToReveal(p.machine, p.folder);
      if (hooks.revealProjectEntry) await hooks.revealProjectEntry(folder, 'folder');
      else hooks.revealPath?.(folder);
      return { folder };
    },
    'build.state': () => build.state,
    'build.exchangeRates': () => exchangeRates(),
    'build.export': (p?: { steps?: BuildStepId[] }) => build.export(p?.steps),
    'build.exportShoppingList': async (p?: { chooseLocation?: boolean; projectId?: string }) => {
      const projectId = p?.projectId ?? store.project.id;
      const assertSameProject = () => {
        if (projectId !== store.project.id) throw new Error('The project changed before the shopping list was saved. Export it again from Buy.');
      };
      assertSameProject();
      let parent: string | undefined;
      if (p?.chooseLocation === true && hooks.pickFolder) {
        parent = (await hooks.pickFolder(build.state.chosen ? dirname(build.state.folder) : undefined, 'Save the shopping list (PDF and CSV)')) ?? undefined;
        if (!parent) return { cancelled: true };
      }
      assertSameProject();
      const done = await build.export(['buy'], parent, { rememberDestination: false });
      if (!done.files.some((file) => file.step === 'buy')) throw new Error('There are no parts or wires in the shopping list.');
      return { ...done, destination: build.shoppingListFolder(done.folder) };
    },
    'build.choose': async () => {
      if (!hooks.pickFolder) throw new Error("Choosing a folder needs the desktop app. The build is written into the app's exports folder.");
      const parent = await hooks.pickFolder(build.state.chosen ? dirname(build.state.folder) : undefined);
      return parent ? build.choose(parent) : { cancelled: true };
    },
    'build.reveal': async (p?: { shoppingList?: string }) => {
      if (!hooks.revealProjectEntry && !hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      // Only a build folder or its shopping list subfolder written by this server can be opened.
      const folder = p?.shoppingList ? build.shoppingListFolder(p.shoppingList) : build.state.folder;
      if (!existsSync(folder)) throw new Error('Nothing has been written yet: export the build first.');
      if (hooks.revealProjectEntry) await hooks.revealProjectEntry(folder, 'folder');
      else hooks.revealPath?.(folder);
      return { path: folder };
    },
    'project.open': async () => {
      if (!hooks.pickOpenFile) throw new Error('Opening files needs the desktop app.');
      const path = await hooks.pickOpenFile(store.projectsDir, 'project');
      if (!path) return { cancelled: true };
      // A KiCad schematic is read into a new project of its own (brief 166, S3d).
      if (isKicadPath(path)) return openKicad(path, 'ui');
      return { path: store.openFile(path, 'ui') };
    },
    'project.export': async () => {
      if (!hooks.pickSaveFile) throw new Error('Exporting needs the desktop app.');
      const path = await hooks.pickSaveFile(`${store.project.name.replace(/[^\w\- ]+/g, '').trim() || 'robot'}${ARCHIVE_EXTENSION}`, 'archive');
      return path ? store.exportArchive(path) : { cancelled: true };
    },
    'project.reveal': () => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      hooks.revealPath(store.folderPath);
      return { path: store.folderPath };
    },
    'project.revealEntry': async (p: { projectId?: unknown; revision?: unknown; path?: unknown; kind?: unknown }) => {
      if (!hooks.revealProjectEntry) throw new Error('Opening Windows Explorer needs the desktop app.');
      if (p?.projectId !== store.project.id || p?.revision !== store.rev) throw new Error('The project has changed. Open the menu again.');
      if (p.kind !== 'file' && p.kind !== 'folder') throw new Error('Choose a project file or folder.');
      const path = store.revealEntryPath(p.path, p.kind);
      await hooks.revealProjectEntry(path, p.kind);
      return { path };
    },
    'library.reveal': () => {
      if (!hooks.revealPath) throw new Error('Opening folders needs the desktop app.');
      hooks.revealPath(store.libraryDir);
      return { path: store.libraryDir };
    },
    'library.define': (p: { module: unknown }) => ({ id: store.defineLibraryModule(p.module).id }),
    // Solid geometry (CAD kernel).
    'solid.define': (p: { module: unknown; place?: boolean; assemblyId?: string; source?: { projectId: string; revision: number }; replaceManufacturing?: boolean }, from) => solids.defineModule(p.module, 'ui', { place: p.place, assemblyId: p.assemblyId, source: p.source, replaceManufacturing: p.replaceManufacturing, scope: from.view && 'design' in from.view ? `edit:design:${from.view.design}` : undefined }),
    'solid.preview': async (p: { features: unknown }) => (await solids.derive(p.features)).derived,
    'solid.geometry': (p: { moduleId: string; featureOwners?: boolean }) => solids.geometry(p.moduleId, p.featureOwners === true),
    'solid.previewGeometry': (p: { features: unknown; featureOwners?: boolean }) => solids.geometryFeatures(p.features, p.featureOwners === true),
    'solid.topology': (p: { moduleId: string; hash?: string; featureOwners?: boolean }) => solids.topology(p.moduleId, p.hash, p.featureOwners === true),
    'solid.clearance': (p: { a: string; b: string; minimum_mm?: number }) => clearance.measure(p.a, p.b, p.minimum_mm),
    'solid.importStep': async (p: { assemblyId?: string }) => {
      if (!hooks.pickOpenFile) throw new Error('Importing files needs the desktop app.');
      const path = await hooks.pickOpenFile(undefined, 'step');
      return path ? solids.importStep(path, {}, 'ui', { place: true, assemblyId: p?.assemblyId }) : { cancelled: true };
    },
    'solid.export': async (p: { moduleId: string; format: 'step' | 'stl' | '3mf' }) => {
      if (!hooks.pickSaveFile) throw new Error('Exporting files needs the desktop app.');
      if (!['step', 'stl', '3mf'].includes(p.format)) throw new Error(`"${p.format}" is not a solid's format.`);
      const name = store.lookup(p.moduleId)?.name ?? 'part';
      const path = await hooks.pickSaveFile(`${name.replace(/[^\w\- ]+/g, '').trim() || 'part'}.${p.format}`, p.format);
      return path ? solids.export(p.moduleId, p.format, path) : { cancelled: true };
    },
    // Manufacturing drawings: the sheet to look at, and to save as a file ("outline" is the flat DXF a laser cuts by).
    'drawing.sheet': async (p: { moduleId: string }) => {
      const { sheet, data } = await drawings.drawing(p.moduleId);
      return { svg: sheetSvg(sheet), data };
    },
    // The drawing editor's (brief 211): the sheet as marks it can pick, the data, and what each view shows to snap to.
    'drawing.view': (p: { moduleId: string }) => drawings.drawing(p.moduleId),
    'drawing.export': async (p: { moduleId: string; format: DrawingFormat | 'outline' | 'outline-svg' }) => {
      if (!hooks.pickSaveFile) throw new Error('Exporting files needs the desktop app.');
      const name = (store.lookup(p.moduleId)?.name ?? 'part').replace(/[^\w\- ]+/g, '').trim() || 'part';
      const outline = p.format === 'outline' || p.format === 'outline-svg';
      const kind = p.format === 'outline' ? 'dxf' : p.format === 'outline-svg' ? 'svg' : p.format;
      const path = await hooks.pickSaveFile(`${name} ${outline ? 'outline' : 'drawing'}.${kind}`, kind);
      if (!path) return { cancelled: true };
      return outline ? drawings.outline(p.moduleId, path, kind as 'dxf' | 'svg') : drawings.export(p.moduleId, p.format as DrawingFormat, path);
    },
    // A circuit board's files for a board house, an assembler or another EDA program (brief 211).
    'board.files': async (p: { boardId?: string; format: BoardFileFormat }) => {
      if (!hooks.pickSaveFile) throw new Error('Exporting files needs the desktop app.');
      if (!BOARD_FILE_FORMATS.includes(p.format)) throw new Error(`"${p.format}" is not a board's format.`);
      const name = `${store.project.name} ${boardById(store.project, p.boardId).name}`.replace(/[^\w\- ]+/g, '').trim() || 'board';
      const ext = MAKE_FORMATS[p.format].ext;
      const path = await hooks.pickSaveFile(`${name}${ext}`, ext.endsWith('.xml') ? 'xml' : ext.endsWith('.d356') ? 'd356' : 'zip');
      return path ? boardFiles.write(p.boardId, p.format, path) : { cancelled: true };
    },
    // Firmware: started from the window, so no approval step — the click is the approval.
    'firmware.refresh': () => firmware.refresh(),
    'firmware.installToolchain': () => firmware.installToolchain(),
    'firmware.installCore': (p: { partId: string }) => firmware.installCoreFor(p.partId),
    'firmware.build': (p: { partId: string }) => firmware.build(p.partId),
    'firmware.upload': (p: { partId: string }) => firmware.upload(p.partId),
    'approval.answer': (p: { id: number; allow: boolean; remember?: boolean }) => approvals.answer(p.id, p.allow, p.remember),
  };

  /** Everything a window needs to draw the studio. Sent when a socket connects, and again whenever the window asks. */
  const greet = (ws: WebSocket) =>
    send(ws, { type: 'hello', info: { ...info, samples: samples.list() }, catalog: store.catalog, libraryErrors: store.libraryErrors, activity: store.activity, ui: store.ui, windows: windows.list, firmware: firmware.state, approvals: approvals.requests, diagnostics: diagnostics.state, libraries: libraries.state, libraryData: libraries.data, addons: addons.state, jobs: jobs.list, training: training.running, drc: drc.all, erc: erc.current, settings: settings.values, ...store.state });

  wss.on('connection', (ws: WebSocket, upgrade: IncomingMessage) => {
    const nativeSessions = new PnsUiSessions((id) => { nativeRouter.cancel(id); });
    ws.on('close', () => nativeSessions.close());
    // A window says what it shows in its address; one that says nothing is a main window.
    const client = { ws, view: parseView(new URL(upgrade.url ?? '/', 'http://127.0.0.1').searchParams.get('view')), send: (msg: ServerPush) => send(ws, msg) };
    greet(ws);
    windows.join(client);
    ws.on('close', () => { windows.leave(client); boardRobot.consider(); wires.forget(askerOf(ws)); });
    ws.on('message', async (data) => {
      let req: ClientRequest;
      try {
        req = JSON.parse(String(data));
      } catch {
        return;
      }
      // A window whose state was lost (its code was hot-swapped) asks for the greeting again instead of waiting forever.
      if (req.method === 'hello') {
        greet(ws);
        return send(ws, { type: 'reply', id: req.id, ok: true, result: null });
      }
      const fn = methods[req.method];
      try {
        if (!fn) throw new Error(`Unknown method "${req.method}"`);
        const result = await nativeSessions.run(req.method, req.params, () => fn(req.params, client));
        send(ws, { type: 'reply', id: req.id, ok: true, result: result ?? null });
      } catch (e) {
        send(ws, { type: 'reply', id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    });
    ws.on('error', () => undefined);
  });

  return {
    port,
    store,
    info,
    close: () =>
      new Promise<void>((resolve) => {
        drive.stop();
        nativeRouter.close();
        zones.close();
        drc.close();
        erc.close();
        kicad.close();
        language.close();
        serial.close();
        runs.close();
        deployments.close();
        store.flush();
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        http.close(() => resolve());
        http.closeAllConnections?.();
      }),
  };
}
