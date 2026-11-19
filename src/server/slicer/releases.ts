import type { SlicerAsset, SlicerProgramSpec } from '@core/slicing';

/**
 * The program of the app's own slicer, PrusaSlicer: its pinned release, by version, size and SHA-256 (the digest
 * GitHub publishes for the release asset). The program of a slicer an add-on brings is named by that add-on's
 * manifest in the same shape, and held to its size and SHA-256 the same way. Nothing else can be named as a
 * download: not by module data, not by an agent.
 */
export const PRUSASLICER_PROGRAM: SlicerProgramSpec = {
  version: '2.9.7',
  source: 'github.com/prusa3d/PrusaSlicer (official release)',
  licence: 'AGPL-3.0',
  exe: process.platform === 'win32' ? 'prusa-slicer-console' : 'prusa-slicer',
  env: 'ROBOT_STUDIO_PRUSASLICER',
  installed: ['Prusa3D', 'PrusaSlicer'],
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

/** What installing a program downloads on this computer; null where its release has no build for it. */
export const assetFor = (program: SlicerProgramSpec): SlicerAsset | null => program.assets[`${process.platform}-${process.arch}`] ?? null;
