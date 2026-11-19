import './spotlight.css';

/**
 * A thing shown from elsewhere on a flat drawing (briefs 173, 183): a ring round it that sends out three waves, then fades, so the
 * eye finds it on a crowded sheet — a symbol on the schematic, a footprint on the PCB. `box` and `pad` are in the drawing's own
 * units (sheet units, millimetres); the strokes stay the same width on screen at any zoom.
 */
export function Spotlight({ box, pad, done }: { box: { x0: number; y0: number; x1: number; y1: number }; pad: number; done(): void }) {
  const x = box.x0 - pad, y = box.y0 - pad, width = box.x1 - box.x0 + pad * 2, height = box.y1 - box.y0 + pad * 2;
  const rect = { x, y, width, height, rx: pad * .8 };
  return <g className="spotlight" aria-hidden="true">
    <rect className="fill" {...rect} />
    <rect className="wave" {...rect} />
    <rect className="ring" {...rect} onAnimationEnd={done} />
  </g>;
}
