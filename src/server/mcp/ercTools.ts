import { z } from 'zod';
import { ercGroups, ercRule } from '@core/schematicErc';
import type { ErcService } from '../kicad/ErcService';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

/** KiCad's electrical rule check of the robot's schematic, kept, read with the pins it names (brief 166, S2). */
export function registerErcTools(tool: ToolRegistrar, erc: ErcService): void {
  const summary = (limit = 200) => {
    const result = erc.get();
    if (!result) return { checked: false, note: 'The schematic has not been checked yet. Call run_schematic_erc.' };
    const shown = result.violations.filter((violation) => !violation.excluded);
    return {
      checked: true, stale: result.stale, ranAt: new Date(result.ranAt).toISOString(), ms: result.ms, kicad: result.version,
      errors: shown.filter((violation) => violation.severity === 'error').length, warnings: shown.filter((violation) => violation.severity === 'warning').length,
      rules: ercGroups(shown).map((group) => ({ rule: group.rule, label: ercRule(group.rule).label, severity: group.severity, count: group.violations.length })),
      violations: shown.slice(0, limit).map(({ id, rule, severity, message, parts, nets, pins }) => ({ id, rule, severity, message, parts, nets, pins: pins.map((pin) => `${pin.partId}.${pin.pinId}`) })),
      ...(shown.length > limit ? { more: shown.length - limit } : {}),
      ...(result.stale ? { note: 'The schematic changed since this check: run_schematic_erc again before trusting it.' } : {}),
    };
  };
  tool('run_schematic_erc', {
    description: 'Run KiCad\'s electrical rule check on the whole robot\'s schematic, every page of every board and the devices together, as the window\'s Check does: pins on no net and not flagged, inputs and power inputs nothing drives, pins whose kinds conflict on one net (two outputs), a no-connect flag on a wired pin, labels and wires that join nothing. Each violation names its rule, message, parts, nets and pins ("U1.VIN"), and the window marks it on its page. Mark a pin left open on purpose with mark_no_connect. Answers within about 45 s, else poll get_schematic_erc.',
    write: true, input: { projectId: z.string().optional(), limit: z.number().int().min(1).max(2000).optional() },
  }, async (args) => {
    const done = await settleWithin(erc.run(args), 'The electrical rule check', 'get_schematic_erc');
    return 'pending' in done ? done : summary(args.limit);
  });
  tool('get_schematic_erc', {
    description: 'Read the last electrical rule check of the schematic: counts by severity and by rule, and each violation with its rule, message, parts, nets and pins. stale says the schematic changed since.',
    input: { limit: z.number().int().min(1).max(2000).optional() },
  }, (args) => summary(args.limit));
}
