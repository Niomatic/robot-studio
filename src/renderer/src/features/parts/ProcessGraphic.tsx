import type { ReactNode } from 'react';
import type { ManufacturingProcess } from '@core/types';

const GRAPHICS: Record<ManufacturingProcess, ReactNode> = {
  '3d-print': <>
    <path d="M33 77 79 94 133 75 88 59Z" fill="currentColor" fillOpacity=".07" stroke="none" />
    <path d="M40 71V22l55-11 26 13v47M40 22l26 13 55-11M66 35v47M40 71l26 12 55-12M95 11v49" opacity=".4" />
    <path d="M40 22v49l26 12V35ZM66 35l55-11v47L66 83Z" fill="currentColor" fillOpacity=".035" stroke="none" />
    <path d="m45 65 43-10 27 12-43 12Z" fill="var(--bg-1)" />
    <path d="m71 69 17-4 14 6-17 4ZM71 65l17-4 14 6M71 61l17-4 14 6M71 57l17-4 14 6M71 57v12M102 63v8M85 63v12" />
    <path d="m48 41 59-12M48 45l59-12" opacity=".6" />
    <path d="m79 33 11-2 7 4v10l-11 3-7-4Z" fill="var(--bg-1)" />
    <path d="m79 33 7 4 11-2M86 37v11m-1 0 3 6 3-7" />
    <path d="M49 28v5m7-3v5M107 57v6m5-7v6" opacity=".4" />
    <path d="M29 37v22m-3-19 3-3 3 2m-6 17 3 3 3-1M75 88l27-6" strokeDasharray="2 4" opacity=".45" />
  </>,
  cnc: <>
    <path d="m25 78 61 18 53-21-62-16Z" fill="currentColor" fillOpacity=".07" stroke="none" />
    <path d="m33 66 47-12 52 16-47 17Z" fill="currentColor" fillOpacity=".07" />
    <path d="M33 66v9l52 16 47-17v-4M85 87v4M43 69l44 13m-34-16 44 13m-34-15 44 12" opacity=".45" />
    <path d="M43 63V22l20-5 17 7v32M43 22l17 7 20-5M60 29v34" fill="currentColor" fillOpacity=".05" />
    <path d="m60 29 31-8 19 8-31 9Z" fill="var(--bg-1)" />
    <path d="M60 29v10l19 9 31-9V29M79 38v10" />
    <path d="m84 41 15-4v11l-15 4Zm3 10v8l5 2 5-4v-8M92 61v7m-3-5 6 3" />
    <path d="m69 67 22-7 20 7-22 7Z" fill="var(--bg-1)" />
    <path d="M69 67v8l20 7 22-8v-7M89 74v8M78 67l13-4 11 4-13 4Z" />
    <path d="m113 53 4-2m-2 8 5 1m-10-12 1-4m-8 13 3-1" opacity=".65" />
    <path d="M119 24v19m-3-16 3-3 3 1m-6 16 3 2 3-3" strokeDasharray="2 4" opacity=".45" />
  </>,
  'laser-cut': <>
    <path d="m23 77 64 17 55-20-64-16Z" fill="currentColor" fillOpacity=".07" stroke="none" />
    <path d="m29 67 56-17 54 17-56 19Z" fill="currentColor" fillOpacity=".05" />
    <path d="M29 67v6l54 18 56-19v-5M83 86v5M42 70l57-17m-44 21 56-17m-44 21 56-17" opacity=".35" />
    <path d="m43 66 42-12 40 13-42 14Z" fill="var(--bg-1)" />
    <path d="m64 65 20-6 16 5v6l-20 6-16-5Z" strokeDasharray="3 3" opacity=".7" />
    <path d="M39 56V26l51-13 37 13v31M39 26l37 14 51-14M76 40v8" opacity=".5" />
    <path d="m65 34 14-4 12 4-14 4Z" fill="var(--bg-1)" />
    <path d="M65 34v11l12 5 14-5V34M77 38v12m-6-2 5 9 8-9" />
    <path d="M76 57v10m0 0 3-1m-3 1-3-1m3 1 1 3m-5-8-3-2m12 1 4-3" />
    <path d="M110 37 95 41m12-1 3-3-4-1" strokeDasharray="2 4" opacity=".45" />
  </>,
  'sheet-metal': <>
    <path d="m26 78 60 17 52-20-60-16Z" fill="currentColor" fillOpacity=".07" stroke="none" />
    <path d="m35 65 39-12 40 13-39 14Z" fill="currentColor" fillOpacity=".05" strokeDasharray="3 4" opacity=".55" />
    <path d="M52 70V34l38-12v36l25 9-39 13Z" fill="currentColor" fillOpacity=".08" />
    <path d="m52 34 4 2 38-12-4-2M56 36v35l20 7 36-12M90 58l4-1V24M56 71l38-14m-4 1 22 8v4L76 83l-24-9v-4M76 78v5" />
    <ellipse cx="70" cy="43" rx="4" ry="5" transform="rotate(18 70 43)" />
    <ellipse cx="85" cy="69" rx="5" ry="2" transform="rotate(-17 85 69)" />
    <path d="M109 28c12 8 14 18 8 27m-3-7 3 7 7-3" opacity=".65" />
    <path d="m34 29 9-3m-6 0-3 3 3 1M35 38v20" strokeDasharray="2 4" opacity=".45" />
  </>,
  pcb: <>
    <path d="m24 77 63 18 54-21-63-16Z" fill="currentColor" fillOpacity=".07" stroke="none" />
    <path d="m30 61 56-18 47 16-56 20Z" fill="currentColor" fillOpacity=".07" />
    <path d="M30 61v8l47 17 56-20v-7M77 79v7" />
    <path d="m42 62 14-5 15 5 15-5m-40 12 15-5 14 5 18-6m-11 9 11-4 11 4 15-5M82 51l18 6 16-5" opacity=".65" />
    <path d="m62 44 25-8 20 7-25 8Z" fill="var(--bg-1)" />
    <path d="M62 44v12l20 7 25-9V43M82 51v12" fill="currentColor" fillOpacity=".08" />
    <path d="m66 58-6 2m13 0-6 2m13 1-6 2m16-4 4 2m3-5 4 2m3-5 4 2" />
    <ellipse cx="42" cy="63" rx="2.5" ry="1.2" /><ellipse cx="119" cy="61" rx="2.5" ry="1.2" />
    <path d="m65 26 22-7 19 7M87 19v11m-5-4 5 4 5-4" strokeDasharray="2 4" opacity=".5" />
  </>,
  other: <>
    <path d="m29 77 57 18 49-20-56-16Z" fill="currentColor" fillOpacity=".07" stroke="none" />
    <path d="m46 49 36-13 35 13-36 14Z" fill="currentColor" fillOpacity=".06" />
    <path d="M46 49v29l35 13 36-14V49M81 63v28" fill="currentColor" fillOpacity=".035" />
    <path d="m46 49 35 14 36-14M64 42l36 14v12l-10 4V60L55 46" />
    <path d="M71 18a11 11 0 0 0-3 18L53 51l7 7 15-15a11 11 0 0 0 13-16l-7 7-7-2-2-7 7-7a11 11 0 0 0-8 0Z" fill="var(--bg-1)" />
    <path d="m59 51 2 2M91 79l15-6m-15 0 9-3" opacity=".55" />
  </>,
};

