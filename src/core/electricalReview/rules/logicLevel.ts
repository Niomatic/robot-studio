import { i2cLine, pullupsOf } from '../pullups';
import type { ElectricalIssue, ElectricalRule, Level } from '../types';

/** How far above its own level an input may be driven before it is harmed. */
const MARGIN = 0.3;

const v = (volts: number) => `${Math.round(volts * 100) / 100} V`;
const said = (level: Level) => (level.from === 'stated' ? '' : ', from its supply');

/**
 * A signal driven above what an input on it takes: a 5 V output into a 3.3 V input. An I²C line is driven high by its pull-ups,
 * so its level is the rail they pull to. Where a part's level is taken from its supply and not stated by its data, it is said as
 * a note: a module may shift its levels itself.
 */
export const logicLevel: ElectricalRule = {
  id: 'logic.level',
  title: 'Signal above an input level',
  what: 'A signal whose high level (a driver\'s, or the rail its pull-ups pull to) is above what an input on it takes.',
  check(view) {
    const issues: ElectricalIssue[] = [];
    for (const facts of view.nets) {
      if (facts.kind !== 'signal') continue;
      const pins = facts.net.nodes.map((node) => ({ node, pin: view.def(node.partId)?.pins?.find((item) => item.id === node.pinId), level: view.level(node.partId) }));
      // What drives it high: its pull-ups on an I²C line, else outputs and bidirectional pins whose level is known.
      const pullups = i2cLine(view, facts) ? pullupsOf(view, facts).filter((pull) => pull.rail.volts !== null) : [];
      const drivers = pullups.length
        ? pullups.map((pull) => ({ who: `${pull.part} to ${pull.rail.net.name}`, part: pull.part, volts: pull.rail.volts!, sure: pull.rail.from === 'source' }))
        : pins.filter((item) => (item.pin?.kind === 'output' || item.pin?.kind === 'io') && item.level).map((item) => ({ who: `${item.node.partId}.${item.node.pinId} (${v(item.level!.volts)}${said(item.level!)})`, part: item.node.partId, volts: item.level!.volts, sure: item.level!.from === 'stated' }));
      const receivers = pins.filter((item) => (item.pin?.kind === 'input' || item.pin?.kind === 'io') && item.level);
      if (!drivers.length || !receivers.length) continue;
      const high = drivers.reduce((a, b) => (b.volts > a.volts ? b : a));
      const low = receivers.filter((item) => item.node.partId !== high.part).reduce<(typeof receivers)[number] | null>((a, b) => (!a || b.level!.volts < a.level!.volts ? b : a), null);
      if (!low || high.volts <= low.level!.volts + MARGIN) continue;
      const sure = high.sure && low.level!.from === 'stated';
      issues.push({
        rule: this.id, severity: sure ? 'warning' : 'info',
        message: `${facts.net.name} is driven to ${v(high.volts)} by ${high.who}, and ${low.node.partId}.${low.node.pinId} takes ${v(low.level!.volts)}${said(low.level!)}: shift the level, or drive it from the lower side.`,
        parts: [...new Set([high.part, low.node.partId])], pins: [`${low.node.partId}.${low.node.pinId}`], nets: [facts.net.name],
      });
    }
    return issues;
  },
};
