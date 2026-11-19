import { expect, it } from 'vitest';
import { WIN_H_SCRIPT, encodedCommand } from './voiceTyping';

// Not run: it would press Win+H on this computer's desktop. What is checked is what powershell.exe would be given.
it('presses Win+H through PowerShell, the script passed as it is', () => {
  const args = encodedCommand(WIN_H_SCRIPT);
  expect(args.slice(0, 5)).toEqual(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']);
  expect(Buffer.from(args[5], 'base64').toString('utf16le')).toBe(WIN_H_SCRIPT);
  // The Windows key (0x5B) goes down first and comes up last, H (0x48) is pressed in between; 2 is a key let go.
  const presses = [...WIN_H_SCRIPT.matchAll(/keybd_event\((0x[0-9A-F]+), 0, (\d)/g)].map(([, key, up]) => `${key}${up === '2' ? '↑' : '↓'}`);
  expect(presses).toEqual(['0x5B↓', '0x48↓', '0x48↑', '0x5B↑']);
});
