import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAnnotate } from './annotateStore';
import { haloAt, haloOfTarget, type Halo } from './haloRules';

const PAD = 4;

/** One halo on screen: a lit box, or the lit shapes themselves drawn over the place where they are. */
function draw(box: HTMLDivElement, shapes: SVGSVGElement, halo: Halo | null, drawn: { shapes: SVGGraphicsElement[] }): void {
  if (halo && 'box' in halo && halo.box.width > 0) {
    const { x, y, width, height } = halo.box;
    Object.assign(box.style, { display: 'block', left: `${x - PAD}px`, top: `${y - PAD}px`, width: `${width + 2 * PAD}px`, height: `${height + 2 * PAD}px` });
  } else box.style.display = 'none';
  const wanted = halo && 'shapes' in halo ? halo.shapes : [];
  // The same shapes as before keep their copies; only where they are on screen is written again — the place may have zoomed.
  if (wanted.length !== drawn.shapes.length || wanted.some((el, i) => el !== drawn.shapes[i])) {
    shapes.replaceChildren(...wanted.map((el) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.appendChild(el.cloneNode(true));
      return g;
    }));
    drawn.shapes = wanted;
  }
  wanted.forEach((el, i) => {
    const m = el.getScreenCTM();
    if (m) (shapes.children[i] as SVGGElement).setAttribute('transform', `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`);
  });
  shapes.style.display = wanted.length ? 'block' : 'none';
}

/**
 * What a click would pick, lit purple in a flat place while annotating (brief 209) — and what an open note is about, lit as long as
 * it is open, breathing. Measured once a frame while either is shown, so it follows the place as it zooms and scrolls.
 */
export function AnnotateHalo2D() {
  const mode = useAnnotate((s) => s.mode), composer = useAnnotate((s) => s.composer);
  const hoverBox = useRef<HTMLDivElement>(null), hoverShapes = useRef<SVGSVGElement>(null);
  const noteBox = useRef<HTMLDivElement>(null), noteShapes = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!mode && !composer) return;
    let pointer: { x: number; y: number } | null = null, frame = 0;
    const hoverDrawn = { shapes: [] as SVGGraphicsElement[] }, noteDrawn = { shapes: [] as SVGGraphicsElement[] };
    const move = (e: PointerEvent) => { pointer = e.buttons ? null : { x: e.clientX, y: e.clientY }; };
    const leave = () => { pointer = null; };
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const state = useAnnotate.getState();
      // While a note has words in it, it keeps what it is about: nothing else is offered.
      const offering = state.mode && !state.composer?.text.trim() && pointer;
      const hover = offering ? haloAt(document.elementFromPoint(pointer!.x, pointer!.y), pointer!.y) : null;
      if (hoverBox.current && hoverShapes.current) draw(hoverBox.current, hoverShapes.current, hover, hoverDrawn);
      const note = state.composer ? haloOfTarget(state.composer.target) : null;
      if (noteBox.current && noteShapes.current) draw(noteBox.current, noteShapes.current, note, noteDrawn);
    };
    window.addEventListener('pointermove', move, true);
    document.addEventListener('pointerleave', leave);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerleave', leave);
      for (const el of [hoverBox.current, noteBox.current]) if (el) el.style.display = 'none';
      for (const el of [hoverShapes.current, noteShapes.current]) if (el) { el.replaceChildren(); el.style.display = 'none'; }
    };
  }, [mode, !!composer]);

  return createPortal(
    <>
      <div ref={hoverBox} className="annotate-halo" style={{ display: 'none' }} />
      <svg ref={hoverShapes} className="annotate-halo-shapes" style={{ display: 'none' }} />
      <div ref={noteBox} className="annotate-halo editing" style={{ display: 'none' }} />
      <svg ref={noteShapes} className="annotate-halo-shapes editing" style={{ display: 'none' }} />
    </>,
    document.body,
  );
}
