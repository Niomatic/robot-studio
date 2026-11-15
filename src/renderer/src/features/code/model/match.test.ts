import { describe, expect, it } from 'vitest';
import { matchRange, matchScore } from './match';

describe('matching what is typed in a search popup', () => {
  it('ranks the start of a name over a word in it, over anywhere, over letters in order', () => {
    expect(matchScore('leg', 'legIK')).toBeGreaterThan(matchScore('leg', 'bodyToLeg'));
    expect(matchScore('leg', 'bodyToLeg')).toBeGreaterThan(matchScore('eg', 'bodyToLeg'));
    expect(matchScore('stride', 'MAX_STRIDE_MM')).toBe(4);
    expect(matchScore('gik', 'legIK')).toBe(3);
    expect(matchScore('lIK', 'legIK')).toBe(1);
    expect(matchScore('xyz', 'legIK')).toBe(0);
    expect(matchScore('msm', 'MAX_STRIDE_MM')).toBe(1);
    // Letters that are in the name but start none of its words do not match.
    expect(matchScore('leg', 'Fold All Regions')).toBe(0);
  });

  it('says where the typed text stands', () => {
    expect(matchRange('ide', 'bodyToLeg')).toBeNull();
    expect(matchRange('Leg', 'bodyToLeg')).toEqual([6, 9]);
  });
});
