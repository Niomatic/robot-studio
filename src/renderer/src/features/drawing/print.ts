import { sheetSvg } from '@core/drawing/svg';
import type { Sheet } from '@core/drawing/types';

/**
 * Prints a sheet at its real size (brief 211): the sheet's own SVG, in millimetres, alone on a page of its paper, through
 * the system's print dialog — a frame of its own, so the window around it is not printed.
 */
export function printSheet(sheet: Sheet, title: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', visibility: 'hidden' });
  const safe = title.replace(/[<>&"]/g, '');
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${safe}</title><style>@page { size: ${sheet.width}mm ${sheet.height}mm; margin: 0 } html, body { margin: 0; padding: 0 } svg { display: block; width: ${sheet.width}mm; height: ${sheet.height}mm }</style></head><body>${sheetSvg(sheet)}</body></html>`;
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
    // Taken away once the dialog has had the page; a print that is still being spooled keeps its own copy.
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}
