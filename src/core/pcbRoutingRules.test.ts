import { expect, it } from 'vitest';
import { normalizePcbRoutingRules, validatePcbRoutingReferences } from './pcbRoutingRules';

const pair = { id: 'PAIR1', positiveNetId: 'N1', negativeNetId: 'N2', width: .25, gap: .15 };

it('normalizes explicit pair polarity and independent length/skew targets without name inference', () => {
  const value = { pairs: [pair], lengthTargets: [{ netId: 'N3', target: 80, tolerance: .2 }], pairTargets: [{ pairId: 'PAIR1', length: { target: 100, tolerance: .25 }, skew: { target: -.1, tolerance: .02 } }] };
  const before = structuredClone(value), result = normalizePcbRoutingRules(value);
  expect(result.pairs[0]).toEqual({ ...pair, name: 'PAIR1', viaGap: .15 });
  expect(result.pairTargets[0]).toEqual(value.pairTargets[0]);
  expect(() => validatePcbRoutingReferences(result, ['N1', 'N2', 'N3'])).not.toThrow();
  result.pairs[0].gap = .3; expect(value).toEqual(before);
  expect(normalizePcbRoutingRules({})).toEqual({ pairs: [], lengthTargets: [], pairTargets: [] });
});

it('rejects ambiguous membership, foreign references, invalid bounds and unknown rules', () => {
  for (const value of [
    { pairs: [pair, { ...pair, id: 'PAIR2', positiveNetId: 'N3' }] },
    { pairs: [pair, { ...pair, positiveNetId: 'N3', negativeNetId: 'N4' }] },
    { pairs: [{ ...pair, negativeNetId: 'N1' }] },
    { pairs: [{ ...pair, gap: NaN }] }, { pairs: [{ ...pair, width: 0 }] },
    { pairs: [pair], pairTargets: [{ pairId: 'missing', length: { target: 30, tolerance: .1 } }] },
    { pairs: [pair], pairTargets: [{ pairId: 'PAIR1' }] },
    { lengthTargets: [{ netId: 'N1', target: -1, tolerance: .1 }] },
    { lengthTargets: [{ netId: 'N1', target: 1, tolerance: -1 }] },
    { pairs: [pair], impedance: 90 },
  ]) expect(() => normalizePcbRoutingRules(value)).toThrow();
  const rules = normalizePcbRoutingRules({ pairs: [pair] });
  expect(() => validatePcbRoutingReferences(rules, ['N1'])).toThrow(/outside this board/);
});
