import type { SlicerCore } from '@core/slicing';

/**
 * The slicers Robot Studio may download: PrusaSlicer and OrcaSlicer, each pinned by version, size and SHA-256
 * (the digest GitHub publishes for the release asset). Nothing else can be named as a download: not by module
 * data, not by an agent.
 */

export interface SlicerAsset {
  file: string;
  url: string;
  sha256: string;
  size: number;
  /** The folder the program is in, once unpacked, inside Robot Studio's folder for this slicer. */
  folder: string;
  /** The archive holds the program's files themselves, not a folder of them: it is unpacked into `folder`. */
  flat?: boolean;
}

export interface SlicerRelease {
  name: string;
  version: string;
  source: string;
  licence: string;
  assets: Record<string, SlicerAsset>;
}

export const PRUSASLICER: SlicerRelease = {
  name: 'PrusaSlicer',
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
  },
};

export const ORCASLICER: SlicerRelease = {
  name: 'OrcaSlicer',
  version: '2.5.1',
  source: 'github.com/OrcaSlicer/OrcaSlicer (official release)',
  licence: 'AGPL-3.0',
  assets: {
    'win32-x64': {
      file: 'OrcaSlicer_Windows_V2.5.1_x64_portable.zip',
      url: 'https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v2.5.1/OrcaSlicer_Windows_V2.5.1_x64_portable.zip',
      sha256: 'f73194789c9a114974e3587f646bb627fa69c7686d949bf040fdb710c41515e8',
      size: 201859696,
      folder: 'OrcaSlicer-2.5.1',
      flat: true,
    },
  },
};

export const SLICER_RELEASES: Record<SlicerCore, SlicerRelease> = { prusaslicer: PRUSASLICER, orcaslicer: ORCASLICER };

export const slicerAsset = (core: SlicerCore): SlicerAsset | null => SLICER_RELEASES[core].assets[`${process.platform}-${process.arch}`] ?? null;
