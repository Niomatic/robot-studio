import manifest from '../../third_party/pcb-models/manifest.json';
import type { Bounds } from './types';

export interface PcbModelAsset {
  id: string; name: string; fileName: string; sha256: string; bytes: number;
  previewSha256: string; previewBytes: number; bounds: Bounds;
  accuracy: 'vendor' | 'library' | 'dimensioned-envelope';
  license: string; noticeFile: string;
  source: { url: string; revision: string };
  notes?: string[];
}

/** Static, content-pinned STEP assets; bounds use each asset's documented millimetre/Z-up frame. */
export const PCB_MODEL_ASSETS: Readonly<Record<string, PcbModelAsset>> = manifest as unknown as Record<string, PcbModelAsset>;

export function pcbModelAsset(assetId: string): PcbModelAsset {
  if (!Object.hasOwn(PCB_MODEL_ASSETS, assetId)) throw new Error(`Unknown bundled PCB model "${assetId}". Choose a documented asset ID.`);
  return PCB_MODEL_ASSETS[assetId];
}
