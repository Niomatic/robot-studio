export interface PurchaseEstimate {
  /** Approximate amount per part, or per metre of wire stock. */
  amount: number;
  currency: string;
  sourceUrl: string;
  /** When the source showed this price, as YYYY-MM-DD. */
  checkedAt?: string;
}

export interface PurchaseDetails {
  url?: string;
  estimate?: PurchaseEstimate;
}

export interface PartPurchase extends PurchaseDetails {
  moduleId: string;
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export function purchaseUrl(value: unknown): string {
  const address = typeof value === 'string' ? value.trim() : '';
  if (/^https?:\/\//i.test(address) && !/[\s\x00-\x1f\x7f\\]/.test(address)) {
    try {
      const url = new URL(address);
      if (!url.username && !url.password) return url.href;
    } catch {
      // Report malformed and unsupported URLs the same way.
    }
  }
  throw new Error('Purchase links and price sources must be HTTP or HTTPS URLs without credentials.');
}

export function purchaseEstimate(value: unknown): PurchaseEstimate {
  if (!record(value) || typeof value.amount !== 'number' || !Number.isFinite(value.amount) || value.amount < 0) {
    throw new Error('A price estimate needs a finite, non-negative unit amount.');
  }
  const currency = typeof value.currency === 'string' ? value.currency.trim().toUpperCase() : '';
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('A price estimate needs a three-letter currency code, such as USD or AED.');
  const sourceUrl = purchaseUrl(value.sourceUrl);
  const checkedAt = value.checkedAt;
  if (checkedAt !== undefined) {
    if (typeof checkedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(checkedAt)) throw new Error('The price check date must be YYYY-MM-DD.');
    const date = new Date(checkedAt);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== checkedAt) throw new Error('The price check date must be a valid calendar date.');
  }
  return { amount: value.amount, currency, sourceUrl, ...(checkedAt ? { checkedAt } : {}) };
}

/** Older projects have no entries. Keep valid links even when saved estimate data is incomplete. */
export function normalizePurchases(value: unknown): PartPurchase[] {
  const purchases = new Map<string, PartPurchase>();
  if (!Array.isArray(value)) return [];
  for (const item of value) {
    if (!record(item) || typeof item.moduleId !== 'string' || !item.moduleId.trim()) continue;
    const entry: PartPurchase = { moduleId: item.moduleId };
    if (item.url !== undefined) {
      try { entry.url = purchaseUrl(item.url); } catch { /* Skip the invalid link. */ }
    }
    if (item.estimate !== undefined) {
      try { entry.estimate = purchaseEstimate(item.estimate); } catch { /* Skip the incomplete estimate. */ }
    }
    if (entry.url || entry.estimate) purchases.set(entry.moduleId, entry);
  }
  return [...purchases.values()];
}
