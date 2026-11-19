import type { PartInstance } from '@core/types';

const known = new WeakMap<readonly PartInstance[], Map<string, PartInstance>>();

/**
 * The parts of the robot by their id. In the window a project is never changed in place: its list of parts is
 * the same list until a part changes, so this is worked out once for a list, for whoever asks.
 */
export function partsById(parts: readonly PartInstance[]): Map<string, PartInstance> {
  let byId = known.get(parts);
  if (!byId) known.set(parts, (byId = new Map(parts.map((part) => [part.id, part]))));
  return byId;
}
