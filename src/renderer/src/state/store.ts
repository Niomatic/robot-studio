import { useMemo } from 'react';
import { create } from 'zustand';
import type { Command } from '@core/commands';
import { makeLookup } from '@core/project';
import { schematicNavigation } from '@core/schematicView';
import { placeScope, type HistoryScope } from '@core/history';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import { boardOfPart } from '@core/boards';
import { partIdsInside } from '@core/assembly';
import { groupOf } from '@core/groups';
import { DEFAULT_PCB_VIEW, pcbViewState, type PcbViewSettings } from '@core/pcbView';
import { electricalRole, type SchematicList, type SchematicSection } from '@core/electricalRole';
import { DEFAULT_ROBOT_VIEW, robotView, type RobotView } from '@core/robotView';
import type { DiagnosticsState } from '@core/diagnostics';
import type { BackgroundJob } from '@core/jobs';
import type { PcbDrcResult } from '@core/pcbDrc';
import type { SchematicErcResult } from '@core/schematicErc';
import type { DriveFrame } from '@core/drive';
import { NO_ADDONS, addonLinks, addonSlicers, addonTrainers, type AddonsState } from '@core/addons';
import { setAddonTrainers, type LiveRun } from '@core/ai/training';
import { setAddonSlicers } from '@core/slicing';
import { setAddonLinks } from '@core/printerLink';
import { setAddedLibraries } from '@core/library/packages';
import type { SettingSection, SettingValues } from '@core/settings';
import type { PythonEnvironmentState } from '@core/pythonEnvironment';
import { shared } from '@core/share';
import type { ApprovalRequest, FirmwareState, LibrariesState, LibraryError, RobotPartsAction, RunState, SerialMonitorState, ServerInfo } from '@core/protocol';
import type { ActivityEntry, GroupView, Issue, ModuleDef, ModuleLookup, PartGroup, Project, Theme, UiState, Vec3, Workspace } from '@core/types';
import type { SectionView } from '@core/view/section';
import { isDesign, isEditor, placeOf, showsPlace, viewKey, type CodeTarget, type StudioWindow, type WindowView } from '@core/windows';
import type { SlicerState } from '@core/slicing';
import type { ToolpathSource } from '@core/gcode';
import type { MachineKind, Workshop } from '@core/workshop';
import { client } from '@/state/api';
import { openPopup } from '@/state/popups';

/** Where the Workshop dialog opens: on a machine and one of its tabs, or on adding a machine of a kind. */
export type WorkshopOpen = { machine?: string; tab?: 'calibration' | 'materials' | 'slicer'; adding?: MachineKind };

export type TransformMode = 'translate' | 'rotate';
/** What the drawer under the workspace shows; null = closed. */
export type DrawerTab = 'problems' | 'activity' | 'bom';
/** The tabs of the Details panel (brief 129); a thing has those that say something about it. */
export type DetailsTab = 'overview' | 'design' | 'making' | 'specs' | 'wiring' | 'program' | 'placement';
/** What the Add dialog is adding: a part from the catalogue, a sub-assembly, a part still to be designed, or a control. */
export type AddKind = 'part' | 'assembly' | 'design' | 'board' | 'control';
/** A page of the Settings place (brief 180): the places with settings, then what the studio connects to. */
export type SettingsPage = SettingSection | 'workshop' | 'agents' | 'environments' | 'tools' | 'libraries' | 'addons';

export interface Toast {
  id: number;
  kind: 'error' | 'info' | 'agent';
  text: string;
}

interface AppState {
  connected: boolean;
  info: ServerInfo | null;
  project: Project | null;
  revision: number;
  canUndo: boolean;
  canRedo: boolean;
  /** How many changes each place can undo and redo (brief 191). */
  history: Record<string, { undo: number; redo: number }>;
  filePath: string;
  catalog: ModuleDef[];
  libraryErrors: LibraryError[];
  activity: ActivityEntry[];
  /** Firmware toolchain, running job and latest build results. */
  firmware: FirmwareState | null;
  /** Live output of the toolchain job that is running (or ran last). */
  jobLog: { jobId: number; text: string };
  /** Things an agent asked for that are waiting for the user's answer. */
  approvals: ApprovalRequest[];
  /** Design issues and their log, kept current by the server. */
  diagnostics: DiagnosticsState | null;
  /** The server's background work, as it last told it (brief 154). */
  jobs: BackgroundJob[];
  /** The training runs that run now, with how far each is (package AI4). */
  training: LiveRun[];
  /** Each board's last design-rule check, as the server keeps it (brief 158). */
  drc: Record<string, PcbDrcResult>;
  /** KiCad's electrical rule check of the schematic, as the server keeps it (brief 166). */
  erc: SchematicErcResult | null;

