import type { SheetPlace } from '@/ui/useSheetView';

export interface SheetBounds { x0: number; y0: number; x1: number; y1: number }
export interface SheetWindow { width: number; height: number; left: number; right: number }

/** Opening a large sheet must preserve readable text; only an explicit Fit shrinks it. */
export function frameSchematic(box: SheetBounds, viewport: SheetWindow, mode: 'read' | 'fit' | 'focus', scale = 1): SheetPlace {
  const width = Math.max(1, box.x1 - box.x0), height = Math.max(1, box.y1 - box.y0);
  const availableWidth = Math.max(120, viewport.width - viewport.left - viewport.right);
  const availableHeight = Math.max(100, viewport.height - 130);
  const fitted = Math.min(availableWidth / width, availableHeight / height);
  const k = mode === 'fit' ? Math.min(1.5, fitted) : mode === 'read' ? Math.max(0.9, Math.min(1, fitted)) : Math.max(1, Math.min(3, scale));
  return {
    k,
    x: viewport.left - box.x0 * k + (mode === 'read' ? Math.max(0, availableWidth - width * k) : availableWidth - width * k) / 2,
    y: 42 - box.y0 * k + (mode === 'read' ? Math.max(0, availableHeight - height * k) : availableHeight - height * k) / 2,
  };
}
