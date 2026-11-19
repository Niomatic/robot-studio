import { describe, expect, it } from 'vitest';
import { bandColor, bandRadius, bandSag, pullWords, tensionOf } from './grabModel';

describe('the elastic band as it is drawn (brief 198)', () => {
  it('thins as it stretches, and sags only while slack', () => {
    expect(bandRadius(10)).toBe(2.6);
    expect(bandRadius(240)).toBeLessThan(bandRadius(120));
    expect(bandRadius(100000)).toBe(0.9);
    expect(bandSag(200, 0)).toBeCloseTo(44);
    expect(bandSag(200, 1)).toBe(0);
    expect(bandSag(200, 3)).toBe(0);
  });

  it('goes from cool to hot as it pulls harder', () => {
    expect(bandColor(0)).toEqual([0.36, 0.72, 0.96]);
    expect(bandColor(1)).toEqual([0.95, 0.66, 0.23]);
    expect(bandColor(9)).toEqual([0.95, 0.33, 0.35]);
    const half = bandColor(0.5);
    expect(half[0]).toBeGreaterThan(0.36);
    expect(half[0]).toBeLessThan(0.95);
  });

  it('says the pull in newtons and against the robot’s weight', () => {
    expect(tensionOf(12, 24)).toBe(0.5);
    expect(pullWords(12.26, 24.5)).toEqual({ force: '12 N', share: '50 % of its weight' });
    expect(pullWords(3.14, 24.5)).toEqual({ force: '3.1 N', share: '13 % of its weight' });
    expect(pullWords(49, 24.5)).toEqual({ force: '49 N', share: '2.0× its weight' });
    expect(pullWords(0.5, 24.5).share).toBe('slack');
  });
});
