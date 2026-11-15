import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';

/** What cmd.exe acts on. */
const META = /([()\][%!^"`<>&|;, *?])/g;

/** A word that needs neither quotes nor escapes — for cmd, or for the program reading its command line. */
const SIMPLE = /^[\w./:=@+\\-]+$/;

/** One word of a command line as cmd.exe must be given it for the program to receive exactly `word` (the scheme cross-spawn uses). */
function cmdWord(word: string): string {
  // Left bare when it can be: a batch script sees the quotes of a quoted argument.
  if (SIMPLE.test(word)) return word;
  // For the program's own reading of its command line: backslashes before a quote doubled, the quote escaped, all of it quoted.
  const quoted = `"${word.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`;
  // For cmd: every character it acts on is escaped, so no part of a word is ever read as a command.
  return quoted.replace(META, '^$1');
}

/** The line cmd.exe is given to start a program with its arguments. The program is a word like the others: a path with a space is quoted. */
export const cmdLine = (command: string, args: string[]): string => [command, ...args].map(cmdWord).join(' ');

/**
 * Starts a program whose console stays out of sight while its own windows show. On Windows, Node's `windowsHide`
 * hides both — a control panel would run and never appear — so the program is started by a hidden cmd.exe: that
 * gives it, and whatever it starts, a console nobody sees, and leaves its windows alone. Stop such a job with
 * `killTree`: killing the child alone would leave the program running.
 */
export function spawnHosted(command: string, args: string[], options: SpawnOptions): ChildProcess {
  if (process.platform !== 'win32') return spawn(command, args, options);
  return spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${cmdLine(command, args)}"`], { ...options, windowsHide: true, windowsVerbatimArguments: true });
}

/** Ends a process and everything it started. */
export function killTree(child: ChildProcess): void {
  if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }).on('error', () => child.kill());
  else child.kill();
}
