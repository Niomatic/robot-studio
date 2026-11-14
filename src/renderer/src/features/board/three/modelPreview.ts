import { pcbModelAsset } from '@core/pcbModelAssets';

const previews = import.meta.glob<string>('../../../assets/pcb-models/*.glb', { query: '?url&inline', import: 'default' });
const loaded = new Map<string, Promise<string>>();

/** Import URLs, not arbitrary project URLs; only mounted board components request their bytes. */
export function modelPreviewUrl(assetId: string): Promise<string> {
  pcbModelAsset(assetId);
  const load = previews[`../../../assets/pcb-models/${assetId}.glb`];
  if (!load) throw new Error(`Preview for bundled PCB model ${assetId} is unavailable.`);
  if (!loaded.has(assetId)) loaded.set(assetId, load());
  return loaded.get(assetId)!;
}