  workspace: Workspace;
  projectTab: 'explorer' | 'git';
  /** The places and source files that are in a window of their own (brief 115); the server keeps the list. */
  windows: StudioWindow[];
  pcbView: PcbViewSettings;
  boardId: string | null;
  schematicSection: SchematicSection;
  schematicSheetId: string | null;
  schematicAssemblyId: string | null;
  /** A list page in place of a drawing: a group's members, or a board's sheets. */
  schematicList: SchematicList | null;
  /** The Home page is shown in place of the place (brief 102); going to any place closes it. */
  home: boolean;
  /** The Settings place is shown in place of the place, on this page (brief 180); null = closed. Going to any place closes it. */
  settingsPage: SettingsPage | null;
  /** The person's own settings, for every project, as the server keeps them (brief 180); a project's own are in the project. */
  settings: SettingValues;
  pythonEnvironments: PythonEnvironmentState | null;
  /** Dark or light window. The server remembers it, so it survives a restart and an agent can set it. */
  theme: Theme;
  /** The Details panel of what is selected is open (brief 129). It is asked for — a click never opens it — follows the selection, and closes with it. */
  details: boolean;
  /** The tab of the Details panel looked at last: kept from one thing to the next where that one has it. */
  detailsTab: DetailsTab;
  /** A part to show on its schematic page with a ring round it (brief 173): set by "See it on the schematic", taken by the sheet that draws it. */
  schematicReveal: string | null;
  /** A part to show on its PCB with a ring round it: set by "See it on the PCB", taken by the board that draws it. */
  pcbReveal: string | null;
  /** A part to show in the robot, framed and called out: set by "See it in the robot", taken by the 3D view. */
  robotReveal: string | null;
  robotFromParts: RobotPartsAction | null;
  /** How each standard group is drawn in 3D; a group not named here is shown. The server keeps it, so an agent can set it too. */
  groupView: Partial<Record<PartGroup, GroupView>>;
  /** How the robot is drawn in 3D: projection and display style (brief 135). The server keeps it, like the theme. */
  robotView: RobotView;
  sectionViews: Record<string, SectionView>;
  sectionLook: { target: string; index: number; sequence: number } | null;
  selection: string[];
  selectedNet: string | null;
  /** Sub-assembly selected as a whole (instead of individual parts). */
  selectedAssembly: string | null;
  /** Sub-assembly the views are drilled into; null = the whole robot. */
  focusAssembly: string | null;
  transformMode: TransformMode;
  snap: boolean;
  /** Joint values being tried on a slider (by mate id): drawn at once, stored only when let go. */
  jointPreview: Record<string, number> | null;
  /** The 3D view picks faces: a click on a solid part picks the face under the cursor. */
  pickMode: boolean;
  /** The face that was picked: which part, and its index among the faces of that part's solid. */
  pickedFace: { partId: string; face: number; hash?: string } | null;
  /** The 3D view is showing a moment of a motion, not the pose the robot stands in: nothing can be dragged. */
  motionShown: boolean;
  /** The motion an agent (or this window) asked to be played; the Motion place follows it. */
  playingMotion: string | null;
  /** Parts changed by the most recent agent command — flashed in the views. */
  agentTouched: { ids: string[]; at: number };
  toasts: Toast[];
  mcpDialog: boolean;
  /** The library packages in effect and what the sources offer (brief 148); null until the server said. */
  libraries: LibrariesState | null;
  /** Counts up when the library packages change: what was searched or made from them is stale. */
  libraryRev: number;
  /** The add-ons of this computer and what is offered (brief 200); null until the server said. */
  addons: AddonsState | null;
  librariesDialog: boolean;
  /** The machines of this computer's workshop (brief 174); null until this window asked for them. */
  workshop: Workshop | null;
  /** The Workshop dialog: closed, or open — on one machine when it is named. */
  /** The Workshop dialog: open on a machine and one of its tabs, or on adding a machine of a kind. */
  workshopDialog: WorkshopOpen | null;
  /** The slicer of this computer and the parts sliced since the app started (brief 174); null until this window asked. */
  slicer: SlicerState | null;
  /** The simulation of a G-code program (brief 211): the file shown, and whether it starts playing; null = closed. */
  toolpath: { source: ToolpathSource; play?: boolean } | null;
  drawer: DrawerTab | null;
  /** The Add dialog is open on this kind of thing; null = closed. */
  addDialog: AddKind | null;
  /** A library somebody asked the Add dialog to open (brief 149): the dialog takes it and clears it; null = nothing asked. */
  addLibrary: string | null;
  /** The robot as the physics engine has it right now, while Controls drives it with physics on; null otherwise. */
  simFrame: DriveFrame | null;
  /** How many times the server ended a physics drive by itself (the design changed, the engine failed). */
  simEnded: number;
  /**
   * The robot held by the mouse under physics (brief 198): the part, the point in the part's own frame (mm) and where the
   * band's other end is (mm, the engine's world). Null while nothing is held.
   */
  simGrab: { part: string; local: Vec3; target: Vec3 } | null;
  /** The AI model (a policy) that drives the robot in control mode instead of the linked keys; null = the keys do. This window's own. */
  pilot: string | null;
  /** A line of a controller's file the Code place is asked to open (a flow step's code); it takes it and clears it. */
  codeTarget: CodeTarget | null;
  /** Who made the project the window shows now: 'mcp' (an agent), 'ui' (this window), 'load'. The Code place marks lines by it. */
  projectOrigin: string;
  /** The serial monitor of the Code place, and what came in while it was open (capped). */
  serial: SerialMonitorState | null;
  serialText: string;
  /** The Run console of the Code place (a Python run or a deploy) and what it printed (capped). */
  run: RunState | null;
  runText: string;

