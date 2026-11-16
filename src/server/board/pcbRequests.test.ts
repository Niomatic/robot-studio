import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { expect, it } from 'vitest';
import { startServer } from '../http';

it('rejects stale-project PCB requests before routing or starting native export jobs', async () => {
  const server = await startServer({ dataDir: mkdtempSync(join(tmpdir(), 'robot-pcb-request-')), version: 'test', port: 0 });
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/ui`);
  try {
    await once(socket, 'open');
    let id = 0;
    const invoke = (method: string, params: unknown) => new Promise<any>((resolve, reject) => {
      const requestId = ++id;
      const timer = setTimeout(() => { socket.off('message', message); reject(new Error('No PCB request response')); }, 5000);
      const message = (data: unknown) => {
        const reply = JSON.parse(String(data));
        if (reply.type === 'reply' && reply.id === requestId) { clearTimeout(timer); socket.off('message', message); resolve(reply); }
      };
      socket.on('message', message); socket.send(JSON.stringify({ id: requestId, method, params }));
    });
    for (const method of ['board.route', 'board.export', 'board.kicad', 'pcb.path.check', 'pcb.path.commit', 'kicad.check', 'kicad.fabrication', 'kicad.model']) {
      const reply = await invoke(method, { projectId: 'another-project', boardId: 'PCB1', kind: 'drc', format: 'glb', net: 'SIGNAL', stretches: [{ layer: 'top', points: [[10, 10], [20, 10]] }] });
      expect(reply, method).toMatchObject({ ok: false }); expect(reply.error).toMatch(/project changed/);
    }
    expect(server.store.rev).toBe(0);
  } finally { socket.terminate(); await server.close(); }
});
