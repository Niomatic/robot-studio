import { connect as netConnect, type Socket } from 'node:net';
import { connect as tlsConnect, type TLSSocket } from 'node:tls';

/**
 * Two small clients a printer on the local network is spoken to with, where it has no web interface of its own
 * (brief 185): a file put onto it by FTP over TLS, and one message published to its MQTT broker. Both standards,
 * written out here because each is a page and a library would be a dependency for it. `open` makes the
 * connection: TLS in use, a plain socket in the tests, which check the conversation, not the encryption.
 */

/** Opens a connection; `like` is one already open to the same peer, whose TLS session the new one resumes. */
export type Open = (host: string, port: number, like?: Socket) => Socket;

/**
 * TLS without checking the certificate: a printer signs its own, and it is on the local network. A second
 * connection resumes the session of the first — an FTP server may refuse a data connection that does not. No
 * newer than TLS 1.2: some printers' FTP servers take nothing newer on a resumed data connection (Bambu Lab's
 * P2S and H2C, as the programs that talk to them found), and every one of them speaks 1.2.
 */
export const overTls: Open = (host, port, like) => tlsConnect({ host, port, rejectUnauthorized: false, maxVersion: 'TLSv1.2', ...(like && 'getSession' in like ? { session: (like as TLSSocket).getSession() } : {}) });
export const plain: Open = (host, port) => netConnect({ host, port });

const opened = (socket: Socket, signal?: AbortSignal, waitMs = 30_000): Promise<void> =>
  new Promise((resolve, reject) => {
    const stop = () => socket.destroy(new Error('stopped'));
    if (signal?.aborted) stop();
    signal?.addEventListener('abort', stop, { once: true });
    socket.once('error', reject);
    // An error after it is open is found by whoever reads or writes next: it must not go unheard.
    socket.on('error', () => undefined);
    socket.once('secureConnect', resolve);
    socket.once('connect', () => {
      // A TLS socket is ready at its handshake, a plain one when it connects.
      if (!('encrypted' in socket)) resolve();
    });
    socket.setTimeout(waitMs, () => socket.destroy(new Error('the printer stopped answering')));
  });

export interface FtpUpload {
  host: string;
  port: number;
  user: string;
  password: string;
  /** Where the file goes on the printer: "/part.gcode". */
  path: string;
  data: Uint8Array;
  signal?: AbortSignal;
  /** How long the data connection may stand still before it counts as hanging. */
  dataWaitMs?: number;
}

/** The data connection did not open, or stood still. */
class DataStalled extends Error {}

/**
 * Puts one file onto an FTP server: signs in, asks for a passive data connection, stores the file, and waits for
 * the server to say it has it. Some printers' protected data connection hangs (Bambu Lab's A1 and A1 mini, as
 * the programs that talk to them found): when it does, the file is tried once more over a plain data connection —
 * the sign-in, with the access code, stays protected.
 */
export async function ftpStore(job: FtpUpload, open: Open = overTls): Promise<void> {
  try {
    await store(job, open, false);
  } catch (error) {
    if (!(error instanceof DataStalled) || job.signal?.aborted) throw error;
    await store(job, open, true);
  }
}