/** Small technical illustrations, drawn once as vectors and colored by the surrounding process card. */
export function ProcessGraphic({ process, className }: { process: ManufacturingProcess; className?: string }) {
  return <svg className={className} viewBox="0 0 160 100" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{GRAPHICS[process]}</svg>;
}

const ICONS: Record<ManufacturingProcess, ReactNode> = {
  '3d-print': <><path d="M4 20V4h16v16M3 20h18M4 8h16M10 8v5l2 3 2-3V8M8 20v-3h8v3" /></>,
  cnc: <><path d="M5 20V4h7v4h7v5M12 8v5h8M16 13v3m-2 1h4v3H9v-3h2M3 20h19" /></>,
  'laser-cut': <><path d="M4 20V5h16v8M4 8h16M10 8v4l2 3 2-3V8M12 15v3M3 20h18m-4-5 2-1m-3 4 3 1m-9-1-2 1" /></>,
  'sheet-metal': <><path d="m5 7 8-3 2 1v9l6 2v2l-9 3-7-3ZM5 7l2 1 8-3M7 8v9l6 2 8-3m-8 3v2M10 10v3m8-9 3 3-3 3" /></>,
  pcb: <><path d="m3 8 10-4 8 4v9l-10 4-8-4ZM3 8l8 4 10-4m-10 4v9m-5-5 3 1m7-4 2-1M9 6l8 4M7 10v3" /></>,
  other: <><path d="M14 4a5 5 0 0 0-6 6l-5 5 6 6 5-5a5 5 0 0 0 6-6l-4 4-5-5 4-4ZM6 16l2 2" /></>,
};

export function ProcessIcon({ process, size = 20 }: { process: ManufacturingProcess; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{ICONS[process]}</svg>;
}
