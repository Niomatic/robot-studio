import { z } from 'zod';
import type { Command } from '@core/commands';
import { ercGroups, ercRule } from '@core/schematicErc';
import { ERC_DEFAULT_SEVERITIES, ERC_PIN_KINDS, ERC_SEVERITIES, ercPinMap, ercSeverities } from '@core/schematicErcSettings';
import type { ErcService } from '../kicad/ErcService';
import type { ProjectStore } from '../store';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

/** KiCad's electrical rule check of the robot's schematic, kept, read with the pins it names (brief 166, S2). */
export function registerErcTools(tool: ToolRegistrar, erc: ErcService, store: ProjectStore, run: (command: Command) => Record<string, unknown>): void {
  /** What differs from KiCad's defaults: the whole of it is in set_schematic_erc_settings' answer. */
  const settings = () => {
    const own = store.project.ercSettings;
    return { changedRules: Object.fromEntries(Object.entries(own?.severities ?? {})), pinMapChanged: !!own?.pinMap };
  };
  const summary = (limit = 200) => {
    const result = erc.get();
    if (!result) return { checked: false, settings: settings(), note: 'The schematic has not been checked yet. Call run_schematic_erc.' };
    const shown = result.violations.filter((violation) => !violation.excluded);
    return {
      checked: true, stale: result.stale, settings: settings(), ranAt: new Date(result.ranAt).toISOString(), ms: result.ms, kicad: result.version,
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
  const rules = Object.keys(ERC_DEFAULT_SEVERITIES) as [string, ...string[]];
  tool('set_schematic_erc_settings', {
    description: `How strict KiCad's electrical rule check is (brief 166), kept with the project and written into the KiCad project it checks: severities sets rules to error, warning or ignore (null back to KiCad's default; rules left out stay); pinMap is KiCad's pin conflicts map, ${ERC_PIN_KINDS.length} rows of ${ERC_PIN_KINDS.length} levels (0 fine, 1 warning, 2 error) in the order ${ERC_PIN_KINDS.join(', ')}, the same both ways round, or null for KiCad's; reset starts from KiCad's defaults. Two pins of kinds whose cell is 1 or 2 on one net are a pin_to_pin violation. One Undo step; the answer gives every severity and the map in effect. Prefer marking pins not connected (mark_no_connect) over ignoring pin_not_connected for the whole robot.`,
    write: true,
    input: { severities: z.partialRecord(z.enum(rules), z.enum(ERC_SEVERITIES).nullable()).optional().describe('Only the rules to change, e.g. { "pin_not_connected": "warning" }'), pinMap: z.array(z.array(z.union([z.literal(0), z.literal(1), z.literal(2)]))).nullable().optional(), reset: z.boolean().optional() },
  }, (args) => run({ type: 'schematic.erc.settings', ...args } as Command));
  tool('get_schematic_erc_settings', {
    description: 'Every rule of KiCad\'s electrical check with its severity in effect, KiCad\'s default and what it means, and the pin conflicts map in effect with the kinds of its rows and columns.',
    input: {},
  }, () => {
    const own = store.project.ercSettings, now = ercSeverities(own);
    return { rules: rules.map((rule) => ({ rule, label: ercRule(rule).label, what: ercRule(rule).what, severity: now[rule], default: ERC_DEFAULT_SEVERITIES[rule] })), pinKinds: ERC_PIN_KINDS, pinMap: ercPinMap(own), pinMapChanged: !!own?.pinMap };
  });
}
