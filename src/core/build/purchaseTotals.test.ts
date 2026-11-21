import { expect, it } from 'vitest';
import type { PurchaseDetails } from '../purchases';
import type { BuyLine, WireCut } from './plan';
import { convertPurchaseTotal, purchaseTotals } from './purchaseTotals';

const estimate = (amount: number, currency: string): PurchaseDetails => ({
  estimate: { amount, currency, sourceUrl: 'https://example.com/item' },
});
const part = (quantity: number, purchase?: PurchaseDetails): BuyLine => ({
  moduleId: 'test.part', name: 'Part', group: 'electronics', quantity, refs: [], purchase,
});
const wire = (lengths_mm: number[], purchase?: PurchaseDetails): WireCut => ({
  moduleId: 'test.wire', name: 'Wire', refs: [], lengths_mm,
  total_mm: lengths_mm.reduce((total, length) => total + length, 0), purchase,
});

it('groups quantity and metre costs by currency and counts missing prices by row', () => {
  const summary = purchaseTotals({
    buy: [part(4, estimate(2.75, 'USD')), part(2, estimate(10, 'EUR')), part(12, { url: 'https://example.com/screw' }), part(3, estimate(0, 'GBP'))],
    wires: [wire([250, 1250], estimate(4, 'USD')), wire([1000]), wire([0, 750], estimate(2, 'EUR')), wire([0], estimate(5, 'AED'))],
  });
  expect(summary).toEqual({
    totals: [{ currency: 'EUR', amount: 21.5 }, { currency: 'GBP', amount: 0 }, { currency: 'USD', amount: 17 }],
    unpriced: 2, totalLines: 8, pendingWireKinds: 2,
  });
});

it('distinguishes an unavailable estimate from an amount outside the numeric range', () => {
  expect(purchaseTotals({ buy: [part(2)], wires: [] }).totals).toEqual([]);
  expect(purchaseTotals({ buy: [part(2, estimate(Number.MAX_VALUE, 'JPY'))], wires: [] }).totals)
    .toEqual([{ currency: 'JPY', amount: null }]);
});

it('converts all the priced subtotals into the selected currency', () => {
  const totals = [{ currency: 'EUR', amount: 10 }, { currency: 'USD', amount: 11 }, { currency: 'GBP', amount: 8 }];
  const rates = {
    USD: { rate: 1.1, date: '2026-11-20' },
    GBP: { rate: 0.8, date: '2026-11-19' },
    AED: { rate: 4, date: '2026-11-20' },
  };
  expect(convertPurchaseTotal(totals, 'AED', rates)).toEqual({ status: 'ready', amount: 120, dates: ['2026-11-19', '2026-11-20'] });
  expect(convertPurchaseTotal(totals, 'USD', rates)).toMatchObject({ status: 'ready', amount: 33 });
  expect(convertPurchaseTotal(totals, 'EUR', rates)).toMatchObject({ status: 'ready', amount: 30 });
});

it('never labels a partial conversion as the total, and works without a rate for matching currencies', () => {
  const totals = [{ currency: 'USD', amount: 11 }, { currency: 'EUR', amount: 8 }];
  expect(convertPurchaseTotal(totals, 'USD')).toEqual({ status: 'missing', currencies: ['USD'] });
  expect(convertPurchaseTotal(totals, 'GBP')).toEqual({ status: 'missing', currencies: ['GBP', 'USD'] });
  expect(convertPurchaseTotal(totals.slice(0, 1), 'USD')).toEqual({ status: 'ready', amount: 11, dates: [] });
  expect(convertPurchaseTotal([{ currency: 'USD', amount: null }], 'USD')).toEqual({ status: 'out-of-range' });
});
