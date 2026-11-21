import { useEffect, useId, useState } from 'react';
import { convertPurchaseTotal, purchaseTotals, type BuildPlan, type ExchangeRates } from '@core/build';
import { client } from '@/state/api';
import { BuyCurrencyPicker } from './BuyCurrencyPicker';
import { priceFormatter } from './PurchasePrice';

const currencyKey = 'build.buy.currency';
const commonCurrencies = ['AED', 'EUR', 'GBP', 'USD'];
const currencies = new Set(Intl.supportedValuesOf('currency'));
type RateStatus = { status: 'loading' | 'failed' } | { status: 'ready'; rates: ExchangeRates };

export function BuyCostSummary({ plan }: { plan: BuildPlan }) {
  const headingId = useId();
  const { totals, unpriced, totalLines, pendingWireKinds } = purchaseTotals(plan);
  const hasPrices = totals.length > 0;
  const [currency, setCurrency] = useState(() => {
    const defaultCurrency = totals.length === 1 ? totals[0].currency : 'USD';
    try {
      const saved = localStorage.getItem(currencyKey);
      return saved && /^[A-Z]{3}$/.test(saved) ? saved : defaultCurrency;
    } catch { return defaultCurrency; }
  });
  const [rateStatus, setRateStatus] = useState<RateStatus>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasPrices) return;
    let active = true;
    client.call<{ rates: ExchangeRates }>('build.exchangeRates').then(
      ({ rates }) => { if (active) setRateStatus({ status: 'ready', rates }); },
      () => { if (active) setRateStatus({ status: 'failed' }); },
    );
    return () => { active = false; };
  }, [hasPrices, attempt]);

  const rates = rateStatus.status === 'ready' ? rateStatus.rates : undefined;
  const options = [...new Set([
    currency, ...commonCurrencies, ...totals.map((total) => total.currency),
    ...Object.keys(rates ?? {}).filter((code) => currencies.has(code)),
  ])].sort();
  const converted = convertPurchaseTotal(totals, currency, rates);
  const dates = converted.status === 'ready' ? converted.dates : [];
  const rateDate = dates.length > 1 ? `${dates[0]} – ${dates.at(-1)}` : dates[0];
  const amount = converted.status === 'ready' ? priceFormatter(converted.amount, currency, 'total')
    .formatToParts(converted.amount).filter(({ type }) => type !== 'currency').map(({ value }) => value).join('').trim() : null;

  const chooseCurrency = (code: string) => {
    setCurrency(code);
    try { localStorage.setItem(currencyKey, code); } catch { /* The selection still works for this visit. */ }
  };

  return (
    <section className="buy-cost" aria-labelledby={headingId}>
      <div>
        <h2 id={headingId}>Estimated purchase cost</h2>
        <p>
          {unpriced} of {totalLines} {totalLines === 1 ? 'item' : 'items'} without a price
          {pendingWireKinds > 0 && ` · ${pendingWireKinds} ${pendingWireKinds === 1 ? 'wire type has' : 'wire types have'} cuts pending`}
        </p>
      </div>
      {hasPrices ? (
        <div className="buy-cost-controls">
          <div className="buy-cost-total">
            <div className="buy-cost-value">
              {amount !== null && <span aria-hidden="true">≈</span>}
              <BuyCurrencyPicker currency={currency} options={options} choose={chooseCurrency} />
              <div aria-live="polite">
                {amount !== null && <strong>{amount}</strong>}
                {converted.status === 'out-of-range' && <span className="buy-cost-message">Total out of range</span>}
                {converted.status === 'missing' && (
                  <span className="buy-cost-message">{rateStatus.status === 'loading' ? 'Getting exchange rates…' : rateStatus.status === 'failed'
                    ? 'Exchange rates unavailable' : `Missing exchange rates for ${converted.currencies.join(', ')}`}</span>
                )}
              </div>
            </div>
            {rateDate && <a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Reference rates · {rateDate}</a>}
          </div>
          {converted.status === 'missing' && rateStatus.status === 'failed' && (
            <button type="button" className="btn sm ghost" onClick={() => {
              setRateStatus({ status: 'loading' });
              setAttempt((value) => value + 1);
            }}>Retry</button>
          )}
        </div>
      ) : <span className="buy-cost-unavailable">No cost estimate yet</span>}
    </section>
  );
}
