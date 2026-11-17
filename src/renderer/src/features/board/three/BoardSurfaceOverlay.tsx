import { useEffect, useMemo } from 'react';
import { CanvasTexture, DoubleSide, SRGBColorSpace } from 'three';
import type { Vec2 } from '@core/types';
import type { Board3DScene } from './board3d';
import { boardSurfaceArtwork } from './boardSurfaceArtwork';

function surfaceTexture(scene: Board3DScene, side: 'top' | 'bottom', showHoles: boolean) {
  const canvas = document.createElement('canvas'), scale = Math.min(20, 2048 / Math.max(scene.width, scene.height));
  canvas.width = Math.max(32, Math.round(scene.width * scale)); canvas.height = Math.max(32, Math.round(scene.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('PCB review artwork needs a 2D canvas.');
  const sx = canvas.width / scene.width, sy = canvas.height / scene.height;
  const point = ([x, y]: Vec2): Vec2 => [(x + scene.width / 2) * sx, (scene.height / 2 - (side === 'bottom' ? -y : y)) * sy];
  const path = (points: Vec2[]) => { context.beginPath(); points.forEach((at, i) => { const [x, y] = point(at); if (i) context.lineTo(x, y); else context.moveTo(x, y); }); };
  const artwork = boardSurfaceArtwork(scene, side);
  const dark = scene.masks[side] === 'white';
  context.strokeStyle = dark ? '#2a2c30' : '#dedfd1'; context.fillStyle = dark ? '#24262a' : '#e9e9dc'; context.lineWidth = Math.max(1, .1 * sx);
  context.lineCap = 'square'; context.lineJoin = 'miter';
  for (const line of artwork.lines) { path(line); context.stroke(); }
  for (const label of artwork.labels) {
    const [x, y] = point(label.at);
    context.font = `500 ${label.height * sy}px "Cascadia Mono", Consolas, monospace`;
    context.textAlign = label.align; context.textBaseline = 'middle'; context.fillText(label.text, x, y);
  }
  context.globalCompositeOperation = 'destination-out';
  for (const pad of artwork.pads) { path(pad); context.closePath(); context.fill(); }
  if (showHoles) for (const hole of scene.holes.filter((item) => item.cutout)) {
    const [x, y] = point([hole.x, hole.y]); context.beginPath(); context.ellipse(x, y, hole.diameter / 2 * sx, hole.diameter / 2 * sy, 0, 0, Math.PI * 2); context.fill();
  }
  const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

/** One immutable texture per side; no per-frame text layout or downloaded fonts. */
export function BoardSurfaceOverlay({ scene, side, showHoles }: { scene: Board3DScene; side: 'top' | 'bottom'; showHoles: boolean }) {
  const texture = useMemo(() => surfaceTexture(scene, side, showHoles), [scene, side, showHoles]);
  useEffect(() => () => texture.dispose(), [texture]);
  const bottom = side === 'bottom';
  return <mesh position={[0, 0, (bottom ? -1 : 1) * (scene.thickness / 2 + .012)]} rotation={[bottom ? Math.PI : 0, 0, 0]} castShadow receiveShadow raycast={() => null} userData={{ reviewArtwork: side }}>
    <planeGeometry args={[scene.width, scene.height]} />
    <meshStandardMaterial map={texture} transparent alphaTest={.15} depthWrite={false} side={DoubleSide} roughness={.76} metalness={0} />
  </mesh>;
}
