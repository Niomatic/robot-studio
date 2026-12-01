import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CODE_TOOLS, WORKSPACES, type Workspace } from '@core/types';
import { SCHEMATIC_LISTS, SCHEMATIC_SECTIONS } from '@core/electricalRole';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import { VIEW_DISPLAYS, VIEW_PROJECTIONS } from '@core/robotView';
import { PCB_PICK_KINDS, PCB_ROUTE_OPERATIONS, type PcbLayerKey } from '@core/pcbView';
import { PCB_GRAPHIC_LAYERS } from '@core/pcbGraphics';
import { MAIN_WINDOW, PLACES, heldPlaces, placeOf, viewKey, type Place, type WindowView } from '@core/windows';
import type { McpContext, ToolRegistrar } from '../mcp';
import { sectionViewCommand, sectionViewInput } from '../sectionView';

/** Shows a place where it lives: in its own window when it has one (brief 115), in the main window otherwise. */
export function showPlace(ctx: McpContext, workspace: Workspace): void {
  if (ctx.windows) ctx.windows.show(workspace, { origin: 'mcp' });
  else ctx.store.setUi({ workspace }, 'mcp');
}

/** MCP tools for the user's windows: what they are looking at, which windows are open, and a screenshot of one. */
export function registerWindowTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;

  tool('get_ui_state', { description: 'What the user is looking at: the active workspace (the place the main window shows), the selected parts, the sub-assembly the view is drilled into (focus), how the robot is drawn in 3D (robotView: projection and display style), mechanical section views by viewport (sectionViews), and the places and source files that are in a window of their own (windows). Use it to resolve "this part" / "the selected one".' }, () => ({ ...store.ui, windows: ctx.windows?.list ?? [] }));

  tool(
    'set_ui_state',
    {
      description: 'Direct the user\'s attention: switch workspace, select parts, and/or drill the view into one sub-assembly (focus; an empty string shows the whole robot again). theme switches the windows between dark and light. robotView sets how the robot is drawn in the 3D views — its projection and its display style — for the person and for capture_view. sectionView enables and configures a temporary cross section of the robot, a sub-assembly, a part or a part design. A place that is in a window of its own is shown there; the main window keeps its place. code opens a source file of a controller in the Code place at a line, optionally with one of its tool windows open — show the person code you wrote.',
      write: false,
      input: {
        sectionView: sectionViewInput.optional(),
        revealInRobot: z.array(z.string().min(1)).min(1).optional().describe('Open Robot and frame these part instances with a green highlight.'),
        workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(), boardId: z.string().nullable().optional().describe('Physical control board ID, null for overview; legacy unassigned opens Modules'), schematicSection: z.enum(SCHEMATIC_SECTIONS).optional(), schematicSheetId: z.string().nullable().optional().describe('Drawing sheet of boardId; null selects its first sheet'), schematicList: z.enum(SCHEMATIC_LISTS).nullable().optional().describe('A list page in place of a drawing: "group" lists the members of schematicSection (the control boards, or the actuators / batteries / modules), "board" lists the sheets of boardId with when each was last edited; null shows the drawing. Naming a section, board, sheet or assembly without it leaves the list'), schematicAssemblyId: z.string().nullable().optional().describe('Optional assembly filter for Batteries or Modules; Actuators always share one canvas'), pcbView: z.object({ mode: z.enum(['2d', '3d']).optional(), currentLayer: z.enum([...PCB_COPPER_LAYERS, ...PCB_GRAPHIC_LAYERS, 'outline', 'drill'] as [PcbLayerKey, ...PcbLayerKey[]]).optional().describe('The one layer selected, as Altium has one current layer: a copper layer (it is also routed on), top-silk, bottom-silk, top-mask, bottom-mask, drawing, or a mechanical layer — outline (the board’s cut, Edge.Cuts) or drill (every hole and via, with its drill table). With graphicsPanel the layer panel shows its own settings'), activeLayer: z.enum(PCB_COPPER_LAYERS).optional(), hiddenLayers: z.array(z.enum(PCB_COPPER_LAYERS)).max(6).optional(), showRatsnest: z.boolean().optional(), showReferences: z.boolean().optional(), showComponents: z.boolean().optional(), showCopper: z.boolean().optional(), showHoles: z.boolean().optional(), showPadLabels: z.boolean().optional(), singleLayer: z.boolean().optional().describe('Show the current layer alone, as it is; every other layer grey and out of reach'), outlineHidden: z.boolean().optional().describe('Hide the board outline (Edge.Cuts) in the 2D view; it is still cut'), unpickable: z.array(z.enum(PCB_PICK_KINDS)).optional().describe('The selection filter: kinds a click on the 2D board does not pick (components, tracks, vias, pads, regions, graphics, holes); [] picks every kind'), dimOthers: z.boolean().optional().describe('The current layer as it is and every other one faded toward grey, still pickable (on by default); singleLayer greys them further and puts them out of reach'), focusedNetId: z.string().nullable().optional().describe('Highlight a net on this physical board; null clears focus'), xray: z.boolean().optional(), realistic: z.boolean().optional().describe('3D board drawn as a rendered picture: studio light, soft shadows and reflections, a lacquered mask, no review labels — for showing the board; heavier to draw'), routeMode: z.enum(['45', 'orthogonal', 'free']).optional(), routeWidth: z.number().min(.1).max(10).nullable().optional().describe('Trace width in mm; null uses the net rule'), routeGrid: z.number().min(.01).max(10).optional(), routeViaLayer: z.enum(PCB_COPPER_LAYERS).optional(), routeAlternate: z.boolean().optional(), routeBehavior: z.enum(['shove', 'walkaround', 'highlight']).optional(), routingPanel: z.enum(['route', 'pairs', 'tuning']).nullable().optional(), zoneTool: z.enum(['pour', 'keepout']).nullable().optional(), zonesPanel: z.boolean().optional(), hiddenGraphicLayers: z.array(z.enum(PCB_GRAPHIC_LAYERS)).max(PCB_GRAPHIC_LAYERS.length).optional().describe('Silkscreen, mask and drawing layers hidden in the PCB view'), graphicLayer: z.enum(PCB_GRAPHIC_LAYERS).optional().describe('The silkscreen or mask layer new graphics are drawn on'), graphicsPanel: z.boolean().optional().describe('Show the layer panel: the current layer’s own settings, what is on it and its tools'), selectedGraphic: z.string().nullable().optional().describe('Select a silkscreen or mask graphic by id; null clears it'), selectedRegion: z.object({ kind: z.enum(['zone', 'keepout']), id: z.string().min(1).max(100) }).strict().nullable().optional(), routeOperation: z.enum(PCB_ROUTE_OPERATIONS).optional(), routePairId: z.string().nullable().optional().describe('Saved board-local differential pair ID; null selects by the clicked member net'), routeTarget: z.number().min(-100000).max(100000).nullable().optional().describe('Tuning target in mm; skew may be negative, null uses the saved engineering target'), routeTolerance: z.number().min(.001).max(1000).optional(), routeSpacing: z.number().min(.001).max(1000).optional(), routeMinAmplitude: z.number().min(.001).max(1000).optional(), routeMaxAmplitude: z.number().min(.001).max(1000).optional(), view: z.enum(['isometric', 'top', 'bottom']).optional() }).strict().optional(), selection: z.array(z.string()).optional(), focus: z.string().optional().describe('Sub-assembly id, or "" for the whole robot'), theme: z.enum(['dark', 'light']).optional(), robotView: z.object({ projection: z.enum(VIEW_PROJECTIONS).optional().describe('perspective, or isometric: parallel projection — no vanishing points, equal lengths drawn equal'), display: z.enum(VIEW_DISPLAYS).optional().describe('edges: shaded with every edge drawn (the default, clearest for building) · shaded: without the edge lines · wireframe: edges only, to see inside · realistic: studio light, soft shadows and reflections, close to a rendered picture (heavier to draw) — for showing the robot'), trace: z.boolean().optional().describe('While a motion is shown in the Motion place, draw a fading trail behind the tip of every limb it moves — the path each foot or hand takes (on by default)') }).strict().optional().describe('How the robot is drawn in the 3D views; what is left out stays as it is'), code: z.object({ partId: z.string().min(1), path: z.string().min(1).describe('A file of that controller, e.g. main.ino, or its generated pins.h'), line: z.number().int().positive().optional(), tool: z.enum(CODE_TOOLS).optional().describe('A tool window to open beside it: project, git, structure, bookmarks, problems, find, build, run, serial, robot, agent') }).strict().optional() },
    },
    ({ workspace, code, revealInRobot, sectionView, ...a }) => {
      const section = sectionView && sectionViewCommand(store.project, store.ui.sectionViews, sectionView);
      const patch = { ...a, ...(section && { sectionViews: { [section.target]: section.next } }) };
      if (revealInRobot) {
        if (code || (workspace && workspace !== 'assembly')) throw new Error('revealInRobot opens the Robot workspace.');
        const ids = [...new Set(revealInRobot)];
        const parts = new Set(store.project.parts.map((part) => part.id));
        if (ids.some((id) => !parts.has(id))) throw new Error('revealInRobot needs part IDs from the open project.');
        store.setUi({ ...patch, selection: ids, focus: null }, 'mcp');
        if (ctx.windows) ctx.windows.show('assembly', { origin: 'mcp', robot: { kind: 'show', filePath: store.filePath, ids } });
        else showPlace(ctx, 'assembly');
      } else {
        if (code) {
          const target = { partId: code.partId, path: code.path, line: code.line ?? 1, ...(code.tool ? { tool: code.tool } : {}) };
          if (ctx.windows) ctx.windows.show('code', { origin: 'mcp', code: target });
          else store.setUi({ workspace: 'code' }, 'mcp');
        } else if (workspace) showPlace(ctx, workspace);
        store.setUi({ ...patch, ...(a.focus !== undefined ? { focus: a.focus || null } : {}) }, 'mcp');
      }
      if (section && section.look !== undefined) store.requestSectionLook(section.target, section.look);
      return store.ui;
    },
  );

  tool(
    'capture_view',
    {
      description: 'Screenshot of a Robot Studio window, so you can see the 3D assembly, schematic or PCB as the user sees it. Optionally switch workspace first: the window that shows that place is the one captured. window names another one (an id from list_windows). fit=true frames the whole robot (or the opened sub-assembly) in the 3D view before the shot.',
      input: {
        workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(),
        window: z.string().optional().describe('Id of the window to capture, from list_windows; by default the one that shows the workspace asked for, else the main window'),
        fit: z.boolean().optional().describe('Frame everything in the 3D view first'),
        width: z.number().int().min(480).max(1920).optional().describe('Image width in px, default 1280'),
      },
    },
    async (a) => {
      if (!ctx.captureScreenshot) throw new Error('Screenshots need the Robot Studio desktop window, which is not available in this session.');
      if (a.workspace) showPlace(ctx, a.workspace);
      if (a.fit) store.requestFit();
      const own = a.workspace && heldPlaces(ctx.windows?.list ?? []).includes(placeOf(a.workspace)) ? viewKey({ place: placeOf(a.workspace) }) : MAIN_WINDOW;
      const shot = await ctx.captureScreenshot(a.width ?? 1280, a.workspace, a.window ?? own);
      return { content: [{ type: 'image', data: shot.data.toString('base64'), mimeType: shot.mimeType }] };
    },
  );

  const { windows } = ctx;
  if (!windows) return;

  tool(
    'list_windows',
    { description: 'The windows of the studio. "main" has the top bar and shows whichever place is asked for (its workspace). Every other window shows one thing that was taken out of it — a place ("place:schematic") or one source file of a controller ("file:U1:main.ino") — or one piece of the robot being edited by itself: a sub-assembly with what is in it ("assembly:A3") or one part alone ("part:U1"). It stays until it is closed; a place that is out is shown there and not in the main window.' },
    () => [{ id: MAIN_WINDOW, workspace: store.ui.workspace }, ...windows.list],
  );

  tool(
    'open_window',
    {
      description: 'Open a window of its own. Give exactly one of place, file, assembly, part, design (a custom part definition), newDesign (true, an empty draft in the same CAD editor), drawing, board or sourceControl. A window that is open already is brought forward. The main window keeps at least one place. Needs the desktop app. Open a window when the person asks.',
      input: {
        place: z.enum(PLACES as [Place, ...Place[]]).optional().describe('The place to take out ("assembly" is Robot, "mechanical" is Parts)'),
        file: z.object({ partId: z.string().describe('The controller, e.g. U1'), path: z.string().describe('Its file, e.g. main.ino') }).optional(),
        assembly: z.string().optional().describe('Id of the sub-assembly to edit by itself, e.g. A3'),
        part: z.string().optional().describe('Id of the part to edit by itself, e.g. U1 (not a wire)'),
        design: z.string().optional().describe('Custom module id to open in the 3D feature editor, e.g. custom.arm'),
        newDesign: z.literal(true).optional(),
        drawing: z.string().optional().describe('Module id of a made part: its manufacturing drawing, to see and edit (brief 211)'),
        board: z.string().optional().describe('Id of a circuit board, e.g. PCB1: how it is made — ordered, soldered, checked (brief 214)'),
        sourceControl: z.literal(true).optional().describe('Git for this project: changes by area, the commit graph and the remote (brief 271)'),
      },
    },
    (a) => {
      const views: WindowView[] = [...(a.place ? [{ place: a.place }] : []), ...(a.file ? [{ file: a.file }] : []), ...(a.assembly ? [{ assembly: a.assembly }] : []), ...(a.part ? [{ part: a.part }] : []), ...(a.design ? [{ design: a.design }] : []), ...(a.newDesign ? [{ newDesign: randomUUID() }] : []), ...(a.drawing ? [{ drawing: a.drawing }] : []), ...(a.board ? [{ board: a.board }] : []), ...(a.sourceControl ? [{ sourceControl: true as const }] : [])];
      if (views.length !== 1) throw new Error('Give exactly one of place, file, assembly, part, design, newDesign, drawing, board or sourceControl.');
      return windows.open(viewKey(views[0]));
    },
  );

  tool(
    'close_window',
    { description: 'Close a window of its own (an id from list_windows). What it showed is in the main window again: a place under its tab, a file in the Code place, a sub-assembly or part in the robot as before.', input: { id: z.string() } },
    (a) => windows.close(a.id),
  );
}
