import { describe, expect, it } from 'vitest';
import { normalizePcbRoutingRules } from './pcbRoutingRules';
import { directiveText, netDirectives, pairPartners, polarity, withLength, withoutPair, withPair } from './schematicDirectives';
import type { Net } from './types';

const net = (id: string, name: string): Net => ({ id, name, nodes: [] });
const nets = [net('N1', 'USB_DP'), net('N2', 'USB_DN'), net('N3', 'CLK+'), net('N4', 'CLK-'), net('N5', 'GND'), net('N6', 'SDA')];
const supply = (item: Net) => item.name === 'GND';
const size = { width: .2, gap: .15, viaGap: .2 };

describe('directives on the sheet (brief 166, S3)', () => {
  it('reads a pair\'s half from its name', () => {
    expect(polarity('USB_DP')).toEqual({ base: 'USB', sign: 'p', sure: true });
    expect(polarity('USB_DM')).toEqual({ base: 'USB', sign: 'n', sure: true });
    expect(polarity('CLK-')).toEqual({ base: 'CLK', sign: 'n', sure: true });
    expect(polarity('LVDS_N')).toEqual({ base: 'LVDS', sign: 'n', sure: true });
    // A bare last P or N is only a guess: TXP is a half, ESP is not.
    expect(polarity('TXP')).toEqual({ base: 'TX', sign: 'p', sure: false });
    expect(polarity('SDA')).toBeNull();
    expect(polarity('GND')).toBeNull();
  });

  it('offers the other half of a name first, never a supply or a net already paired', () => {
    expect(pairPartners(nets, 'N1', undefined, supply).map((item) => item.name)).toEqual(['USB_DN', 'CLK-', 'CLK+', 'SDA']);
    const { routing } = withPair(undefined, nets[2], nets[3], size);
    expect(pairPartners(nets, 'N1', routing, supply).map((item) => item.name)).toEqual(['USB_DN', 'SDA']);
    // Two lines between the same two parts come first: a UART's TX and RX.
    const uart = [{ ...net('T', 'ESP_TO_PI'), nodes: [{ partId: 'U1', pinId: 'TX' }, { partId: 'U2', pinId: 'RX' }] }, { ...net('R', 'PI_TO_ESP'), nodes: [{ partId: 'U2', pinId: 'TX' }, { partId: 'U1', pinId: 'RX' }] }, { ...net('C', 'I2C_SCL'), nodes: [{ partId: 'U1', pinId: 'SCL' }, { partId: 'S2', pinId: 'SCL' }] }];
    expect(pairPartners(uart, 'T', undefined, supply).map((item) => item.name)).toEqual(['PI_TO_ESP', 'I2C_SCL']);
  });

  it('makes a pair the PCB\'s router reads: its halves by their names, its name their base, its targets with it', () => {
    // Asked from the negative half, the positive one is still the net that says +.
    const { routing, pair } = withPair(undefined, nets[1], nets[0], size);
    expect(pair).toEqual({ id: 'DP1', name: 'USB', positiveNetId: 'N1', negativeNetId: 'N2', ...size });
    expect(normalizePcbRoutingRules(routing)).toEqual(routing);
    expect(() => withPair(routing, nets[0], nets[5], size)).toThrow(/one pair at most/);
    // A length on a paired net is the pair's.
    const long = withLength(routing, 'N2', { target: 50, tolerance: 1 });
    expect(long.pairTargets).toEqual([{ pairId: 'DP1', length: { target: 50, tolerance: 1 } }]);
    expect(netDirectives(long, 'N2')).toEqual({ pair: { id: 'DP1', name: 'USB', sign: 'n', partnerId: 'N1' }, length: { target: 50, tolerance: 1 } });
    expect(directiveText(netDirectives(long, 'N2')!)).toEqual(['USB −', '50 ±1 mm']);
    expect(withLength(long, 'N1', null).pairTargets).toEqual([]);
    // Out of the pair, its targets go with it.
    const apart = withoutPair(long, 'N1');
    expect(apart.pairs).toEqual([]);
    expect(apart.pairTargets).toEqual([]);
    // Two names with no common base: named after both.
    expect(withPair(undefined, nets[5], nets[1], size).pair).toMatchObject({ name: 'SDA/USB_DN', positiveNetId: 'N6', negativeNetId: 'N2' });
    // A name that only ends in P is not taken for a positive half: the UART pair of the hexapod.
    expect(withPair(undefined, net('A', 'ESP_TO_PI'), net('B', 'PI_TO_ESP'), size).pair).toMatchObject({ name: 'ESP_TO_PI/PI_TO_ESP', positiveNetId: 'A', negativeNetId: 'B' });
    expect(withPair(undefined, net('A', 'TXN'), net('B', 'TXP'), size).pair).toMatchObject({ name: 'TX', positiveNetId: 'B', negativeNetId: 'A' });
  });

  it('sets a single net\'s length, and says so', () => {
    const routing = withLength(undefined, 'N6', { target: 120.5, tolerance: .25 });
    expect(routing.lengthTargets).toEqual([{ netId: 'N6', target: 120.5, tolerance: .25 }]);
    expect(directiveText(netDirectives(routing, 'N6')!)).toEqual(['120.5 ±0.25 mm']);
    expect(netDirectives(withLength(routing, 'N6', null), 'N6')).toBeNull();
  });
});
