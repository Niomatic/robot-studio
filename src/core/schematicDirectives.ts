import type { PcbDifferentialPair, PcbRoutingRules, PcbRoutingTarget } from './pcbRoutingRules';
import type { Net } from './types';

/**
 * Directives on the schematic (brief 166, S3): a net said to be one half of a differential pair, or to have a length — as
 * Altium's and KiCad's directives say it on the sheet. They are the board's routing rules (`Pcb.routing`, briefs 111, 127),
 * the same record the PCB's router and checks read; the sheet only sets them from a wire and shows them on it. Pure.
 */

export const NO_ROUTING = (): PcbRoutingRules => ({ pairs: [], lengthTargets: [], pairTargets: [] });

/**
 * A net's name read as one half of a pair: its base and its sign ("USB_DP" → USB, +; "CLK-" → CLK, −). `sure` when the
 * name says it on its own — a separator before P or N, + or −, DP / DN / DM —; a bare last P or N ("TXP", but also "ESP")
 * is only a half when the other half of the name is there too.
 */
export function polarity(name: string): { base: string; sign: 'p' | 'n'; sure: boolean } | null {
  const read = (sign: 'p' | 'n', strong: RegExp, weak: RegExp) => {
    const sure = strong.exec(name);
    if (sure) return { base: sure[1], sign, sure: true };
    const bare = weak.exec(name);
    return bare ? { base: bare[1], sign, sure: false } : null;
  };
  return read('p', /^(.+?)(?:[_-](?:DP|P)|DP|\+)$/i, /^(.+[A-Z0-9])P$/i) ?? read('n', /^(.+?)(?:[_-](?:DN|DM|N)|DN|DM|-)$/i, /^(.+[A-Z0-9])N$/i);
}

/** Two names that are the halves of one pair: the same base, opposite signs. */
const halves = (a: string, b: string) => {
  const pa = polarity(a), pb = polarity(b);
  return !!pa && !!pb && pa.base.toLowerCase() === pb.base.toLowerCase() && pa.sign !== pb.sign;
};

export const pairOf = (routing: PcbRoutingRules | undefined, netId: string): PcbDifferentialPair | undefined =>
  routing?.pairs.find((pair) => pair.positiveNetId === netId || pair.negativeNetId === netId);

/**
 * Nets a net can be paired with, the likeliest first: the other half of its name (USB_DP with USB_DN), then a net that joins
 * the same parts (a UART's two lines), then a name that says it is a half, then by name. Not supplies, not nets already paired.
 */
