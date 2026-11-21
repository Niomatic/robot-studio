import { z } from 'zod';
import type { ExchangeRates } from '@core/build';

const SOURCE = 'https://api.frankfurter.dev/v2/rates?base=EUR';
const FRESH_MS = 6 * 60 * 60 * 1000;
const MAX_RESPONSE_CHARS = 256_000;
const quoteRate = z.object({
  base: z.literal('EUR'),
  quote: z.string().regex(/^[A-Z]{3}$/),
  rate: z.number().positive(),
  date: z.iso.date(),
});

async function fetchRates(): Promise<{ rates: ExchangeRates }> {
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(5000), redirect: 'error' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.text();
    if (body.length > MAX_RESPONSE_CHARS) throw new Error('Response is too large');
    const rows: unknown = JSON.parse(body);
    if (!Array.isArray(rows)) throw new Error('Expected a list of rates');
    const rates: Record<string, { rate: number; date: string }> = {};
    for (const row of rows) {
      // The provider also publishes rates for commodities and other non-currency assets.
      const parsed = quoteRate.safeParse(row);
      if (!parsed.success) continue;
      const { quote, rate, date } = parsed.data;
      rates[quote] = { rate, date };
    }
    if (!Object.keys(rates).length) throw new Error('No currency rates found');
    return { rates };
  } catch {
    throw new Error('Could not load exchange rates from Frankfurter.');
  }
}

export function exchangeRateReader() {
  type Rates = Awaited<ReturnType<typeof fetchRates>>;
  let cached: { value: Rates; expiresAt: number } | undefined;
  let pending: Promise<Rates> | undefined;

  return () => {
    if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
    return pending ??= fetchRates().then((value) => {
      cached = { value, expiresAt: Date.now() + FRESH_MS };
      return value;
    }).finally(() => { pending = undefined; });
  };
}
