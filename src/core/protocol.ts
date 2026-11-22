import type { LiveRun } from './ai/training';
import type { BackgroundJob } from './jobs';
import type { PcbDrcResult } from './pcbDrc';
import type { SchematicErcResult } from './schematicErc';
import type { DriveFrame } from './drive';
import type { DiagnosticsState } from './diagnostics';
import type { AddonsState } from './addons';
import type { LibraryPackage, PackageInfo } from './library/packages';
import type { ProjectSummary } from './projectSummary';
import type { ActivityEntry, ModuleDef, Project, UiState, Workspace } from './types';
import type { CodeTarget, StudioWindow } from './windows';
import type { SlicerState } from './slicing';
import type { ToolpathSource } from './gcode/types';
import type { Workshop } from './workshop';
import type { SettingValues } from './settings';
import type { PythonEnvironmentState } from './pythonEnvironment';

/** Wire protocol between the UI (WebSocket client) and the studio server. */

export const DEFAULT_PORT = 7801;
export const UI_SOCKET_PATH = '/ui';
export const MCP_PATH = '/mcp';
export const MCP_COMPACT_PATH = `${MCP_PATH}/compact`;

/** Navigation from the Parts library to the Robot view that will handle it. */
export type RobotPartsAction = { filePath: string } & (
  | { kind: 'place'; moduleId: string; assemblyId?: string }
  | { kind: 'show'; ids: string[] }
);

export interface ToolInfo {
  name: string;
  description: string;
  write: boolean;
}

export interface ServerInfo {
  version: string;
  port: number;
  mcpUrl: string;
  mcpCompactUrl: string;
  dataDir: string;
  libraryDir: string;
  tools: ToolInfo[];
  /** The sample robots that can be opened: the packages of the samples folder. */
  samples: SampleInfo[];
  /** True when native features (file dialogs, screenshots) are available. */
  desktop: boolean;
}

/** A sample robot: a project package that is opened as a copy. */
export interface SampleInfo {
  /** The name of its folder. */
  id: string;
  name: string;
  description: string;
}

export interface ProjectState {
  project: Project;
  rev: number;
  canUndo: boolean;
  canRedo: boolean;
  /** How many changes each place can undo and redo (brief 191); a place with none is left out. */
  history: Record<string, { undo: number; redo: number }>;
  filePath: string;
}

export interface LibraryError {
  file: string;
  error: string;
}

/** A library package that is in effect, as the Libraries dialog lists it. */
export interface LibrarySummary extends PackageInfo {
  /** Ships with the app. */
  builtin: boolean;
  /** The index it was added from. */
  source?: string;
  /** What it holds, in a few words: "1,240 bearings". */
  holds: string;
}

/** A package a source offers: new, the one that is installed, a newer version of it, or one the app ships itself. */
export interface LibraryOffer extends PackageInfo {
  state: 'new' | 'installed' | 'update' | 'builtin';
}

/** A source of libraries the person added: the address of its index, and what it offered when it was last read. */
export interface LibrarySource {
  url: string;
  name?: string;
  /** Why it could not be read. */
  error?: string;
  /** Not read yet in this run of the app when absent. */
  offers?: LibraryOffer[];
}

export interface LibrariesState {
  installed: LibrarySummary[];
  sources: LibrarySource[];
  /** Added packages that were left out at start-up, and why. */
  problems: string[];
}

/** A project opened lately, as the Home page lists it. */
export interface RecentProject {
  path: string;
  /** When it was last opened in the studio. */
  openedAt: string;
  /** When its file last changed; null when the file is gone. */
  modifiedAt: string | null;
  /** The project open right now. */
  current: boolean;
  /** Readable, gone from where it was, or a file the studio cannot read. */
  state: 'ok' | 'missing' | 'unreadable';
  summary: ProjectSummary | null;
  /** A picture of the robot as it was last left (a data URL), when one was taken. */
  thumbnail: string | null;
}

// ───────────── firmware toolchain ─────────────

export interface ToolchainPort {
  address: string;
  label: string;
  protocol?: string;
  /** Board recognised on this port, when the toolchain can identify it. */
  board?: string;
  fqbn?: string;
}

