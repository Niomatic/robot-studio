import { memo, useCallback, useMemo } from 'react';
import type { Pose } from '@core/joints';
import type { ViewDisplay } from '@core/robotView';
import { routeLine, routeWorld, type RoutedPart } from '@core/routes';
import type { ModuleLookup, PartInstance, Project, Theme } from '@core/types';
import { wireBody, wireLook } from '@core/wires';
import { useApp } from '@/state/store';
import { drawn, type PartLook } from '@/three/display';
import { posesAt, shownJoints, triedJoints } from '@/features/robot/pose/PosePreview';
import { partsById } from '@/features/robot/partsById';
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

/** A wire along its route, and what that was worked out from: the wire and where the parts it is tied to stood. */
interface Routed {
  wire: RoutedPart;
  stood: (Pose | undefined)[];
  path: number[];
}

/**
 * The wires of the robot in the 3D view: as they lie; until that is known, along the line through
 * their ties where the parts stand right now. It follows the pose that is shown by itself, so a
 * joint that is dragged draws the wires again — one mesh — and nothing else (brief 175). And of that
 * mesh only the wires tied to a part that moved: every other wire is handed on as the very list of
 * points it was, whether it lies as the server laid it or runs along its route.
 */
export const RobotWires = memo(function RobotWires({ project, lookup, wires, lookOf, display, theme, physics = true }: RobotWiresProps) {
  const values = useApp(physics ? shownJoints : triedJoints);
  const preview = useMemo(() => (values ? posesAt(project, lookup, values) : null), [project, lookup, values]);
  // The wires as they lie: laid once the pose is still, and following their ties as wires while it changes. None shown: none worked on.
  const bodyOf = useCallback(
    (wire: PartInstance) => {
      const def = lookup(wire.moduleId);
      return def && wireBody(def);
    },
    [lookup],
  );
  const lying = useWireShapes(project, values, preview, bodyOf, wires.length > 0);
  // The routes that were worked out, for as long as the modules are what they were (a route's places are a module's pins and ports).
  const routed = useMemo(() => new Map<string, Routed>(), [lookup]);
  const shown = useMemo(() => {
    const parts = partsById(project.parts);
    const standsAt = (id: string): Pose | undefined => preview?.get(id) ?? parts.get(id);
    /** Along its route — worked out again only when the wire or a part it is tied to is another object than it was. */
    const along = (wire: RoutedPart, bend: number): number[] => {
      const last = routed.get(wire.id);
      if (last?.wire === wire && wire.route.every((point, i) => last.stood[i] === standsAt(point.partId))) return last.path;
      const path = routeLine(routeWorld(project, lookup, wire, (id) => preview?.get(id), (id) => parts.get(id)), bend).samples.flat();
      routed.set(wire.id, { wire, stood: wire.route.map((point) => standsAt(point.partId)), path });
      return path;
    };
    return wires.flatMap((wire): WireDrawn[] => {
      const def = lookup(wire.moduleId);
      if (!def) return [];
      const look = wireLook(def);
      const path = lying[wire.id] ?? along(wire, look.bend);
      return path.length >= 6 ? [{ id: wire.id, path, radius: look.diameter / 2, color: look.color, look: lookOf(wire) }] : [];
    });
  }, [project, lookup, wires, lying, preview, lookOf, routed]);
  return <Wires wires={shown} styleOf={(look) => drawn(display, look, theme)} onPick={(id, add) => useApp.getState().select([id], add)} onMenu={(id, x, y) => openRobotMenu(x, y, { part: id })} />;
});