  /** Goes to a place — in whichever window it lives: one that is out comes forward instead. */
  setWorkspace(w: Workspace): void;
  /** Takes a place or a source file out into a window of its own; `at` is the point of the screen it was dropped on. */
  openWindow(view: WindowView, at?: { x: number; y: number }): void;
  setBoardId(id: string | null): void;
  /** Goes to the PCB place on one board: where a circuit board of the robot is edited (brief 181). */
  openPcb(boardId: string): void;
  /** Goes to the Schematic place on one board: its page, or the list of its pages when it has several (brief 189). */
  openSchematic(boardId: string): void;
  setSchematicView(view: { section: SchematicSection; boardId?: string | null; sheetId?: string | null; assemblyId?: string | null; list?: SchematicList | null }): void;
  setHome(open: boolean): void;
  /** Opens the Settings place on a page (its last page, else General, when none is named); null closes it. */
  openSettings(page?: SettingsPage | null): void;
  setTheme(theme: Theme): void;
  setPcbView(patch: Partial<PcbViewSettings>): void;
  /** Opens or closes the Details panel of what is selected, on a tab when one is named. */
  setDetails(open: boolean, tab?: DetailsTab): void;
  /** Opens the part's own schematic page, selects it there and rings it (brief 173). */
  revealOnSchematic(partId: string): void;
  /** Opens the PCB place on the part's board, selects it there and rings it. */
  revealOnPcb(partId: string): void;
  /** Opens the robot in 3D with the part selected, framed and called out: its group shown, a sub-assembly left that does not hold it. */
  revealInRobot(partId: string): void;
  setGroupView(group: PartGroup, view: GroupView): void;
  setRobotView(patch: Partial<RobotView>): void;
  setSectionView(target: string, next: SectionView): void;
  clearSectionLook(sequence: number): void;
  select(ids: string[], additive?: boolean): void;
  selectNet(id: string | null): void;
  selectAssembly(id: string | null): void;
  setFocusAssembly(id: string | null): void;
  setJointPreview(values: Record<string, number> | null): void;
  setMotionShown(shown: boolean): void;
  togglePickMode(): void;
  setPickedFace(picked: { partId: string; face: number; hash?: string } | null): void;
  setPlayingMotion(id: string | null): void;
  setTransformMode(m: TransformMode): void;
  toggleSnap(): void;
  toast(kind: Toast['kind'], text: string): void;
  dismissToast(id: number): void;
  setMcpDialog(open: boolean): void;
  setLibrariesDialog(open: boolean): void;
  setWorkshopDialog(open: WorkshopOpen | null): void;
  setToolpath(open: { source: ToolpathSource; play?: boolean } | null): void;
  setDrawer(tab: DrawerTab | null): void;
  setAddDialog(kind: AddKind | null): void;
  /** Opens the Add dialog on one library, to look through its parts. */
  openLibrary(id: string): void;
  /** Goes to the Code place at this line; null once the place has taken it. */
  openCode(target: CodeTarget | null): void;
}

let toastSeq = 0;

/**
 * A window that edits one sub-assembly or part by itself (brief 175) is a piece of the Robot place with a view of
 * its own: which sub-assembly it is opened on inside its piece is its own business, not shared with the other windows.
 */
const ownFocus = isEditor(client.view);

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The page of the Settings place shown last: it opens there again. */
let lastSettingsPage: SettingsPage = 'general';
/** Whether this page has had its first greeting: what happens only when the app starts happens then. */
let greeted = false;
let sectionLookSequence = 0;
const sectionEdits = new Map<string, { next: SectionView; previous: SectionView | undefined }>();

