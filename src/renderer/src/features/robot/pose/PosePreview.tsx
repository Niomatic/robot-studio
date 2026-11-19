import { useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import { poseAt, type Pose } from '@core/joints';
import type { ModuleLookup, Project } from '@core/types';
import { useApp } from '@/state/store';
import type { PoseLayer } from './PoseLayer';

type Values = Record<string, number>;

let last: { project: Project; lookup: ModuleLookup; values: Values; poses: Map<string, Pose> } | null = null;

/** Where every part stands with the joints at `values` — worked out once for whoever asks about the same moment (the parts, the wires). */
export function posesAt(project: Project, lookup: ModuleLookup, values: Values): Map<string, Pose> {
  if (last?.project !== project || last.lookup !== lookup || last.values !== values) last = { project, lookup, values, poses: poseAt(project, lookup, values) };
  return last.poses;
}

interface Shown {
  simFrame: { joints: Values } | null;
  jointPreview: Values | null;
}

/** The joints as they are shown right now, when that is not where the project has them: where the physics has them, or a pose being tried. */
export const shownJoints = (s: Shown): Values | null => s.simFrame?.joints ?? s.jointPreview;
/** The same for a view of one piece of the robot, which is for editing: the physics drive of the whole robot is not its business. */
export const triedJoints = (s: Shown): Values | null => s.jointPreview;

/**
 * Keeps the parts where the pose being shown has them — a joint dragged, a slider, a moment
 * of a motion, the physics drive. It listens to the store by itself and moves the objects
 * through the pose layer: no component is drawn again for a pose (brief 175).
 */
export function PosePreview({ layer, project, lookup, physics = true }: { layer: PoseLayer; project: Project; lookup: ModuleLookup; physics?: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const joints = physics ? shownJoints : triedJoints;
  useLayoutEffect(() => {
    layer.onChange = invalidate;
  }, [layer, invalidate]);
  useLayoutEffect(() => {
    const show = (values: Values | null) => layer.showPoses(values ? posesAt(project, lookup, values) : null);
    show(joints(useApp.getState()));
    return useApp.subscribe((s, before) => {
      if (joints(s) !== joints(before)) show(joints(s));
    });
  }, [layer, project, lookup, joints]);
  return null;
}
