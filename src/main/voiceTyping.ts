import { spawn } from 'node:child_process';

/**
 * Windows voice typing for a spoken note (brief 204): the system's own speech-to-text, opened on the field that has the focus
 * by the keys Windows gives it, Win+H — pressed for the person, as Electron has no speech service of its own. Nothing is
 * listened to here: Windows types what it hears into the field.
 */

/** PowerShell that presses Win+H: the Windows key down, H down and up, the Windows key up. */
export const WIN_H_SCRIPT = [
  "Add-Type -Namespace RobotStudio -Name Keys -MemberDefinition '[DllImport(\"user32.dll\")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);'",
  '[RobotStudio.Keys]::keybd_event(0x5B, 0, 0, [UIntPtr]::Zero)',
  '[RobotStudio.Keys]::keybd_event(0x48, 0, 0, [UIntPtr]::Zero)',
  '[RobotStudio.Keys]::keybd_event(0x48, 0, 2, [UIntPtr]::Zero)',
  '[RobotStudio.Keys]::keybd_event(0x5B, 0, 2, [UIntPtr]::Zero)',
].join('; ');

/** The arguments of powershell.exe that run a script as it is, with no quoting to go wrong: -EncodedCommand takes UTF-16LE in base64. */
export const encodedCommand = (script: string): string[] => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];

/** Opens Windows voice typing; refused off Windows. */
export function openVoiceTyping(): Promise<void> {
  if (process.platform !== 'win32') return Promise.reject(new Error('Voice typing is opened only on Windows; use your system\'s dictation.'));
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', encodedCommand(WIN_H_SCRIPT), { windowsHide: true, stdio: 'ignore' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('Windows voice typing could not be opened. Press Win+H in the note instead.'))));
  });
}
