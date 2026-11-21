import { afterEach, expect, it, vi } from 'vitest';
import { exchangeRateReader } from './exchangeRates';

const quote = { base: 'EUR', quote: 'USD', date: '2026-11-20', rate: 1.2 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('fetches only public reference rates and shares concurrent and recent results', async () => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(100_000);
  const fetch = vi.fn(async () => Response.json([quote, { ...quote, quote: 'GOLD' }]));
  vi.stubGlobal('fetch', fetch);
  const read = exchangeRateReader();
  const results = await Promise.all([read(), read()]);
  const expected = { rates: { USD: { rate: 1.2, date: '2026-11-20' } } };
  expect(results).toEqual([expected, expected]);
  expect(await read()).toEqual(expected);
  expect(fetch).toHaveBeenCalledExactlyOnceWith('https://api.frankfurter.dev/v2/rates?base=EUR', {
    signal: expect.any(AbortSignal), redirect: 'error',
  });
  now.mockReturnValue(100_000 + 6 * 60 * 60 * 1000);
  await read();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('rejects invalid rates and can retry after a failed request', async () => {
  const fetch = vi.fn(async () => Response.json([quote]))
    .mockResolvedValueOnce(Response.json([{ ...quote, rate: 0 }]))
    .mockRejectedValueOnce(new Error('Offline'));
  vi.stubGlobal('fetch', fetch);
  const read = exchangeRateReader();
  await expect(read()).rejects.toThrow('Could not load exchange rates from Frankfurter.');
  await expect(read()).rejects.toThrow('Could not load exchange rates from Frankfurter.');
  expect(await read()).toHaveProperty('rates.USD.rate', 1.2);
  expect(fetch).toHaveBeenCalledTimes(3);
});
