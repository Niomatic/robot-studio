/**
 * Windows of their own where there is no desktop shell to make them: the studio in a
 * plain browser tab opens a browser window on the same page, with what it shows in its
 * address. The desktop app never comes here — its shell opens real windows (brief 115).
 */
const opened = new Map<string, Window>();

/** Opens the window of a view (where it was dropped, when it was), or brings forward the one this page opened before. */
export function openPopup(key: string, at?: { x: number; y: number }): void {
  const known = opened.get(key);
  if (known && !known.closed) return known.focus();
  const url = new URL(window.location.href);
  url.searchParams.set('view', key);
  const place = at ? `,left=${Math.round(at.x - 160)},top=${Math.round(at.y - 22)}` : '';
  const win = window.open(url, key, `popup,width=1240,height=820${place}`);
  if (win) opened.set(key, win);
}