export const useApp = create<AppState>((set, get) => ({
  connected: false,
  info: null,
  project: null,
  revision: 0,
  canUndo: false,
  canRedo: false,
  history: {},
  filePath: '',
  catalog: [],
  libraryErrors: [],
  activity: [],
  firmware: null,
  jobLog: { jobId: 0, text: '' },
  approvals: [],
  diagnostics: null,
  jobs: [],
  training: [],
  drc: {},
  erc: null,

  // A window of its own shows one place for as long as it lives; a file's window is a piece of the Code place, an editor's of the Robot place.
  workspace: client.view ? ('place' in client.view ? client.view.place : isEditor(client.view) ? 'assembly' : isDesign(client.view) ? 'mechanical' : 'drawing' in client.view || 'board' in client.view ? 'build' : 'sourceControl' in client.view ? 'project' : 'code') : 'assembly',
  projectTab: 'explorer',
  windows: [],
  pcbView: { ...DEFAULT_PCB_VIEW, hiddenLayers: [] },
  boardId: null,
  schematicSection: 'overview',
  schematicSheetId: null,
  schematicAssemblyId: null,
  schematicList: null,
  home: false,
  settingsPage: null,
  settings: {},
  pythonEnvironments: null,
  theme: 'dark',
  details: false,
  detailsTab: 'overview',
  schematicReveal: null,
  pcbReveal: null,
  robotReveal: null,
  robotFromParts: null,
  groupView: {},
  robotView: DEFAULT_ROBOT_VIEW,
  sectionViews: {},
  sectionLook: null,
  selection: [],
  selectedNet: null,
  selectedAssembly: null,
  // The window of one sub-assembly is opened on it: what is added there goes into it.
  focusAssembly: client.view && 'assembly' in client.view ? client.view.assembly : null,
  jointPreview: null,
  motionShown: false,
  pickMode: false,
  pickedFace: null,
  playingMotion: null,
  transformMode: 'translate',
  snap: true,
  agentTouched: { ids: [], at: 0 },
  toasts: [],
  mcpDialog: false,
  libraries: null,
  libraryRev: 0,
  addons: null,
  librariesDialog: false,
  workshop: null,
  workshopDialog: null,
  slicer: null,
  toolpath: null,
  drawer: null,
  addDialog: null,
  addLibrary: null,
  codeTarget: null,
  projectOrigin: 'load',
  serial: null,
  serialText: '',
  run: null,
  runText: '',
  simFrame: null,
  simEnded: 0,
  simGrab: null,
  pilot: null,

  openCode(target) {
    // The Code place may be in another window: the line is asked for there.
    if (target && !showsPlace(client.view, get().windows, 'code')) return void client.call('window.show', { workspace: 'code', code: target }).catch(() => undefined);
    set({ codeTarget: target });
    if (target) get().setWorkspace('code');
  },
  setWorkspace(w) {
    // A place is shown where it lives (brief 115): asked for from another window, that one is told and comes forward.
    if (!showsPlace(client.view, get().windows, w)) {
      void client.call('window.show', { workspace: w }).catch(() => undefined);
      // In a browser there is no shell to bring a window forward: the page raises the one it opened.
      if (!client.view && !get().info?.desktop) openPopup(viewKey({ place: placeOf(w) }));
      return;
    }
    if (get().home || get().settingsPage) set({ home: false, settingsPage: null });
    if (get().workspace === w) return;
    set({ workspace: w });
    // The server keeps the place of the main window; a window of its own only changes mode (Robot ↔ control mode).
    if (!client.view) void client.call('ui.update', { workspace: w }).catch(() => undefined);
  },
  openWindow(view, at) {
    // The desktop app makes the window — under the cursor when it was dragged out; a browser opens one of its own.
    if (get().info?.desktop) void client.call('window.open', { view: viewKey(view), atCursor: !!at }).catch((e) => get().toast('error', (e as Error).message));
    else openPopup(viewKey(view), at);
  },
  setBoardId(boardId) {
    const project = get().project;
    if (!project) return;
    const navigation = schematicNavigation(project, get(), { boardId });
    set({ ...navigation, pcbView: pcbViewState(project, get().pcbView, undefined, navigation.boardId ?? undefined), selectedNet: null });
    void client.call('ui.update', navigation).catch(() => undefined);
  },
  openPcb(boardId) {
    get().setBoardId(boardId);
    get().setWorkspace('pcb');
  },
  openSchematic(boardId) {
    const project = get().project;
    if (!project) return;
    const pages = boardSheets(project, boardId).length;
    get().setSchematicView({ section: 'boards', boardId, sheetId: null, assemblyId: null, list: pages > 1 ? 'board' : null });
    get().setWorkspace('schematic');
  },
  setSchematicView(view) {
    const project = get().project;
    if (!project) return;
    const patch = { schematicSection: view.section, ...(view.boardId !== undefined ? { boardId: view.boardId } : {}), ...(view.sheetId !== undefined ? { schematicSheetId: view.sheetId } : {}), ...(view.assemblyId !== undefined ? { schematicAssemblyId: view.assemblyId } : {}), ...(view.list !== undefined ? { schematicList: view.list } : {}) };
    const navigation = schematicNavigation(project, get(), patch);
    set({ ...navigation, selectedNet: null });
    void client.call('ui.update', navigation).catch(() => undefined);
  },
  setHome(open) {
    set({ home: open, ...(open ? { settingsPage: null } : {}) });
  },
  openSettings(page) {
    if (page === null) return void set({ settingsPage: null });
    lastSettingsPage = page ?? lastSettingsPage;
    set({ settingsPage: lastSettingsPage, home: false });
  },
  setTheme(theme) {
    if (get().theme === theme) return;
    set({ theme });
    void client.call('ui.update', { theme }).catch(() => undefined);
  },
  setPcbView(patch) {
    const project = get().project;
    if (!project) return;
    try {
      const pcbView = pcbViewState(project, get().pcbView, patch, get().boardId ?? undefined);
      set({ pcbView });
      void client.call('ui.update', { pcbView: patch }).catch((error) => get().toast('error', (error as Error).message));
    } catch (error) { get().toast('error', (error as Error).message); }
  },
  revealOnSchematic(partId) {
    const project = get().project;
    if (!project) return;
    const page = schematicSheetOfPart(project, partId);
    const part = project.parts.find((item) => item.id === partId), role = part ? electricalRole(lookupNow(get())(part.moduleId)) : null;
    const device = role === 'actuator' ? 'actuators' : role === 'battery' ? 'batteries' : role === 'module' ? 'modules' : null;
    // A part on a page opens its page; an actuator, a battery or a module on no board the device view it is drawn in.
    if (page) get().setSchematicView({ section: 'boards', boardId: page.boardId, sheetId: page.sheetId, assemblyId: null, list: null });
    else if (device) get().setSchematicView({ section: device, assemblyId: null, list: null });
    get().select([partId]);
    set({ schematicReveal: partId });
    get().setWorkspace('schematic');
  },
  revealOnPcb(partId) {
    const project = get().project, boardId = project && boardOfPart(project, partId);
    if (!boardId) return;
    get().select([partId]);
    set({ pcbReveal: partId });
    get().openPcb(boardId);
  },
  revealInRobot(partId) {
    const project = get().project, part = project?.parts.find((item) => item.id === partId);
    if (!project || !part) return;
    const def = lookupNow(get())(part.moduleId), group = def ? groupOf(part, def) : null;
    if (group && get().groupView[group] === 'hidden') get().setGroupView(group, 'shown');
    const opened = get().focusAssembly, inside = opened ? partIdsInside(project, opened) : null;
    if (inside && !inside.has(partId)) get().setFocusAssembly(null);
    get().select([partId]);
    // The view is the robot's: its callout says what the part is, and leads to its details.
    set({ robotReveal: partId, details: false });
    get().setWorkspace('assembly');
  },
  setDetails(open, tab) {
    set({ details: open, ...(tab ? { detailsTab: tab } : {}) });
  },
  setGroupView(group, view) {
    set({ groupView: { ...get().groupView, [group]: view } });
    void client.call('ui.update', { groups: { [group]: view } }).catch(() => undefined);
  },
  setRobotView(patch) {
    const next = robotView(get().robotView, patch);
    if (next === get().robotView) return;
    set({ robotView: next });
    void client.call('ui.update', { robotView: patch }).catch(() => undefined);
  },
  setSectionView(target, next) {
    const { project, filePath, sectionViews } = get();
    if (sameJson(sectionViews[target], next)) return;
    const pending = sectionEdits.get(target);
    const edit = { next, previous: pending ? pending.previous : sectionViews[target] };
    sectionEdits.set(target, edit);
    set({ sectionViews: { ...sectionViews, [target]: next } });
    const settle = (confirmed?: SectionView) => {
      const latest = sectionEdits.get(target);
      if (!latest || get().filePath !== filePath || get().project?.id !== project?.id) return;
      if (latest !== edit) {
        if (confirmed) latest.previous = confirmed;
        return;
      }
      sectionEdits.delete(target);
      const adjusted = { ...get().sectionViews };
      const value = confirmed ?? edit.previous;
      if (value) adjusted[target] = value; else delete adjusted[target];
      set((s) => ({ sectionViews: shared(s.sectionViews, adjusted) }));
    };
    void client.call<UiState>('ui.update', { sectionViews: { [target]: next }, sectionProjectId: project?.id })
      .then((ui) => settle(ui.sectionViews?.[target]))
      .catch((error: Error) => { settle(); get().toast('error', error.message); });
  },
  clearSectionLook(sequence) {
    if (get().sectionLook?.sequence === sequence) set({ sectionLook: null });
  },
  select(ids, additive = false) {
    const cur = get().selection;
    let next = ids;
    if (additive) {
      next = [...cur];
      for (const id of ids) {
        const i = next.indexOf(id);
        if (i >= 0) next.splice(i, 1);
        else next.push(id);
      }
    }
    if (next.length === cur.length && next.every((id, i) => id === cur[i])) {
      if (next.length) set({ selectedNet: null, selectedAssembly: null });
      return;
    }
    set({ selection: next, selectedNet: null, ...(next.length ? { selectedAssembly: null } : {}) });
    void client.call('ui.update', { selection: next }).catch(() => undefined);
  },
  selectNet(id) {
    if (id && get().selection.length) get().select([]);
    set({ selectedNet: id, ...(id ? { selectedAssembly: null } : {}) });
  },
  selectAssembly(id) {
    if (id && get().selection.length) get().select([]);
    set({ selectedAssembly: id, ...(id ? { selectedNet: null } : {}) });
  },
  setFocusAssembly(id) {
    // In the window of one sub-assembly, "the whole" is that sub-assembly.
    if (id === null && client.view && 'assembly' in client.view) id = client.view.assembly;
    if (get().focusAssembly === id) return;
    set({ focusAssembly: id });
    if (!ownFocus) void client.call('ui.update', { focus: id }).catch(() => undefined);
  },
  togglePickMode() {
    set({ pickMode: !get().pickMode, pickedFace: null });
  },
  setPickedFace(picked) {
    set({ pickedFace: picked });
  },
  setMotionShown(shown) {
    if (get().motionShown !== shown) set({ motionShown: shown });
  },
  setPlayingMotion(id) {
    if (get().playingMotion === id) return;
    set({ playingMotion: id });
    void client.call('ui.update', { playing: id }).catch(() => undefined);
  },
  setJointPreview(values) {
    set({ jointPreview: values });
  },
  setTransformMode(m) {
    set({ transformMode: m });
  },
  toggleSnap() {
    set({ snap: !get().snap });
  },
  toast(kind, text) {
    const id = ++toastSeq;
    set({ toasts: [...get().toasts.slice(-3), { id, kind, text }] });
    window.setTimeout(() => get().dismissToast(id), kind === 'error' ? 7000 : 3500);
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
  setMcpDialog(open) {
    set({ mcpDialog: open });
  },
  setLibrariesDialog(open) {
    set({ librariesDialog: open });
  },
  setWorkshopDialog(open) {
    set({ workshopDialog: open });
  },
  setToolpath(open) {
    set({ toolpath: open });
  },
  setDrawer(tab) {
    set({ drawer: tab });
  },
  setAddDialog(kind) {
    set({ addDialog: kind, addLibrary: null });
  },
  openLibrary(id) {
    set({ addDialog: 'part', addLibrary: id, librariesDialog: false });
  },
}));

/**
 * The project as the server sent it, told with the objects the window already has wherever nothing changed
 * (core/share.ts): a part that did not move is the same object, so its drawing is not made again, and the
 * modules keep their geometry caches.
 */
const adopt = (prev: Project | null, next: Project): Project => (prev && prev.id === next.id ? shared(prev, next) : next);

/** Part ids whose data differs between two project snapshots: a part that is the same object did not change. */
function changedParts(prev: Project | null, next: Project): string[] {
  if (!prev) return [];
  const old = new Set(prev.parts);
  return next.parts.filter((p) => !old.has(p)).map((p) => p.id);
}

client.onStatus((connected) => useApp.setState({ connected, ...(!connected ? { pythonEnvironments: null } : {}) }));

// The style sheet follows the theme through one attribute on the page.
useApp.subscribe((s) => {
  if (document.documentElement.dataset.theme !== s.theme) document.documentElement.dataset.theme = s.theme;
});
document.documentElement.dataset.theme = useApp.getState().theme;

// Placement belongs to the active Robot view and is never restored after leaving it.
useApp.subscribe((s) => {
  if (s.robotFromParts && (s.workspace !== 'assembly' || s.home || s.settingsPage || !s.connected)) useApp.setState({ robotFromParts: null });
});

// The Details panel closes with the selection, wherever that was cleared: the next click opens nothing (brief 129).
// Looked at a moment later: going from a part to a sub-assembly or a connection clears the one before it sets the other.
const nothingPicked = (s: AppState) => !s.selection.length && !s.selectedAssembly && !s.selectedNet;
useApp.subscribe((s) => {
  if (!s.details || !nothingPicked(s)) return;
  queueMicrotask(() => {
    const now = useApp.getState();
    if (now.details && nothingPicked(now)) useApp.setState({ details: false });
  });
});

// The server greets a socket once, when it connects, with everything the window shows.
// A store that comes to life after that — this module hot-swapped in development — would
// sit on "Connecting…" for ever, so it asks for the greeting again; and a change to this
// file reloads the page, so no component keeps talking to the store it replaced.
if (client.isOpen) void client.call('hello').catch(() => undefined);
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());

