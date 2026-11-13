import { attachedParts } from './commands/shared';
import type { JointMate } from './joints';
import type { Mate, Project } from './types';

/**
 * Mates are constraints. A part that was mated onto another is held by it: it cannot be
 * placed freely any more. What can still move is the whole group of parts fixed together
 * (when nothing holds the group) or the joint the group hangs on.
 */

/** The mate that holds a part: the one it was mounted by (it is that mate's part b). */
export const holderOf = (project: Project, partId: string): Mate | undefined => project.mates.find((m) => m.b.partId === partId);

export type Freedom =
  /** Nothing holds the part's group: `root`, with everything mated onto it, moves freely. */
  | { kind: 'free'; root: string }
  /** The part hangs on a joint, directly or through parts fixed to each other: it moves only as that joint allows. */
  | { kind: 'joint'; mate: JointMate };

/** How a part can move, found by following what holds it up to a joint or to a part nothing holds. */
export function freedomOf(project: Project, partId: string): Freedom {
  const seen = new Set<string>();
  let current = partId;
  for (;;) {
    const hold = holderOf(project, current);
    if (!hold || seen.has(current)) return { kind: 'free', root: current };
    if (hold.joint) return { kind: 'joint', mate: hold as JointMate };
    seen.add(current);
    current = hold.a.partId;
  }
}

/** Everything that moves when `root` moves: the part and all that is mated onto it. */
export const carriedBy = (project: Project, root: string): string[] => [root, ...attachedParts(project, root)];

/** The mates through which a set of parts is held by parts outside the set. */
export const outsideHolds = (project: Project, ids: ReadonlySet<string>): Mate[] => project.mates.filter((m) => ids.has(m.b.partId) && !ids.has(m.a.partId));

/** Why a part may not be placed freely, worded for whoever tried — or undefined when it may. */
export function whyHeld(project: Project, partId: string): string | undefined {
  const hold = holderOf(project, partId);
  if (!hold) return undefined;
  const freedom = freedomOf(project, partId);
  const way =
    freedom.kind === 'joint'
      ? `It moves with joint "${freedom.mate.joint.name}" (${freedom.mate.id}): use move_joints.`
      : `Move ${freedom.root} instead — everything fixed to it moves along.`;
  const how = hold.joint ? `held by joint "${hold.joint.name}" (${hold.id}) on ${hold.a.partId}` : `mounted on ${hold.a.partId} (mate ${hold.id})`;
  return `${partId} is ${how}, so it cannot be placed freely. ${way} To put it somewhere else, remove the mate first (remove_mate ${hold.id}) and mate it again.`;
}
