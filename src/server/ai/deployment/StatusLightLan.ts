import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { DeploymentRequests, StatusLightPrediction } from '@core/ai/deployment';
import { isPrivateAiLanAddress, type AiLanDestination } from '@core/ai/destinations';
import { STATUS_LIGHT_SIZE } from '@core/ai/statusLight';

const PATH = '/v1/status-light';
const FRAME_BYTES = STATUS_LIGHT_SIZE * STATUS_LIGHT_SIZE * 3;
const newToken = () => randomBytes(32).toString('base64url');
type RequestSource = 'probe' | 'api';

export function aiLanInterfaces() {
  return Object.entries(networkInterfaces()).flatMap(([name, entries]) => (entries ?? [])
    .filter(({ address, family, internal }) => family === 'IPv4' && !internal && isPrivateAiLanAddress(address))
    .map(({ address }) => ({ name, address })));
}

function reply(response: ServerResponse, status: number, payload: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Connection: 'close',
  });
  response.end(JSON.stringify(payload));
}

function authorizationMatches(received: Buffer, token: string) {
  const expected = Buffer.from('Bearer ' + token);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** A separate, explicitly bound inference endpoint. It has no Studio RPC or project routes. */
export class StatusLightLan {
  readonly token = newToken();
  private readonly probeToken = newToken();
  readonly endpoint: string;
  readonly requests: DeploymentRequests = { succeeded: 0, failed: 0 };
  private running = false;
  private readonly server = createServer({
    requestTimeout: 5000, headersTimeout: 5000, connectionsCheckingInterval: 1000, maxHeaderSize: 2048,
  }, (req, res) => void this.handle(req, res));

  constructor(
    private readonly target: AiLanDestination,
    private readonly predict: (bytes: Uint8Array, source: RequestSource) => Promise<StatusLightPrediction>,
  ) {
    this.endpoint = `http://${target.address}:${target.port}${PATH}`;
    this.server.maxConnections = 8;
    this.server.setTimeout(12_000, (socket) => socket.destroy());
  }

  async listen(): Promise<void> {
    const { address, port } = this.target;
    if (!aiLanInterfaces().some((item) => item.address === address)) {
      throw new Error('That private IPv4 address is no longer assigned to this computer. Choose an active network interface.');
    }
    await new Promise<void>((resolve, reject) => {
      const failed = (error: NodeJS.ErrnoException) => reject(new Error(
        error.code === 'EADDRINUSE' ? `Port ${port} is already in use on ${address}. Choose a different port.`
          : `Could not open the inference server on ${address}:${port} (${error.code ?? 'listen failed'}).`,
      ));
      this.server.once('error', failed);
      this.server.listen({ host: address, port }, () => {
        this.server.removeListener('error', failed);
        resolve();
      });
    });
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.url !== PATH) { reply(response, 404, { error: 'Unknown inference endpoint.' }); return; }
    if (request.method !== 'POST') { reply(response, 405, { error: 'Use POST.' }); return; }
    const authorization = Buffer.from(request.headers.authorization ?? '');
    const source = authorizationMatches(authorization, this.probeToken) ? 'probe'
      : authorizationMatches(authorization, this.token) ? 'api' : undefined;
    if (!source) { reply(response, 401, { error: 'Provide the deployment bearer token.' }); return; }
    if (source === 'api') this.requests.lastAt = new Date().toISOString();
    if (request.headers['content-type'] !== 'application/octet-stream' || request.headers['content-length'] !== String(FRAME_BYTES)) {
      if (source === 'api') this.requests.failed++;
      reply(response, 400, { error: `Send exactly ${FRAME_BYTES} packed RGB8 bytes as application/octet-stream.` });
      return;
    }
    // Keep the verification probe available while an inference from the robot is in flight.
    if (source === 'api' && this.running) {
      this.requests.failed++;
      reply(response, 429, { error: 'The inference server is busy. Retry after this frame finishes.' });
      return;
    }
    if (source === 'api') this.running = true;
    try {
      const frame = Buffer.alloc(FRAME_BYTES);
      let offset = 0;
      for await (const chunk of request as AsyncIterable<Buffer>) {
        if (offset + chunk.length > frame.length) throw new Error('Frame exceeds its declared size.');
        chunk.copy(frame, offset);
        offset += chunk.length;
      }
      if (offset !== frame.length) throw new Error('Frame is incomplete.');
      const prediction = await this.predict(frame, source);
      if (source === 'api') this.requests.succeeded++;
      reply(response, 200, prediction);
    } catch {
      if (source === 'api') this.requests.failed++;
      if (!response.destroyed) reply(response, 503, { error: 'The inference server could not return a result.' });
    } finally {
      if (source === 'api') this.running = false;
    }
  }

  async probe(frame: Uint8Array): Promise<StatusLightPrediction> {
    const start = performance.now();
    const reply = await fetch(this.endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: { Authorization: 'Bearer ' + this.probeToken, 'Content-Type': 'application/octet-stream' },
      body: new Uint8Array(frame),
    });
    if (!reply.ok) throw new Error(`The inference API returned HTTP ${reply.status}.`);
    const prediction = await reply.json() as StatusLightPrediction;
    return { ...prediction, latencyMs: performance.now() - start };
  }

  close(force = true): void {
    this.server.close();
    if (force) this.server.closeAllConnections();
  }
}
