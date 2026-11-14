import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pcbModelAsset } from '@core/pcbModelAssets';

function bundledFile(fileName: string, trustedRoot?: string): string {
  const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const roots = trustedRoot ? [trustedRoot] : [resolve(process.cwd(), 'third_party/pcb-models'), resolve(import.meta.dirname, '../../third_party/pcb-models'), resolve(import.meta.dirname, '../../../third_party/pcb-models'), ...(resources ? [join(resources, 'pcb-models')] : [])];
  for (const candidate of roots) {
    if (!existsSync(join(candidate, fileName))) continue;
    const root = realpathSync(candidate), file = realpathSync(join(candidate, fileName)), within = relative(root, file);
    if (!within || within === '..' || within.startsWith('..' + sep) || isAbsolute(within)) throw new Error('Bundled PCB model escapes its asset directory.');
    return file;
  }
  throw new Error(`Bundled PCB model file ${fileName} is unavailable. Include third_party/pcb-models with the application.`);
}

/** Asset IDs select bundled, hash-verified data; no project, library or MCP path is accepted. */
export function resolvePcbModel(assetId: string, trustedRoot?: string) {
  const model = pcbModelAsset(assetId), bytes = readFileSync(bundledFile(model.fileName, trustedRoot));
  if (bytes.byteLength !== model.bytes || createHash('sha256').update(bytes).digest('hex') !== model.sha256) throw new Error(`Bundled PCB model ${assetId} failed its content check.`);
  const licenseText = readFileSync(bundledFile(model.noticeFile, trustedRoot), 'utf8');
  return { assetId, fileName: model.fileName, bytes, sha256: model.sha256, license: model.license, licenseText, source: model.source, bounds: structuredClone(model.bounds), accuracy: model.accuracy, notes: [...(model.notes ?? [])] };
}