client.onPush((msg) => {
  const s = useApp.getState();
  switch (msg.type) {
    case 'hello':
      sectionEdits.clear();
      // The packages a person added make their parts here as they do on the server; a server from before libraries says none.
      setAddedLibraries(msg.libraryData ?? []);
      // The kinds of printer link the added add-ons bring are in effect here as they are on the server.
      setAddonLinks(addonLinks(msg.addons ?? NO_ADDONS));
      setAddonSlicers(addonSlicers(msg.addons ?? NO_ADDONS));
      setAddonTrainers(addonTrainers(msg.addons ?? NO_ADDONS));
      useApp.setState({
        addons: msg.addons ?? null,
        libraries: msg.libraries ?? null,
        libraryRev: s.libraryRev + 1,
        info: msg.info,
        project: adopt(s.project, msg.project),
        revision: msg.rev,
        canUndo: msg.canUndo,
        canRedo: msg.canRedo,
        history: msg.history ?? {},
        filePath: msg.filePath,
        projectOrigin: 'load',
        robotFromParts: null,
        catalog: msg.catalog,
        libraryErrors: msg.libraryErrors,
        activity: msg.activity,
        firmware: msg.firmware,
        approvals: msg.approvals,
        diagnostics: msg.diagnostics,
        // A server from before brief 154 says nothing of its jobs.
        jobs: msg.jobs ?? [],
        training: msg.training ?? [],
        drc: Object.fromEntries((msg.drc ?? []).map((result) => [result.boardId, result])),
        erc: msg.erc ?? null,
        // A server from before brief 180 keeps no settings: every one follows its default.
        settings: msg.settings ?? {},
        // The main window opens on Home when the person's settings say so — once, when the page loads, not when it reconnects.
        ...(!greeted && !client.view && msg.settings?.['general.start'] === 'home' ? { home: true } : {}),
        theme: msg.ui.theme,
        pcbView: pcbViewState(msg.project, msg.ui.pcbView, undefined, msg.ui.boardId ?? undefined),
        groupView: msg.ui.groups ?? {},
        // A server from before this says nothing of it: the view it always drew.
        robotView: robotView(DEFAULT_ROBOT_VIEW, msg.ui.robotView),
        sectionViews: msg.ui.sectionViews ?? {},
        sectionLook: null,
        ...schematicNavigation(msg.project, msg.ui),
        // A server from before windows says nothing of them (in development the page can be newer than its server for a moment).
        windows: msg.windows ?? [],
        // MCP may navigate while this client is disconnected; the server owns shared UI state. A window of its own keeps its place.
        workspace: client.view ? s.workspace : msg.ui.workspace,
        selection: msg.ui.selection.filter((id) => msg.project.parts.some((part) => part.id === id)),
        focusAssembly: ownFocus ? s.focusAssembly : msg.ui.focus,
        playingMotion: msg.ui.playing,
      });
      greeted = true;
      break;
    case 'project': {
      const project = adopt(s.project, msg.project);
      const switched = s.filePath !== msg.filePath || s.project?.id !== project.id;
      if (switched) sectionEdits.clear();
      const ids = new Set(project.parts.map((p) => p.id));
      const navigation = schematicNavigation(project, s.project?.id === project.id ? s : {});
      const touched = msg.origin === 'mcp' ? changedParts(s.project, project) : [];
      // Only what changed is set: a selection that still stands keeps its list, so nothing that reads it is drawn again.
      const selection = s.selection.every((id) => ids.has(id)) ? s.selection : s.selection.filter((id) => ids.has(id));
      useApp.setState({
        project,
        revision: msg.rev,
        canUndo: msg.canUndo,
        canRedo: msg.canRedo,
        history: msg.history ?? {},
        filePath: msg.filePath,
        projectOrigin: msg.origin,
        ...(switched ? { robotFromParts: null, sectionViews: {}, sectionLook: null } : {}),
        selection,
        ...navigation,
        pcbView: pcbViewState(project, s.pcbView, undefined, navigation.boardId ?? undefined),
        selectedNet: s.selectedNet && project.nets.some((n) => n.id === s.selectedNet) ? s.selectedNet : null,
        selectedAssembly: project.assemblies.some((a) => a.id === s.selectedAssembly) ? s.selectedAssembly : null,
        focusAssembly: project.assemblies.some((a) => a.id === s.focusAssembly) ? s.focusAssembly : null,
        ...(touched.length ? { agentTouched: { ids: touched, at: Date.now() } } : {}),
      });
      break;
    }
    case 'catalog':
      useApp.setState({ catalog: msg.catalog, libraryErrors: msg.libraryErrors });
      break;
    case 'addons':
      setAddonLinks(addonLinks(msg.addons));
      setAddonSlicers(addonSlicers(msg.addons));
      setAddonTrainers(addonTrainers(msg.addons));
      useApp.setState({ addons: msg.addons });
      break;
    case 'libraries':
      setAddedLibraries(msg.data);
      useApp.setState({ libraries: msg.libraries, libraryRev: s.libraryRev + 1 });
      break;
    case 'workshop':
      useApp.setState({ workshop: msg.workshop });
      break;
    case 'slicer':
      useApp.setState({ slicer: msg.slicer });
      break;
    case 'activity':
      useApp.setState({ activity: [...s.activity.slice(-299), msg.entry] });
      break;
    case 'ui': {
      // What an agent sets goes to every window. What another window reports is shared too — the selection, the sheet,
      // the theme — all but the place: each window keeps its own (brief 115).
      const otherWindow = msg.from === 'window';
      const navigation = s.project ? schematicNavigation(s.project, msg.ui) : null;
      const sameSelection = sameJson(s.selection, msg.ui.selection);
      const sameSheet = !!navigation && (Object.keys(navigation) as (keyof typeof navigation)[]).every((k) => navigation[k] === s[k]);
      const sectionViews = { ...msg.ui.sectionViews };
      for (const [target, edit] of sectionEdits) {
        edit.previous = sectionViews[target];
        sectionViews[target] = edit.next;
      }
      useApp.setState({
        // An agent that shows a place takes the main window there, off its Home page.
        ...(!otherWindow && !client.view && msg.ui.workspace !== s.workspace ? { workspace: msg.ui.workspace, home: false, settingsPage: null } : {}),
        ...(s.project && navigation ? { ...navigation, pcbView: pcbViewState(s.project, msg.ui.pcbView, undefined, msg.ui.boardId ?? undefined) } : {}),
        theme: msg.ui.theme,
        groupView: sameJson(s.groupView, msg.ui.groups ?? {}) ? s.groupView : (msg.ui.groups ?? {}),
        robotView: robotView(s.robotView, msg.ui.robotView),
        sectionViews: shared(s.sectionViews, sectionViews),
        selection: sameSelection ? s.selection : msg.ui.selection,
        focusAssembly: ownFocus ? s.focusAssembly : msg.ui.focus,
        playingMotion: msg.ui.playing,
        // Another window's unrelated change (its theme, a group's eye) leaves what is picked here alone.
        ...(otherWindow && sameSelection && sameSheet ? {} : { selectedNet: null, ...(msg.ui.selection.length ? { selectedAssembly: null } : {}) }),
      });
      break;
    }
    case 'windows':
      useApp.setState({ windows: msg.windows });
      break;
    case 'goto': {
      // Somebody asks for something that lives in this window: a place (or a mode of it), a line of code.
      if (!showsPlace(client.view, s.windows, msg.workspace)) break;
      const robot = msg.robot?.filePath === s.filePath ? msg.robot : null;
      useApp.setState({ workspace: msg.workspace, home: false, settingsPage: null, ...(msg.code ? { codeTarget: msg.code } : {}), ...(robot ? { robotReveal: null } : {}), robotFromParts: robot });
      break;
    }
    case 'close':
      window.close();
      break;
    case 'toolpath':
      // An agent shows a simulation (brief 211): it opens here, playing.
      useApp.setState({ toolpath: { source: msg.source, play: true } });
      break;
    case 'sim':
      if (msg.frame) useApp.setState({ simFrame: msg.frame });
      else {
        useApp.setState({ simFrame: null, ...(msg.reason ? { simEnded: s.simEnded + 1 } : {}) });
        if (msg.reason) s.toast('info', msg.reason);
      }
      break;
    case 'firmware':
      useApp.setState({ firmware: msg.state });
      break;
    case 'serial':
      useApp.setState({ serial: msg.state });
      break;
    case 'serial-data':
      useApp.setState({ serialText: (s.serialText + msg.text).slice(-200_000) });
      break;
    case 'run':
      useApp.setState({ run: msg.state, ...(msg.state.running && msg.state.startedAt !== s.run?.startedAt ? { runText: '' } : {}) });
      break;
    case 'run-output':
      useApp.setState({ runText: (s.runText + msg.text).slice(-300_000) });
      break;
    case 'job-log':
      // A new job starts a fresh log; the same job appends (capped so a long install cannot grow forever).
      useApp.setState({ jobLog: { jobId: msg.jobId, text: ((s.jobLog.jobId === msg.jobId ? s.jobLog.text : '') + msg.text).slice(-60_000) } });
      break;
    case 'approvals':
      useApp.setState({ approvals: msg.requests });
      break;
    case 'diagnostics':
      useApp.setState({ diagnostics: msg.state });
      break;
    case 'jobs':
      useApp.setState({ jobs: msg.jobs });
      break;
    case 'training':
      useApp.setState({ training: msg.running });
      break;
    case 'erc':
      useApp.setState({ erc: msg.result });
      break;
    case 'settings':
      useApp.setState({ settings: msg.settings });
      break;
    case 'python.environments':
      useApp.setState({ pythonEnvironments: msg.state });
      break;
    case 'drc': {
      const drc = { ...useApp.getState().drc };
      if (msg.result) drc[msg.boardId] = msg.result; else delete drc[msg.boardId];
      useApp.setState({ drc });
      break;
    }
    case 'view':
      if (msg.action === 'fit') window.dispatchEvent(new CustomEvent('rs:fit'));
      else useApp.setState({ sectionLook: { target: msg.target, index: msg.index, sequence: ++sectionLookSequence } });
      break;
  }
});