export interface ToolchainStatus {
  /** True when a working arduino-cli was found. */
  available: boolean;
  path?: string;
  version?: string;
  /** True when it is the copy Robot Studio installed in its own data folder. */
  managed: boolean;
  /** The pinned release Robot Studio can install itself on this platform, if any. */
  installable: { version: string; sizeBytes: number; source: string } | null;
  /** Installed board platforms, e.g. arduino:avr. */
  cores: { id: string; version: string }[];
  ports: ToolchainPort[];
  error?: string;
}

export interface BuildDiagnostic {
  /** Path relative to the controller's sketch, e.g. "main.ino". */
  file: string;
  line: number;
  column?: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface BuildResult {
  ok: boolean;
  /** True when the compile step succeeded (an upload can still fail afterwards). */
  compiled: boolean;
  action: 'build' | 'upload';
  partId: string;
  fqbn: string;
  port?: string;
  diagnostics: BuildDiagnostic[];
  /** Bytes used / available, when the toolchain reports them. */
  size?: { flash: number; flashMax?: number; ram?: number; ramMax?: number };
  /** One-line outcome for humans and agents. */
  summary: string;
  log: string;
  durationMs: number;
  finishedAt: string;
}

export type JobKind = 'build' | 'upload' | 'install-cli' | 'install-core';

export interface JobInfo {
  id: number;
  kind: JobKind;
  partId?: string;
  label: string;
  startedAt: string;
}

/** The serial monitor of the Code place (src/server/serial). */
export interface SerialMonitorState {
  open: boolean;
  partId?: string;
  port?: string;
  baud?: number;
  /** Why it stopped, when it stopped by itself. */
  error?: string;
}

/**
 * The Run console (brief 126): the job it shows — a Python file run on this computer, a Linux
 * controller's files deployed over SSH, or a button of an extension (brief 133) — and how it ended.
 */
export interface RunState {
  kind: 'run' | 'deploy' | 'tool' | null;
  running: boolean;
  partId?: string;
  path?: string;
  /** A tool: the extension and the button of it that was pressed. */
  extension?: string;
  action?: string;
  /** What runs, in words: "python main.py", "Deploy U2 to pi@hexapod.local:~/hexapod". */
  label?: string;
  exitCode?: number | null;
  /** Why it could not start, or what went wrong, in a sentence. */
  error?: string;
  startedAt?: number;
}

/** What the server knows of the project's extensions that the project does not say: what is on disk, and what may run here. */
export interface ExtensionsState {
  /** The project's extensions folder on this computer. */
  folder: string;
  /** By extension id: what its files weigh, which of them are not there, and whether the person has allowed it to run. */
  items: Record<string, { bytes: number; missing: string[]; trusted: boolean }>;
  /** True when a file can be opened with the computer's own app for it (the desktop app). */
  canOpen: boolean;
}

/** The answer to the first press of a button of an extension: nothing has started, the person is asked first. */
export interface ExtensionConfirm {
  confirm: true;
  title: string;
  label: string;
  /** What the button does, in a sentence, and what it starts as a person would type it. */
  does: string;
  command: string;
  folder: string;
}

/** The Python interpreter runs use on this computer (a setting of the computer, not of the project). */
export interface PythonInterpreterInfo {
  path: string;
  version: string;
  source: 'py launcher' | 'PATH' | 'added';
  launcherDefault?: boolean;
}

export interface FirmwareState {
  toolchain: ToolchainStatus;
  /** The one toolchain job running right now, if any. */
  job: JobInfo | null;
  /** Latest build/upload outcome per controller. */
  results: Record<string, BuildResult>;
  /** Why the most recent job stopped, when it failed outright (cleared when the next job starts). */
  lastFailure?: { label: string; message: string };
}

/** Something an agent asked for that the user has to allow in the window. */
export interface ApprovalRequest {
  id: number;
  kind: 'upload' | 'install' | 'run' | 'deploy' | 'files' | 'library' | 'print' | 'addon' | 'git-push' | 'python-package' | 'model-download';
  title: string;
  detail: string;
}

export type ServerPush =
  | ({ type: 'hello'; info: ServerInfo; catalog: ModuleDef[]; libraryErrors: LibraryError[]; activity: ActivityEntry[]; ui: UiState; windows: StudioWindow[]; firmware: FirmwareState; approvals: ApprovalRequest[]; diagnostics: DiagnosticsState; libraries?: LibrariesState; libraryData?: LibraryPackage[]; addons?: AddonsState; jobs?: BackgroundJob[]; training?: LiveRun[]; drc?: PcbDrcResult[]; erc?: SchematicErcResult | null; settings?: SettingValues } & ProjectState)
  | ({ type: 'project'; origin: string } & ProjectState)
  | { type: 'project-versions' }
  | { type: 'firmware'; state: FirmwareState }
  | { type: 'diagnostics'; state: DiagnosticsState }
  /** The server's background work (brief 154): what runs, how far it is. Sent at most ten times a second. */
  | { type: 'jobs'; jobs: BackgroundJob[] }
  /** The training runs that run now, with how far each is (package AI4). At most four a second. */
  | { type: 'training'; running: LiveRun[] }
  /** A board's last design-rule check (brief 158); null when it no longer holds (another project). */
  | { type: 'drc'; boardId: string; result: PcbDrcResult | null }
  | { type: 'erc'; result: SchematicErcResult | null }
  /** The person's own settings, for all projects (brief 180); a project's own are in the project. */
  | { type: 'settings'; settings: SettingValues }
  | { type: 'python.environments'; state: PythonEnvironmentState }
  | { type: 'job-log'; jobId: number; text: string }
  | { type: 'approvals'; requests: ApprovalRequest[] }
  /** A one-off request to the 3D view, e.g. an agent asking to frame everything before a screenshot. */
  | { type: 'view'; action: 'fit' }
  | { type: 'view'; action: 'section-look'; target: string; index: number }
  | { type: 'catalog'; catalog: ModuleDef[]; libraryErrors: LibraryError[] }
  /** The library packages changed: what is installed and offered, and the added packages themselves — a window makes their parts as the server does (brief 148). */
  | { type: 'libraries'; libraries: LibrariesState; data: LibraryPackage[] }
  | { type: 'addons'; addons: AddonsState }
  /** The machines of this computer's workshop changed (brief 174). */
  | { type: 'workshop'; workshop: Workshop }
  /** The slicer changed: it was installed, or a part was sliced (brief 174). */
  | { type: 'slicer'; slicer: SlicerState }
  | { type: 'activity'; entry: ActivityEntry }
  /** `from: 'window'` is what another window reported: windows share it all but the place each one shows. */
  | { type: 'ui'; ui: UiState; from?: 'window' }
  /** The places and files that are in a window of their own (brief 115). */
  | { type: 'windows'; windows: StudioWindow[] }
  /** To the window a place lives in: show this, with the requested target if any. */
  | { type: 'goto'; workspace: Workspace; code?: CodeTarget; robot?: RobotPartsAction }
  /** To a window of its own: close. */
  | { type: 'close' }
  /** To the window the Build place lives in: open the simulation of this G-code (brief 211), as an agent asked. */
  | { type: 'toolpath'; source: ToolpathSource }
  /** The robot in the physics engine, many times a second while a window drives it; null when the drive has ended. */
  | { type: 'sim'; frame: DriveFrame | null; reason?: string }
  /** The serial monitor of the Code place: open on which port, or why it stopped. */
  | { type: 'serial'; state: SerialMonitorState }
  /** What a board printed while the serial monitor is open. */
  | { type: 'serial-data'; text: string }
  /** The Run console: a Python run or a deploy, started, running, ended. */
  | { type: 'run'; state: RunState }
  /** What the running job printed. */
  | { type: 'run-output'; text: string }
  | { type: 'reply'; id: number; ok: true; result: unknown }
  | { type: 'reply'; id: number; ok: false; error: string };

export interface ClientRequest {
  id: number;
  method: string;
  params?: unknown;
}
