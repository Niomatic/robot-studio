import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';

/**
 * The serial monitor of the Code place (brief 116, JetBrains' Run window for a board): what a
 * board prints over USB, and lines the person sends to it. It runs arduino-cli's own `monitor`
 * (the toolchain the studio already uses — no serial library), on the port the person chose:
 * a port is never guessed. Only the window sends; agents can read what came in.
 */

export const BAUD_RATES = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 250000, 460800, 500000, 921600, 1000000, 2000000] as const;
export const LINE_ENDINGS = { none: '', lf: '\n', cr: '\r', crlf: '\r\n' } as const;
export type LineEnding = keyof typeof LINE_ENDINGS;

export interface SerialState {
  open: boolean;
  partId?: string;
  port?: string;
  baud?: number;
  /** Why the monitor stopped, when it stopped by itself. */
  error?: string;
}

export type SpawnMonitor = (cli: string, args: string[]) => ChildProcessWithoutNullStreams;

const PORT = /^[A-Za-z0-9_./:-]{1,120}$/;
/** What is kept of what came in: enough to scroll back, bounded so a chatty board cannot fill the memory. */
const KEEP = 200_000;

export class SerialMonitor extends EventEmitter {
  state: SerialState = { open: false };
  private child: ChildProcessWithoutNullStreams | null = null;
  private received = '';
  private stderr = '';

  constructor(private cliPath: () => string | null, private spawnMonitor: SpawnMonitor = (cli, args) => spawn(cli, args, { windowsHide: true, shell: false })) {
    super();
  }

  open(input: { partId: string; port: string; baud: number }): SerialState {
    const cli = this.cliPath();
    if (!cli) throw new Error('The serial monitor needs arduino-cli. Install the toolchain first (Build → Toolchain).');
    if (typeof input.port !== 'string' || !PORT.test(input.port)) throw new Error('Choose the port the board is on (for example COM4 or /dev/ttyUSB0).');
    if (!BAUD_RATES.includes(input.baud as (typeof BAUD_RATES)[number])) throw new Error(`Choose one of the usual baud rates (${BAUD_RATES.join(', ')}).`);
    this.close();
    this.stderr = '';
    const child = this.spawnMonitor(cli, ['monitor', '-p', input.port, '-l', 'serial', '--config', `baudrate=${input.baud}`, '--quiet', '--no-color']);
    this.child = child;
    this.set({ open: true, partId: input.partId, port: input.port, baud: input.baud });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (text: string) => this.take(text));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (text: string) => { this.stderr = (this.stderr + text).slice(-2000); });
    const ended = (reason?: string) => {
      if (this.child !== child) return;
      this.child = null;
      const tail = this.stderr.trim().split(/\r?\n/).pop();
      this.set({ ...this.state, open: false, ...(reason ?? tail ? { error: reason ?? tail } : {}) });
    };
    child.on('error', (error) => ended(`The monitor could not start: ${error.message}`));
    child.on('exit', () => ended());
    return this.state;
  }

  /** Sends a line to the board, with the line ending the person chose. */
  send(text: string, ending: LineEnding = 'lf'): void {
    if (!this.child) throw new Error('The serial monitor is not open.');
    if (typeof text !== 'string' || text.length > 4096) throw new Error('Send at most 4096 characters at a time.');
    if (!(ending in LINE_ENDINGS)) throw new Error('Unknown line ending.');
    this.child.stdin.write(text + LINE_ENDINGS[ending]);
  }

  close(): void {
    const child = this.child;
    if (!child) return;
    this.child = null;
    child.kill();
    this.set({ ...this.state, open: false });
  }

  /** What came in, the last `chars` of it. */
  read(chars = 20_000): string {
    return this.received.slice(-Math.max(0, chars));
  }

  clear(): void {
    this.received = '';
  }

  private take(text: string): void {
    this.received = (this.received + text).slice(-KEEP);
    this.emit('data', text);
  }

  private set(state: SerialState): void {
    this.state = state;
    this.emit('state', state);
  }
}