// ───────────── actions that talk to the server ─────────────

/** Sends a command; shows the server's message as a toast when it is rejected. */
export async function dispatch<T = Record<string, unknown>>(cmd: Command, filePath?: string): Promise<T | null> {
  try {
    return await client.call<T>('dispatch', { cmd, scope: historyScope(), filePath });
  } catch (e) {
    useApp.getState().toast('error', (e as Error).message);
    return null;
  }
}

export async function request<T = unknown>(method: string, params?: unknown): Promise<T | null> {
  try {
    return await client.call<T>(method, params);
  } catch (e) {
    useApp.getState().toast('error', (e as Error).message);
    return null;
  }
}

/** Asks the server to build the boards in the robot again from their PCBs, now (brief 181); it does so by itself once the PCB place is left. */
export const syncBoards = (): Promise<unknown> => client.call('board.robot.sync').catch((e) => useApp.getState().toast('error', (e as Error).message));
/**
 * Whose Undo and Redo this window uses (brief 191): an editor's of its own, else the place it shows — a window of its own its place,
 * the main window the place in front. Every change it sends is kept there.
 */
function historyScopeOf(workspace: Workspace): HistoryScope {
  const view = client.view;
  if (view && 'assembly' in view) return `edit:assembly:${view.assembly}`;
  if (view && 'part' in view) return `edit:part:${view.part}`;
  if (view && 'design' in view) return `edit:design:${view.design}`;
  if (view && 'drawing' in view) return `edit:drawing:${view.drawing}`;
  if (view && 'file' in view) return 'code';
  return placeScope(view && 'place' in view ? view.place : workspace);
}
export const historyScope = (): HistoryScope => historyScopeOf(useApp.getState().workspace);
export const undo = () => request('undo', { scope: historyScope() });
export const redo = () => request('redo', { scope: historyScope() });
/** Whether the place in front can undo and redo — the buttons of its bar. */
export function useHistory(): { scope: HistoryScope; canUndo: boolean; canRedo: boolean } {
  const scope = historyScopeOf(useApp((state) => state.workspace));
  const counts = useApp((state) => state.history[scope]);
  return { scope, canUndo: !!counts?.undo, canRedo: !!counts?.redo };
}

