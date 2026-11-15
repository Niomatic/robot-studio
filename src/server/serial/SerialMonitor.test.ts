import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { SerialMonitor, type SpawnMonitor } from './SerialMonitor';

/** A stand-in for arduino-cli's monitor: what is written to it is kept, what it prints is pushed by the test. */
function fakeMonitor() {
  const calls: string[][] = [];
  const written: string[] = [];
  let child: EventEmitter & { stdout: PassThrough; stderr: PassThrough; stdin: PassThrough; kill(): void };
  const spawnMonitor: SpawnMonitor = (_cli, args) => {
    calls.push(args);
    const stdin = new PassThrough();
    stdin.on('data', (b: Buffer) => written.push(b.toString()));
    child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin, kill: () => child.emit('exit', null) });
    return child as never;
  };
  return { calls, written, spawnMonitor, child: () => child };
}

describe('the serial monitor', () => {
  it('opens the chosen port through arduino-cli, keeps what comes in and sends lines with their ending', async () => {
    const fake = fakeMonitor();
    const monitor = new SerialMonitor(() => 'arduino-cli', fake.spawnMonitor);
    const seen: string[] = [];
    monitor.on('data', (t: string) => seen.push(t));
    expect(monitor.open({ partId: 'U1', port: 'COM4', baud: 115200 })).toEqual({ open: true, partId: 'U1', port: 'COM4', baud: 115200 });
    expect(fake.calls[0]).toEqual(['monitor', '-p', 'COM4', '-l', 'serial', '--config', 'baudrate=115200', '--quiet', '--no-color']);
    fake.child().stdout.write('hello\nworld\n');
    await new Promise((r) => setImmediate(r));
    expect(seen.join('')).toBe('hello\nworld\n');
    expect(monitor.read()).toBe('hello\nworld\n');
    monitor.send('V 40 0 0', 'crlf');
    await new Promise((r) => setImmediate(r));
    expect(fake.written).toEqual(['V 40 0 0\r\n']);
    monitor.close();
    expect(monitor.state.open).toBe(false);
  });

  it('never guesses: refuses a missing port, an odd baud rate and a missing toolchain', () => {
    const fake = fakeMonitor();
    expect(() => new SerialMonitor(() => null, fake.spawnMonitor).open({ partId: 'U1', port: 'COM4', baud: 115200 })).toThrow(/arduino-cli/);
    const monitor = new SerialMonitor(() => 'arduino-cli', fake.spawnMonitor);
    expect(() => monitor.open({ partId: 'U1', port: '', baud: 115200 })).toThrow(/port/);
    expect(() => monitor.open({ partId: 'U1', port: 'COM4; rm', baud: 115200 })).toThrow(/port/);
    expect(() => monitor.open({ partId: 'U1', port: 'COM4', baud: 12345 })).toThrow(/baud/);
    expect(() => monitor.send('x')).toThrow(/not open/);
    expect(fake.calls).toEqual([]);
  });

  it('says why it stopped when the monitor ends by itself', async () => {
    const fake = fakeMonitor();
    const monitor = new SerialMonitor(() => 'arduino-cli', fake.spawnMonitor);
    monitor.open({ partId: 'U1', port: 'COM9', baud: 9600 });
    fake.child().stderr.write('Port monitor error: command \'open\' failed: Serial port not found\n');
    await new Promise((r) => setImmediate(r));
    fake.child().emit('exit', 1);
    expect(monitor.state).toMatchObject({ open: false, port: 'COM9', error: expect.stringMatching(/not found/) });
  });
});
