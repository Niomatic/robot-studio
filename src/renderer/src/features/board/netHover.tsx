import { useSyncExternalStore } from 'react';

/**
 * The net under the pointer on the 2D board (brief 176): its copper on every layer stands out, every other net's copper goes
 * grey. Kept out of React's state on purpose: the board's drawing is large and memoized, so a pointer that moves from one
 * net to another changes one style element and never draws the board again (section 5e).
 */
let hovered: string | null = null;
const listeners = new Set<() => void>();

export function setHoveredNet(netId: string | null): void {
  if (netId === hovered) return;
  hovered = netId;
  for (const listener of listeners) listener();
}

/**
 * The net of the copper under a point of the window: the first track, via or pad among everything there — not the topmost
 * element alone, for a module's body lies over the tracks that run under it and takes the pointer (brief 176).
 */
export function netAt(x: number, y: number): string | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const copper = element.closest('[data-hover-net]');
    if (copper) return copper.getAttribute('data-net-id') || null;
  }
  return null;
}

// One look under the pointer a frame, however fast it moves.
let frame = 0, pointer: [number, number] = [0, 0];
export function hoverAt(x: number, y: number): void {
  pointer = [x, y];
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; setHoveredNet(netAt(...pointer)); });
}
export function endHover(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  setHoveredNet(null);
}

const quoted = (value: string) => '"' + value.replace(/["\\]/g, (c) => '\\' + c) + '"';

/** The rules that grey every net but this one, and lift this one, on every layer. Pure. */
export function netHoverCss(netId: string): string {
  const net = `[data-net-id=${quoted(netId)}]`, other = `:not(${net})`, root = '.pcb-workspace svg';
  return [
    `${root} .trace${other} { stroke: var(--pcb-net-dimmed) !important; opacity: .45 !important; }`,
    `${root} .pcb-teardrop${other} { fill: var(--pcb-net-dimmed) !important; opacity: .45 !important; }`,
    `${root} [data-zone-fill]${other} { fill: var(--pcb-net-dimmed) !important; }`,
    `${root} [data-pad]${other} { opacity: .5 !important; }`,
    `${root} [data-pad]${other} .pad { fill: var(--pcb-net-dimmed) !important; stroke: none !important; }`,
    `${root} [data-via]${other} { opacity: .35 !important; }`,
    `${root} [data-via]${other} .via-ring { fill: var(--pcb-net-dimmed) !important; stroke: none !important; }`,
    `${root} .rats${other} { opacity: .06 !important; }`,
    `${root} [data-net-label]${other} { opacity: .2 !important; }`,
    `${root} ${net} { opacity: 1 !important; }`,
    `${root} .trace${net} { filter: brightness(1.25); }`,
    `${root} [data-pad]${net} .pad, ${root} [data-via]${net} .via-ring { stroke: var(--pcb-net-hover) !important; stroke-width: .16 !important; }`,
  ].join('\n');
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };

/** The rules of the net under the pointer, as a style element; nothing while no net is under it. */
export function NetHoverStyle() {
  const netId = useSyncExternalStore(subscribe, () => hovered);
  return netId ? <style data-net-hover={netId}>{netHoverCss(netId)}</style> : null;
}
