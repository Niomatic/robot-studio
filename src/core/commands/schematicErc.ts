import { checkPinMap, checkSeverity, ercPinMap, ercSeverities, normalizeErcSettings, type ErcLevel, type ErcSeverity } from '../schematicErcSettings';
import type { Project } from '../types';

/** How strict KiCad's electrical rule check is (brief 166, S3): one Undo step. */
export type SchematicErcCommand = {
  type: 'schematic.erc.settings';
  /** Rules to set: error, warning, ignore — or null for KiCad's default. Rules left out stay as they are. */
  severities?: Record<string, ErcSeverity | null>;
  /** The whole pin map (12 × 12, symmetric); null for KiCad's. */
  pinMap?: ErcLevel[][] | null;
  /** Everything back to KiCad's defaults first. */
  reset?: boolean;
};

export function applySchematicErcCommand(p: Project, cmd: SchematicErcCommand): Record<string, unknown> {
  const before = cmd.reset ? undefined : p.ercSettings;
  const severities: Record<string, ErcSeverity> = { ...before?.severities };
  if (cmd.severities !== undefined) {
    if (!cmd.severities || typeof cmd.severities !== 'object' || Array.isArray(cmd.severities)) throw new Error('severities is an object of rule → error, warning, ignore or null (KiCad\'s default).');
    for (const [rule, level] of Object.entries(cmd.severities)) {
      if (level === null) { checkSeverity(rule, 'error'); delete severities[rule]; } else severities[rule] = checkSeverity(rule, level);
    }
  }
  const pinMap = cmd.pinMap === null ? undefined : cmd.pinMap !== undefined ? checkPinMap(cmd.pinMap) : before?.pinMap;
  const settings = normalizeErcSettings({ severities, ...(pinMap ? { pinMap } : {}) });
  if (settings) p.ercSettings = settings; else delete p.ercSettings;
  return { severities: ercSeverities(settings), pinMap: ercPinMap(settings), changed: { severities: Object.keys(settings?.severities ?? {}), pinMap: !!settings?.pinMap } };
}
