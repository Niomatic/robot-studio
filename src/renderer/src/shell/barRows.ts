import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

/** Room kept between the places and the brand on one side, the pills on the other. */
const BREATH = 16;

/** The class on the root that gives the places a row of their own (`--topbar-h` follows it, shell.css). */
const TWO_ROWS = 'topbar-two-rows';

/** How wide a part of the bar is when nothing squeezes it: its first child's left edge to its last child's right edge, and its padding. */
function natural(part: Element): number {
  const first = part.firstElementChild;
  const last = part.lastElementChild;
  if (!first || !last) return 0;
  const style = getComputedStyle(part);
  return last.getBoundingClientRect().right - first.getBoundingClientRect().left + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
}

/**
 * One row when the brand, the places and the pills fit side by side; else the places get a row of their own, so a name is
 * never dropped and nothing runs into anything (brief 39). Measured, not a breakpoint: the project's name and what the pills
 * say decide it with the window's width. The widest the bar has needed since the window last changed size is kept, so a
 * pill that grows and shrinks again does not move everything under the bar up and down; resizing the window measures afresh.
 */
export function useBarRows(bar: RefObject<HTMLElement | null>): void {
  const widest = useRef(0);
  const fit = useCallback(
    (fresh = false) => {
      const el = bar.current;
      if (!el) return;
      const style = getComputedStyle(el);
      let need = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2 * BREATH;
      for (const part of el.children) need += natural(part);
      widest.current = fresh ? need : Math.max(widest.current, need);
      document.documentElement.classList.toggle(TWO_ROWS, widest.current > el.clientWidth);
    },
    [bar],
  );

  // After every render: the place shown is in bold, and a place in a window of its own carries a mark.
  useLayoutEffect(() => fit());

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const resized = () => fit(true);
    window.addEventListener('resize', resized);
    // The pills and the project's name change by themselves. Their size does not depend on the rows, so a switch never re-triggers this.
    const watch = new ResizeObserver(() => fit());
    el.querySelectorAll('.brand > *, .status').forEach((e) => watch.observe(e));
    return () => {
      window.removeEventListener('resize', resized);
      watch.disconnect();
      document.documentElement.classList.remove(TWO_ROWS);
    };
  }, [bar, fit]);
}
