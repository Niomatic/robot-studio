/**
 * The slicer Robot Studio may download: PrusaSlicer, pinned by version, size and SHA-256 (the digest GitHub
 * publishes for the release asset). Nothing else can be named as a download: not by module data, not by an agent.
 */

export interface SlicerAsset {
  file: string;
  url: string;
  sha256: string;
  size: number;
  /** The folder the archive unpacks to, which holds the program. */
  folder: string;
}

export const PRUSASLICER = {
  version: '2.9.7',
  source: 'github.com/prusa3d/PrusaSlicer (official release)',
  licence: 'AGPL-3.0',
  assets: {
    'win32-x64': {
      file: 'PrusaSlicer-2.9.7.zip',
      url: 'https://github.com/prusa3d/PrusaSlicer/releases/download/version_2.9.7/PrusaSlicer-2.9.7.zip',
      sha256: '5d4f395aeb6c344b300e0e1be37a0e1931622b642c3c3085eb19cdae211bc008',
      size: 106602381,
      folder: 'PrusaSlicer-2.9.7',
    },
  } as Record<string, SlicerAsset>,
};

export const slicerAssetForThisPlatform = (): SlicerAsset | null => PRUSASLICER.assets[`${process.platform}-${process.arch}`] ?? null;
