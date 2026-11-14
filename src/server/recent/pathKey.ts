import { resolve } from 'node:path';

/** One file, one key: Windows paths differ in case and slashes without being different files. */
export const pathKey = (path: string): string => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path));