async function store(job: FtpUpload, open: Open, clear: boolean): Promise<void> {
  let data: Socket | undefined;
  const control = open(job.host, job.port);
  await opened(control, job.signal);
  let pending = '';
  const waiting: ((reply: { code: number; text: string }) => void)[] = [];
  const replies: { code: number; text: string }[] = [];
  let failed: Error | undefined;
  const fail = (error: Error) => {
    failed = error;
    for (const next of waiting.splice(0)) next({ code: 0, text: error.message });
  };
  control.on('data', (chunk) => {
    pending += chunk.toString('utf8');
    for (;;) {
      const end = pending.indexOf('\n');
      if (end < 0) break;
      const line = pending.slice(0, end).replace(/\r$/, '');
      pending = pending.slice(end + 1);
      // A reply ends with the line "123 text"; "123-text" lines before it belong to it.
      const last = /^(\d{3}) (.*)$/.exec(line);
      if (!last) continue;
      const reply = { code: Number(last[1]), text: last[2] };
      const next = waiting.shift();
      if (next) next(reply);
      else replies.push(reply);
    }
  });
  control.on('error', fail);
  control.on('close', () => fail(new Error('the printer closed the connection')));
  const reply = (): Promise<{ code: number; text: string }> => {
    const ready = replies.shift();
    if (ready) return Promise.resolve(ready);
    if (failed) return Promise.resolve({ code: 0, text: failed.message });
    return new Promise((resolve) => waiting.push(resolve));
  };
  const expect = async (what: string, ...codes: number[]) => {
    const got = await reply();
    if (!codes.includes(got.code)) throw new Error(`${what}: ${got.code ? `${got.code} ${got.text}` : got.text}`);
    return got;
  };
  const say = (line: string) => control.write(`${line}\r\n`);

  try {
    await expect('It did not greet', 220);
    say(`USER ${job.user}`);
    const user = await expect('It did not take the user name', 230, 331);
    if (user.code === 331) {
      say(`PASS ${job.password}`);
      await expect('It did not accept the access code', 230);
    }
    // Over TLS the data connection is protected too; a plain server answers these with an error, which is fine.
    say('PBSZ 0');
    await reply();
    say(clear ? 'PROT C' : 'PROT P');
    await reply();
    say('TYPE I');
    await expect('It did not take a binary transfer', 200);
    say('PASV');
    const passive = await expect('It gave no data connection', 227);
    const numbers = /(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(passive.text);
    if (!numbers) throw new Error(`It gave no data connection: ${passive.text}`);
    // The port it names, at the address it was reached by: the address it names may be one of another network.
    const port = Number(numbers[5]) * 256 + Number(numbers[6]);
    const link = (data = clear ? plain(job.host, port) : open(job.host, port, control));
    const ready = opened(link, job.signal, job.dataWaitMs ?? 15_000);
    // Heard below, after the printer has said whether it takes the file at all.
    ready.catch(() => undefined);
    say(`STOR ${job.path}`);
    await expect('It did not take the file', 125, 150);
    try {
      // The printer protects the data connection once it has agreed to the file: only now can it be ready.
      await ready;
      await new Promise<void>((resolve, reject) => {
        link.once('error', reject);
        // Ending it says so to the other side properly: a printer waits for that before it says it has the file.
        link.end(Buffer.from(job.data), () => resolve());
      });
    } catch (error) {
      throw job.signal?.aborted ? error : new DataStalled(`Its data connection hung: ${(error as Error).message}`);
    }
    // A printer may take half a minute and more to say it has the file.
    control.setTimeout(150_000);
    await expect('The file did not arrive whole', 226, 250);
    say('QUIT');
  } finally {
    data?.destroy();
    control.destroy();
  }
}

const utf8 = (text: string): number[] => {
  const bytes = [...Buffer.from(text, 'utf8')];
  return [bytes.length >> 8, bytes.length & 255, ...bytes];
};
/** The length of what follows, as MQTT writes it: seven bits to a byte, the eighth says another byte follows. */
const remaining = (length: number): number[] => {
  const out: number[] = [];
  do {
    const byte = length % 128;
    length = Math.floor(length / 128);
    out.push(length > 0 ? byte | 0x80 : byte);
  } while (length > 0);
  return out;
};

export interface MqttMessage {
  host: string;
  port: number;
  user: string;
  password: string;
  topic: string;
  payload: string;
  signal?: AbortSignal;
}

/** Publishes one message (MQTT 3.1.1, at most once): connects with a name and a password, waits to be let in, publishes, and leaves. */
export async function mqttPublish(job: MqttMessage, open: Open = overTls): Promise<void> {
  const socket = open(job.host, job.port);
  await opened(socket, job.signal);
  try {
    const let_in = new Promise<number>((resolve, reject) => {
      socket.once('data', (chunk: Buffer) => (chunk[0] === 0x20 && chunk.length >= 4 ? resolve(chunk[3]) : reject(new Error('It did not answer as an MQTT broker.'))));
      socket.once('error', reject);
      socket.once('close', () => reject(new Error('the printer closed the connection')));
    });
    // CONNECT: protocol "MQTT" level 4, a clean session with user name and password, keep-alive 60 s.
    const connect = [...utf8('MQTT'), 4, 0xc2, 0, 60, ...utf8(`robot-studio-${Date.now().toString(36)}`), ...utf8(job.user), ...utf8(job.password)];
    socket.write(Buffer.from([0x10, ...remaining(connect.length), ...connect]));
    const code = await let_in;
    if (code !== 0) throw new Error(code === 4 || code === 5 ? 'It did not accept the access code.' : `Its broker refused the connection (${code}).`);
    const publish = [...utf8(job.topic), ...Buffer.from(job.payload, 'utf8')];
    await new Promise<void>((resolve, reject) => socket.write(Buffer.from([0x30, ...remaining(publish.length), ...publish, 0xe0, 0]), (error) => (error ? reject(error) : resolve())));
  } finally {
    socket.end();
  }
}
