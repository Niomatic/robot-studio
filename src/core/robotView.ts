/**
 * How the robot is drawn in the 3D view (brief 135): the projection and the display style — and whether a motion that
 * plays draws the trace of its limbs' tips (brief 199).
 * It is window state the server holds — shared by the windows, set by an agent with
 * set_ui_state, remembered across restarts — and never part of the project.
 */

/** perspective: what is farther away is drawn smaller. isometric: parallel projection — no vanishing points, equal lengths are drawn equal. */
export const VIEW_PROJECTIONS = ['perspective', 'isometric'] as const;
export type ViewProjection = (typeof VIEW_PROJECTIONS)[number];

/** edges: shaded, with every edge drawn. shaded: without the edges. wireframe: edges only. realistic: studio light and shadows, close to a rendered picture. */
export const VIEW_DISPLAYS = ['edges', 'shaded', 'wireframe', 'realistic'] as const;
export type ViewDisplay = (typeof VIEW_DISPLAYS)[number];

export interface RobotView {
  projection: ViewProjection;
  display: ViewDisplay;
  /** A motion shown in the Motion place draws a fading trail behind the tip of every limb it moves (brief 199). */
  trace: boolean;
}

export const DEFAULT_ROBOT_VIEW: RobotView = { projection: 'perspective', display: 'edges', trace: true };

/** `current` with what `patch` validly says of it; anything else in the patch is ignored. */
export function robotView(current: RobotView, patch: unknown): RobotView {
  const asked = (patch ?? {}) as Partial<Record<keyof RobotView, unknown>>;
  const projection = VIEW_PROJECTIONS.find((p) => p === asked.projection) ?? current.projection;
  const display = VIEW_DISPLAYS.find((d) => d === asked.display) ?? current.display;
  // Saved before there was a trace: it is on, as it is by default.
  const trace = typeof asked.trace === 'boolean' ? asked.trace : (current.trace ?? true);
  return projection === current.projection && display === current.display && trace === current.trace ? current : { projection, display, trace };
}
