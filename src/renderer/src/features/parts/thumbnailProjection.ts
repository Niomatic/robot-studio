/** Fit every recorded CAD edge into a small isometric drawing; refuse oversized or invalid buffers. */
export function projectThumbnailEdges(positions: ArrayLike<number>): string | null {
  if (!positions.length || positions.length % 6 || positions.length > 24_000 * 3) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = (positions[i] - positions[i + 1]) * .866;
    const y = (positions[i] + positions[i + 1]) * .35 - positions[i + 2] * .85;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const span = Math.max((maxX - minX) / 140, (maxY - minY) / 86);
  if (span < 1e-9) return null;
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  let path = '';
  for (let i = 0; i < positions.length; i += 3) {
    const x = ((positions[i] - positions[i + 1]) * .866 - centerX) / span + 90;
    const y = ((positions[i] + positions[i + 1]) * .35 - positions[i + 2] * .85 - centerY) / span + 55;
    path += `${i % 6 ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return path;
}
