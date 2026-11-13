/**
 * What Robot Studio is allowed to download for building firmware. Everything here is
 * pinned or allow-listed on purpose: module data and agents can never point the
 * toolchain at an arbitrary URL.
 */

export interface CliAsset {
  file: string;
  sha256: string;
  size: number;
}

/** arduino-cli release pinned by version and SHA-256 (from the release's checksums file). */
export const ARDUINO_CLI = {
  version: '1.6.0',
  baseUrl: 'https://github.com/arduino/arduino-cli/releases/download/v1.6.0/',
  source: 'github.com/arduino/arduino-cli (official release)',
  assets: {
    'win32-x64': { file: 'arduino-cli_1.6.0_Windows_64bit.zip', sha256: '2769b9b282ce597db9679d8ec14d726d57004ca4205ef4d7a795bf36b6cdc9d8', size: 20404890 },
    'linux-x64': { file: 'arduino-cli_1.6.0_Linux_64bit.tar.gz', sha256: '321ee249f44c78053234fec0f36101092bc6021bf24939e15e0cc2449c5ed250', size: 20111675 },
    'darwin-x64': { file: 'arduino-cli_1.6.0_macOS_64bit.tar.gz', sha256: 'af6a30cf5f57cc076b45fe55c6fd389440156f70706e7f8d3302a11a9fe32913', size: 21777120 },
    'darwin-arm64': { file: 'arduino-cli_1.6.0_macOS_ARM64.tar.gz', sha256: 'dc70f037fcbc8e7add892282bed5bab5eac317ff00bf0dd2f21e4a8e1d338a1c', size: 19333181 },
  } as Record<string, CliAsset>,
};

export const cliAssetForThisPlatform = (): CliAsset | null => ARDUINO_CLI.assets[`${process.platform}-${process.arch}`] ?? null;

/** Third-party board packages and the index each one is published in. */
const EXTRA_INDEX: Record<string, string> = {
  'esp32:esp32': 'https://espressif.github.io/arduino-esp32/package_esp32_index.json',
  'rp2040:rp2040': 'https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json',
};

/** Cores from Arduino's own index need no extra URL; anything else must be listed above. */
export function isAllowedCore(core: string): boolean {
  return /^arduino:[a-z0-9_]+$/.test(core) || core in EXTRA_INDEX;
}

/** `--additional-urls` arguments needed whenever this core is involved. */
export function indexArgs(core: string): string[] {
  const url = EXTRA_INDEX[core];
  return url ? ['--additional-urls', url] : [];
}
