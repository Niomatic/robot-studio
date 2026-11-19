import './sheetSpotlight.css';

/**
 * A part shown on its page from elsewhere (brief 173): a ring round its symbol that sends out three waves, then fades, so the
 * eye finds it on a crowded sheet. Sheet units; the strokes stay the same width on screen at any zoom.
 */
export function SheetSpotlight({ box, done }: { box: { x0: number; y0: number; x1: number; y1: number }; done(): void }) {
  const pad = 12, x = box.x0 - pad, y = box.y0 - pad, width = box.x1 - box.x0 + pad * 2, height = box.y1 - box.y0 + pad * 2;
  const rect = { x, y, width, height, rx: 10 };
  return <g className="sch-spotlight" aria-hidden="true">
    <rect className="fill" {...rect} />
    <rect className="wave" {...rect} />
    <rect className="ring" {...rect} onAnimationEnd={done} />
  </g>;
}
