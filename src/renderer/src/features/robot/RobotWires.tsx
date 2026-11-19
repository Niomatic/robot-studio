import { memo, useMemo } from 'react';
import type { ViewDisplay } from '@core/robotView';
import { routeLine, routeWorld, type RoutedPart } from '@core/routes';
import type { ModuleLookup, Project, Theme } from '@core/types';
import { wireLook } from '@core/wires';
import { useApp } from '@/state/store';
import { drawn, type PartLook } from '@/three/display';
import { posesAt, shownJoints, triedJoints } from '@/features/robot/pose/PosePreview';
import { openRobotMenu } from '@/features/robot/RobotMenu';
import { useWireShapes } from '@/features/robot/useWireShapes';
import { Wires, type WireDrawn } from '@/features/robot/Wires';

interface RobotWiresProps {
  project: Project;
  lookup: ModuleLookup;
  /** The wires that are shown. */
  wires: RoutedPart[];
  lookOf(wire: RoutedPart): PartLook;
  display: ViewDisplay;
  theme: Theme;
  /** The view follows the physics drive (the whole robot's views do; a view of one piece does not). */
  physics?: boolean;
}

/**
 * The wires of the robot in the 3D view: as they lie; until that is known, along the line through
 * their ties where the parts stand right now. It follows the pose that is shown by itself, so a
 * joint that is dragged draws the wires again — one mesh — and nothing else (brief 175).
 */
export const RobotWires = memo(function RobotWires({ project, lookup, wires, lookOf, display, theme, physics = true }: RobotWiresProps) {
  const values = useApp(physics ? shownJoints : triedJoints);
  const preview = useMemo(() => (values ? posesAt(project, lookup, values) : null), [project, lookup, values]);
  // The wires as they lie: laid once the pose is still, and carried along by their ties while it changes.
  const lying = useWireShapes(project, values, preview);
  const shown = useMemo(
    () =>
      wires.flatMap((wire): WireDrawn[] => {
        const def = lookup(wire.moduleId);
        if (!def) return [];
        const look = wireLook(def);
        const path = lying[wire.id] ?? routeLine(routeWorld(project, lookup, wire, (id) => preview?.get(id)), look.bend).samples.flat();
        return path.length >= 6 ? [{ id: wire.id, path, radius: look.diameter / 2, color: look.color, look: lookOf(wire) }] : [];
      }),
    [project, lookup, wires, lying, preview, lookOf],
  );
  return <Wires wires={shown} styleOf={(look) => drawn(display, look, theme)} onPick={(id, add) => useApp.getState().select([id], add)} onMenu={(id, x, y) => openRobotMenu(x, y, { part: id })} />;
});