// ───────────── derived data ─────────────

const NO_ISSUES: Issue[] = [];

/** Open design issues, as last analysed by the server (rule checks and real interference). */
export const useIssues = (): Issue[] => useApp((s) => s.diagnostics?.issues ?? NO_ISSUES);

/** Module lookup as the store holds it now, for an action (the hooks below keep theirs between renders). */
function lookupNow({ catalog, project }: { catalog: ModuleDef[]; project: Project | null }): ModuleLookup {
  const map = new Map(catalog.map((m) => [m.id, m]));
  const library: ModuleLookup = (id) => map.get(id);
  return project ? makeLookup(project, library) : library;
}

/** Module lookup of the catalog alone (the server's library, without the open project's own modules). */
export function useLibraryLookup(): ModuleLookup {
  const catalog = useApp((s) => s.catalog);
  const libraryRev = useApp((s) => s.libraryRev);
  return useMemo(() => { const map = new Map(catalog.map((m) => [m.id, m])); return (id: string) => map.get(id); }, [catalog, libraryRev]);
}

/** Module lookup for the current project (custom modules + catalog). */
export function useLookup(): ModuleLookup {
  const catalog = useApp((s) => s.catalog);
  const project = useApp((s) => s.project);
  const libraryRev = useApp((s) => s.libraryRev);
  const custom = project?.customModules;
  return useMemo(() => {
    const map = new Map(catalog.map((m) => [m.id, m]));
    const library: ModuleLookup = (id) => map.get(id);
    return project ? makeLookup(project, library) : library;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, custom, libraryRev]);
}
