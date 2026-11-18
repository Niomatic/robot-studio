import { useEffect, useMemo } from 'react';
import { CanvasTexture, DoubleSide, SRGBColorSpace } from 'three';
import type { PcbGraphic, PcbGraphicLayer } from '@core/pcbGraphics';
import type { Vec2 } from '@core/types';
import type { Board3DScene, SceneSilkMark } from './board3d';
import { boardPadOutline } from './boardGeometry';

/** Display finishes: bare copper as a silver finish, the bare laminate under an opening, the ink. Not a claimed process. */
const COLORS = { copper: '#cfcbb3', laminate: '#b8a46c' };
const INK = { white: '#eeeee4', black: '#1d1f22', yellow: '#e6cf45' } as const;
/** Roughness (green) and metalness (blue) of each, for three's maps. */
const PBR = { copper: 'rgb(0,72,220)', laminate: 'rgb(0,190,0)', ink: 'rgb(0,205,0)' };

type Painter = CanvasRenderingContext2D;

/** Paints the board's own artwork of one side (brief 155): the copper an opening bares, then the silkscreen around it. */
function paint(scene: Board3DScene, side: 'top' | 'bottom', hidden: PcbGraphicLayer[]) {
  const graphics = scene.graphics ?? [];
  const openings = hidden.includes(`${side}-mask`) ? [] : graphics.filter((graphic) => graphic.layer === `${side}-mask`);
  // A side the board prints no silkscreen on has none to show (brief 156).
  const printed = scene.silkscreen[side] && !hidden.includes(`${side}-silk`);
  const silk = printed ? graphics.filter((graphic) => graphic.layer === `${side}-silk`) : [];
  const outlines = printed ? (scene.footprintSilk ?? []).filter((item) => item.side === side).map((item) => item.outline) : [];
  const marks = printed ? (scene.footprintMarks ?? []).filter((item) => item.side === side).map((item) => item.mark) : [];
  if (!openings.length && !silk.length && !outlines.length && !marks.length) return null;
  // As fine as the review overlay's texture; the canvases that only stencil are let go once used.
  const scale = Math.min(20, 2048 / Math.max(scene.width, scene.height));
  const make = () => { const canvas = document.createElement('canvas'); canvas.width = Math.max(32, Math.round(scene.width * scale)); canvas.height = Math.max(32, Math.round(scene.height * scale)); const context = canvas.getContext('2d'); if (!context) throw new Error('The 3D board artwork needs a 2D canvas.'); return { canvas, context }; };
  const sx = (x: number) => (x + scene.width / 2) * scale, sy = (y: number) => (scene.height / 2 - (side === 'bottom' ? -y : y)) * scale;
  const at = ([x, y]: Vec2): Vec2 => [sx(x), sy(y)];
  const path = (context: Painter, points: Vec2[], close: boolean) => { context.beginPath(); points.forEach((point, i) => { const [x, y] = at(point); if (i) context.lineTo(x, y); else context.moveTo(x, y); }); if (close) context.closePath(); };
  const draw = (context: Painter, graphic: PcbGraphic, color: string) => {
    context.fillStyle = color; context.strokeStyle = color; context.lineWidth = Math.max(1, graphic.width * scale); context.lineCap = 'round'; context.lineJoin = 'round';
    const finish = (filled: boolean) => { if (filled) context.fill(); if (!filled || graphic.width > 0) context.stroke(); };
    switch (graphic.kind) {
      case 'line': path(context, graphic.points, false); context.stroke(); break;
      case 'polygon': path(context, graphic.points, true); finish(graphic.filled); break;
      case 'rect': path(context, [graphic.from, [graphic.to[0], graphic.from[1]], graphic.to, [graphic.from[0], graphic.to[1]]], true); finish(graphic.filled); break;
      case 'circle': { const [x, y] = at(graphic.center); context.beginPath(); context.arc(x, y, graphic.radius * scale, 0, Math.PI * 2); finish(graphic.filled); break; }
      case 'text': {
        // The bottom canvas is seen through the board turned over: its angles run the other way, as its texts read from below.
        const [x, y] = at(graphic.at);
        context.save(); context.translate(x, y); context.rotate((side === 'bottom' ? 1 : -1) * graphic.rotation * Math.PI / 180);
        context.font = `${graphic.width / graphic.height > .18 ? 700 : 500} ${graphic.height / .7 * scale}px "Segoe UI", sans-serif`;
        context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(graphic.text, 0, 0); context.restore();
      }
    }
  };
  // A footprint's marks (brief 168): its texts as long as KiCad writes them, aligned as KiCad aligns them.
  const mark = (context: Painter, item: SceneSilkMark, color: string) => {
    context.fillStyle = color;
    if (item.kind === 'fill') { path(context, item.points, true); context.fill(); return; }
    const [x, y] = at(item.at);
    if (item.kind === 'dot') { context.beginPath(); context.arc(x, y, item.radius * scale, 0, Math.PI * 2); context.fill(); return; }
    context.save(); context.translate(x, y); context.rotate((side === 'bottom' ? 1 : -1) * item.rotation * Math.PI / 180);
    context.font = `500 ${item.size / .7 * scale}px "Segoe UI", sans-serif`; context.textBaseline = 'middle'; context.textAlign = item.align;
    const width = context.measureText(item.text).width, length = item.text.length * item.size * .85 * scale;
    if (width > 0) context.scale(length / width, 1);
    context.fillText(item.text, 0, 0); context.restore();
  };
  // Where the mask is open, as a stencil.
  const open = make();
  for (const graphic of openings) draw(open.context, graphic, '#fff');
  // Bare copper on the laminate, kept only inside the openings.
  const color = make(), pbr = make();
  if (openings.length) for (const [target, palette] of [[color.context, COLORS], [pbr.context, PBR]] as const) {
    target.fillStyle = palette.laminate; target.fillRect(0, 0, color.canvas.width, color.canvas.height);
    target.fillStyle = palette.copper; target.strokeStyle = palette.copper; target.lineCap = 'round'; target.lineJoin = 'round';
    const outer = side === 'top' ? scene.layers[0]?.id : scene.layers.at(-1)?.id;
    for (const zone of scene.zones ?? []) if (zone.layer === outer) for (const polygon of zone.polygons) { target.beginPath(); for (const ring of [polygon.outer, ...polygon.holes]) ring.forEach((point, i) => { const [x, y] = at(point); if (i) target.lineTo(x, y); else target.moveTo(x, y); }); target.fill('evenodd'); }
    for (const trace of scene.traces) if (trace.layer === outer) { target.lineWidth = trace.width * scale; path(target, trace.points, false); target.stroke(); }
    for (const pad of [...scene.pads.filter((item) => item.drill > 0 || item.side === side), ...scene.vias]) { path(target, boardPadOutline(pad), true); target.fill(); }
    target.globalCompositeOperation = 'destination-in'; target.drawImage(open.canvas, 0, 0); target.globalCompositeOperation = 'source-over';
  }
  // The ink, never on a pad, a hole, an uncovered via or bare copper (a board house clips it there); a covered via takes it.
  const bare = [...scene.pads.filter((item) => item.drill > 0 || item.side === side), ...(scene.tentVias === false ? scene.vias : [])];
  const ink = make(), inkPbr = make();
  const inkColor = INK[scene.silkscreen[side] ?? 'white'];
  for (const [target, tone] of [[ink.context, inkColor], [inkPbr.context, PBR.ink]] as const) {
    for (const graphic of silk) draw(target, graphic, tone);
    target.strokeStyle = tone; target.lineWidth = Math.max(1, .12 * scale); target.lineCap = 'round';
    for (const outline of outlines) { path(target, outline, false); target.stroke(); }
    for (const item of marks) mark(target, item, tone);
    target.globalCompositeOperation = 'destination-out';
    for (const pad of bare) { path(target, boardPadOutline(pad), true); target.fill(); }
    for (const hole of scene.holes) { const [x, y] = at([hole.x, hole.y]); target.beginPath(); target.arc(x, y, hole.diameter / 2 * scale, 0, Math.PI * 2); target.fill(); }
    target.drawImage(open.canvas, 0, 0);
    target.globalCompositeOperation = 'source-over';
  }
  color.context.drawImage(ink.canvas, 0, 0); pbr.context.drawImage(inkPbr.canvas, 0, 0);
  for (const spent of [open.canvas, ink.canvas, inkPbr.canvas]) spent.width = spent.height = 0;
  const texture = (canvas: HTMLCanvasElement, srgb: boolean) => { const map = new CanvasTexture(canvas); if (srgb) map.colorSpace = SRGBColorSpace; map.anisotropy = 4; return map; };
  return { map: texture(color.canvas, true), pbr: texture(pbr.canvas, false) };
}

/**
 * The board's own silkscreen and the copper its mask openings leave bare, on each side (brief 155): what the
 * fabrication files print and open, drawn on the board rather than as review marks.
 */
export function BoardArtwork3D({ scene, side, hidden }: { scene: Board3DScene; side: 'top' | 'bottom'; hidden: PcbGraphicLayer[] }) {
  const textures = useMemo(() => paint(scene, side, hidden), [scene, side, hidden.join()]);
  useEffect(() => () => { textures?.map.dispose(); textures?.pbr.dispose(); }, [textures]);
  if (!textures) return null;
  const bottom = side === 'bottom';
  return <mesh position={[0, 0, (bottom ? -1 : 1) * (scene.thickness / 2 + .016)]} rotation={[bottom ? Math.PI : 0, 0, 0]} receiveShadow raycast={() => null} userData={{ boardArtwork: side }}>
    <planeGeometry args={[scene.width, scene.height]} />
    <meshStandardMaterial map={textures.map} roughnessMap={textures.pbr} metalnessMap={textures.pbr} roughness={1} metalness={1} transparent alphaTest={.2} depthWrite={false} side={DoubleSide} />
  </mesh>;
}

