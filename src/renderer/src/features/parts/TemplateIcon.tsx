import type { ReactNode } from 'react';

const SHAPES: Record<string, ReactNode> = {
  stock_block: <><path d="m3 8 9-4 9 4-9 4-9-4Zm0 0v8l9 4 9-4V8m-9 4v8" /></>,
  slotted_plate: <><path d="m3 10 8-5 10 5-8 6-10-5ZM3 11v4l10 5 8-6v-4m-8 6v4" /><path d="M9 10c-1.2-.6-.4-1.6.6-1.3l5 2.2c1.2.6.4 1.6-.6 1.3L9 10Z" /></>,
  bent_flange: <><path d="M4 5v8q0 2 2 3l8 4 6-3v-2l-7-4q-1-.6-1-2V2L4 5Zm0 0 2 1 6-4M6 6v6q0 2 2 3l6 3 6-3m-6 3v2" /></>,
  plate: <><path d="m3 10 8-5 10 5-8 6-10-5ZM3 11v4l10 5 8-6v-4M13 16v4" /><circle cx="11" cy="9" r=".7" /><circle cx="16" cy="11" r=".7" /></>,
  l_bracket: <><path d="M5 13V5l6-2v8l9 4v3l-7 3-8-4ZM5 5l3 2 3-4M8 7v8l5 3 7-3M13 18v3" /><path d="M9 10v2m6 3 2 1" /></>,
  nema17_mount: <><path d="M4 16V6l9-3 3 2v10l5 2-9 4-8-3ZM4 6l3 2 9-3M7 8v10m5 3v-3" /><ellipse cx="11.5" cy="11.5" rx="2.5" ry="3.5" /></>,
  disc: <><ellipse cx="12" cy="10" rx="9" ry="5" /><ellipse cx="12" cy="10" rx="3" ry="1.8" /><path d="M3 10v4c0 3 5 5 9 5s9-2 9-5v-4" /><path d="m7 9 1-1m8 4 1-1" /></>,
  shaft: <><path d="m6 17 11-11m-7 15L21 10M5 16c-4-2-3-6 0-6s9 7 6 10c-2 2-4 0-6-4ZM17 6c-3-3 0-5 2-3s5 5 2 7" /></>,
  spacer: <><ellipse cx="12" cy="7" rx="7" ry="4" /><ellipse cx="12" cy="7" rx="3" ry="1.7" /><path d="M5 7v10c0 2 3 4 7 4s7-2 7-4V7M9 7v6m6-6v6" /></>,
  spur_gear: <><path d="m10 3 1 3h2l1-3 3 2-1 3 2 2 3-1 1 4-3 1-1 2 2 2-3 3-2-2-2 1-1 3-4-1v-3l-2-1-3 1-2-4 3-1v-3l-2-1 2-3 3 1 2-1V3Z" /><circle cx="12" cy="13" r="3" /></>,
  wheel: <><ellipse cx="11" cy="12" rx="7" ry="9" /><ellipse cx="11" cy="12" rx="3" ry="4" /><path d="M11 3h4c4 0 7 4 7 9s-3 9-7 9h-4M18 6l2-1m-1 7h3m-4 6 2 1M11 8v8M8 12h6" /></>,
};

/** Shape cues for the existing templates; the preview remains the actual part geometry. */
export function TemplateIcon({ templateId, size = 22 }: { templateId: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{SHAPES[templateId] ?? SHAPES.plate}</svg>;
}