export function pairPartners(nets: Net[], netId: string, routing: PcbRoutingRules | undefined, isSupply: (net: Net) => boolean): Net[] {
  const self = nets.find((net) => net.id === netId);
  if (!self) return [];
  const parts = (net: Net) => [...new Set(net.nodes.map((node) => node.partId))].sort().join();
  const mine = parts(self);
  const rank = (net: Net) => halves(self.name, net.name) ? 0 : mine && parts(net) === mine ? 1 : polarity(net.name)?.sure ? 2 : 3;
  return nets.filter((net) => net.id !== netId && !isSupply(net) && !pairOf(routing, net.id))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/**
 * The routing rules with two nets made a pair: the one whose name says + (or −) takes that half, else the net it was asked
 * from is the positive one; named after their common base. Width, gap and via gap are given by the caller (the net's class).
 */
export function withPair(routing: PcbRoutingRules | undefined, a: Net, b: Net, size: Pick<PcbDifferentialPair, 'width' | 'gap' | 'viaGap'>): { routing: PcbRoutingRules; pair: PcbDifferentialPair } {
  const next = structuredClone(routing ?? NO_ROUTING());
  if (pairOf(next, a.id) || pairOf(next, b.id)) throw new Error('A net belongs to one pair at most: take it out of its pair first.');
  // Which half is which: as the names say when they are each other's halves, or when one says it for sure; else the net it was asked from is +.
  const twins = halves(a.name, b.name), pa = polarity(a.name), pb = polarity(b.name);
  const said = (p: typeof pa) => (twins || p?.sure ? p?.sign : undefined);
  const [positive, negative] = said(pa) === 'n' || said(pb) === 'p' ? [b, a] : [a, b];
  const name = (twins ? polarity(positive.name)!.base : `${positive.name}/${negative.name}`).slice(0, 120);
  let n = 1;
  while (next.pairs.some((pair) => pair.id === `DP${n}`)) n++;
  const pair: PcbDifferentialPair = { id: `DP${n}`, name, positiveNetId: positive.id, negativeNetId: negative.id, ...size };
  next.pairs.push(pair);
  return { routing: next, pair };
}

/** The routing rules without the pair a net is in, and without that pair's targets. */
export function withoutPair(routing: PcbRoutingRules | undefined, netId: string): PcbRoutingRules {
  const next = structuredClone(routing ?? NO_ROUTING()), pair = pairOf(next, netId);
  if (!pair) return next;
  next.pairs = next.pairs.filter((item) => item.id !== pair.id);
  next.pairTargets = next.pairTargets.filter((item) => item.pairId !== pair.id);
  return next;
}

/** The routing rules with a net's length target set (or taken away: null). A paired net's target is its pair's length. */
export function withLength(routing: PcbRoutingRules | undefined, netId: string, target: PcbRoutingTarget | null): PcbRoutingRules {
  const next = structuredClone(routing ?? NO_ROUTING()), pair = pairOf(next, netId);
  if (pair) {
    const before = next.pairTargets.find((item) => item.pairId === pair.id);
    const kept = { ...before, pairId: pair.id, length: target ?? undefined };
    if (!kept.length) delete kept.length;
    next.pairTargets = [...next.pairTargets.filter((item) => item.pairId !== pair.id), ...(kept.length || kept.skew ? [kept] : [])];
  } else next.lengthTargets = [...next.lengthTargets.filter((item) => item.netId !== netId), ...(target ? [{ netId, ...target }] : [])];
  return next;
}

export interface NetDirectives {
  pair?: { id: string; name: string; sign: 'p' | 'n'; partnerId: string };
  length?: PcbRoutingTarget;
  skew?: PcbRoutingTarget;
}

/** What a net's directives are: its pair and half, and its length (the pair's, when it is paired). */
export function netDirectives(routing: PcbRoutingRules | undefined, netId: string): NetDirectives | null {
  const pair = pairOf(routing, netId);
  const out: NetDirectives = {};
  if (pair) {
    const sign = pair.positiveNetId === netId ? 'p' : 'n';
    out.pair = { id: pair.id, name: pair.name, sign, partnerId: sign === 'p' ? pair.negativeNetId : pair.positiveNetId };
    const targets = routing!.pairTargets.find((item) => item.pairId === pair.id);
    if (targets?.length) out.length = targets.length;
    if (targets?.skew) out.skew = targets.skew;
  } else {
    const target = routing?.lengthTargets.find((item) => item.netId === netId);
    if (target) out.length = { target: target.target, tolerance: target.tolerance };
  }
  return out.pair || out.length ? out : null;
}

const mm = (value: number) => `${Number(value.toFixed(3))}`;

/** A directive in words, as the menus and agents read it: "USB +" for a pair's half, "50 ±1 mm" for a length. */
export function directiveText(directives: NetDirectives): string[] {
  return [
    ...(directives.pair ? [`${directives.pair.name} ${directives.pair.sign === 'p' ? '+' : '−'}`] : []),
    ...(directives.length ? [`${mm(directives.length.target)} ±${mm(directives.length.tolerance)} mm`] : []),
  ];
}

/** A directive as the sheet writes it on its wire, short enough to sit between two symbols: "USB +", or "pair +" when the pair has no common name, and its length. */
export function directiveTag(directives: NetDirectives): string {
  const sign = directives.pair?.sign === 'p' ? '+' : '−';
  return [
    ...(directives.pair ? [`${directives.pair.name.includes('/') ? 'pair' : directives.pair.name} ${sign}`] : []),
    ...(directives.length ? [`${mm(directives.length.target)} ±${mm(directives.length.tolerance)}`] : []),
  ].join(' · ') + (directives.length ? ' mm' : '');
}
