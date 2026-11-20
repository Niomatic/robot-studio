/**
 * The names the robot description gives things (docs/robot-building-plan.md, L2), apart from the code that builds it,
 * so that whoever only matches a name — a policy's wiring in the window — does not load the builder with it.
 */

/** A name as a simulator's file takes it: letters, digits, "_", "." and "-". */
export const safeName = (s: string) => s.replace(/[^A-Za-z0-9_.-]+/g, '_');

/** A joint's name in the description — and so in the URDF and MJCF written from it, a trainer's articulation and a policy's wiring. */
export const jointModelName = (mateId: string, name: string) => safeName(`${mateId}_${name}`);
