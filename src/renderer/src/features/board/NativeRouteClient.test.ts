import { expect, it, vi } from 'vitest';
import type { NativeRouteReply } from '@core/pcbNativeRouting';
import { NativeRouteClient } from './NativeRouteClient';

const frame = (id: string): NativeRouteReply => ({
  sessionId: 'native-session', source: { projectId: 'P1', boardId: 'PCB1', revision: 7, catalogHash: 'catalog' },
  candidate: { status: 'routing', traces: [{ id, sourceId: 'TR1:0', netId: 'N1', net: 'SIGNAL', layer: 'top', width: .25, points: [[1, 1], [2, 1]] }], vias: [] },
});
const flush = () => new Promise<void>((done) => setImmediate(done));

it('cancels a native copper drag that finishes starting after the canvas closed it', async () => {
  const { client, requests, publish } = harness();
  const starting = client.beginDrag({ anchorId: 'TR1:0', kind: 'slide', at: [1, 1], layer: 'top' });
  expect(requests[0]).toMatchObject({ method: 'pcb.native.drag', params: { anchorId: 'TR1:0', kind: 'slide' } });
  client.close(); requests[0].resolve(frame('late-drag'));
  await expect(starting).rejects.toThrow(/cancelled/);
  expect(requests[1]).toMatchObject({ method: 'pcb.native.step', params: { sessionId: 'native-session', operation: 'cancel' } });
  expect(publish).not.toHaveBeenCalled(); requests[1].resolve(frame('cancelled'));
});
function harness() {
  // Injected RPC checks client scheduling only; no fixture is native-engine proof.
  const requests: { method: string; params: unknown; resolve(value: NativeRouteReply): void; reject(error: unknown): void }[] = [];
  const rpc = <T>(method: string, params?: unknown): Promise<T> => new Promise<T>((resolve, reject) => { requests.push({ method, params, resolve: (value) => resolve(value as T), reject }); });
  const publish = vi.fn(), failed = vi.fn(), client = new NativeRouteClient(rpc, publish, failed);
  const begin = async () => { const started = client.begin({ boardId: 'PCB1' }); requests[0].resolve(frame('initial')); await started; publish.mockClear(); };
  return { client, requests, publish, failed, begin };
}

it('keeps one move in flight, replaces waiting motion and publishes only the latest full candidate', async () => {
  const { client, requests, publish, failed, begin } = harness();
  await begin();
  client.move({ at: [3, 4] }); client.move({ at: [5, 6] }); client.move({ at: [7, 8], anchorId: 'pad:U1.1' });
  expect(requests).toHaveLength(2);
  requests[1].resolve(frame('superseded'));
  await flush();
  expect(publish).not.toHaveBeenCalled();
  expect(requests).toHaveLength(3);
  expect(requests[2]).toMatchObject({ method: 'pcb.native.step', params: { sessionId: 'native-session', operation: 'move', params: { at: [7, 8], anchorId: 'pad:U1.1' } } });
  const latest = frame('new-native-uid'); latest.candidate.traces[0].sourceId = 'TR1:2';
  requests[2].resolve(latest);
  await flush();
  expect(publish).toHaveBeenCalledExactlyOnceWith(latest);
  expect(publish.mock.calls[0][0].candidate.traces[0]).toMatchObject({ id: 'new-native-uid', sourceId: 'TR1:2' });
  expect(failed).not.toHaveBeenCalled();
  client.close(); requests.at(-1)!.resolve(frame('cancelled'));
});

it('orders a control after the active move, drops old waiting motion and resumes new motion after control', async () => {
  const { client, requests, publish, begin } = harness();
  await begin();
  client.move({ at: [2, 2] }); client.move({ at: [3, 3] });
  const fixed = client.control('fix', { at: [4, 4], finish: false });
  client.move({ at: [5, 5] });
  await expect(client.control('via', { layer: 'bottom' })).rejects.toThrow(/busy/);
  expect(requests).toHaveLength(2);
  requests[1].resolve(frame('old-head'));
  await flush();
  expect(requests[2]).toMatchObject({ method: 'pcb.native.step', params: { operation: 'fix', params: { at: [4, 4], finish: false } } });
  expect(publish).not.toHaveBeenCalled();
  const fixedFrame = frame('fixed-new-uid');
  requests[2].resolve(fixedFrame);
  await expect(fixed).resolves.toBe(fixedFrame);
  expect(publish).toHaveBeenCalledExactlyOnceWith(fixedFrame);
  expect(requests[3]).toMatchObject({ params: { operation: 'move', params: { at: [5, 5] } } });
  requests[3].resolve(frame('latest-head'));
  await flush();
  expect(publish.mock.calls.map(([reply]) => reply.candidate.traces[0].id)).toEqual(['fixed-new-uid', 'latest-head']);
  client.close(); requests.at(-1)!.resolve(frame('cancelled'));
});

it('waits for active motion before Finish and never submits an old queued cursor afterward', async () => {
  const { client, requests, publish, begin } = harness();
  await begin();
  client.move({ at: [2, 2] }); client.move({ at: [9, 9] });
  const finishing = client.finish();
  requests[1].resolve(frame('old-head'));
  await flush();
  expect(requests[2]).toMatchObject({ method: 'pcb.native.finish', params: { sessionId: 'native-session' } });
  const result = { ...frame('committed'), ok: true, stale: false, problems: [] };
  requests[2].resolve(result);
  await expect(finishing).resolves.toBe(result);
  await flush();
  expect(requests).toHaveLength(3);
  expect(publish).toHaveBeenCalledExactlyOnceWith(result);
  client.close();
  expect(requests).toHaveLength(3);
});

it('holds endpoint motion and authoritative Finish together, discards queued motion and keeps a rejected route editable', async () => {
  const { client, requests, publish, failed, begin } = harness();
  await begin();
  client.move({ at: [2, 2] });
  const finishing = client.finish({ at: [10, 20], anchorId: 'pad:U1.2' });
  client.move({ at: [99, 99] });
  requests[1].resolve(frame('superseded-head'));
  await flush();
  expect(requests[2]).toMatchObject({ method: 'pcb.native.step', params: { operation: 'move', params: { at: [10, 20], anchorId: 'pad:U1.2' } } });
  client.move({ at: [30, 30] });
  await expect(client.control('back')).rejects.toThrow(/busy/);
  requests[2].resolve(frame('endpoint-preview'));
  await flush();
  expect(requests[3]).toMatchObject({ method: 'pcb.native.finish', params: { sessionId: 'native-session' } });
  expect(publish).not.toHaveBeenCalled();
  client.move({ at: [40, 40] });
  const rejected = { ...frame('restored-routing-head'), ok: false, stale: false, problems: [{ kind: 'native_drc', message: 'External commit gate rejected this geometry.' }] };
  requests[3].resolve(rejected);
  await expect(finishing).resolves.toBe(rejected);
  await flush();
  expect(requests).toHaveLength(4);
  expect(publish).toHaveBeenCalledExactlyOnceWith(rejected);

  const back = client.control('back');
  await flush();
  expect(requests[4]).toMatchObject({ method: 'pcb.native.step', params: { operation: 'back' } });
  const editable = frame('edited-after-rejection');
  requests[4].resolve(editable);
  await expect(back).resolves.toBe(editable);

  const accepted = client.finish({ at: [11, 20] });
  await flush();
  expect(requests[5]).toMatchObject({ params: { operation: 'move', params: { at: [11, 20] } } });
  client.move({ at: [50, 50] });
  requests[5].resolve(frame('second-endpoint-preview'));
  await flush();
  expect(requests[6].method).toBe('pcb.native.finish');
  client.move({ at: [60, 60] });
  const committed = { ...frame('committed'), ok: true, stale: false, problems: [] };
  requests[6].resolve(committed);
  await expect(accepted).resolves.toBe(committed);
  await flush();
  expect(publish.mock.calls.map(([reply]) => reply)).toEqual([rejected, editable, committed]);
  client.move({ at: [70, 70] });
  await expect(client.control('back')).rejects.toThrow(/ended/);
  client.close();
  expect(requests).toHaveLength(7);
  expect(failed).not.toHaveBeenCalled();
});

it('cancels a late Begin reply without publishing it or leaking its session', async () => {
  const { client, requests, publish, failed } = harness();
  const beginning = client.begin({ boardId: 'PCB1' });
  client.close();
  expect(requests).toHaveLength(1);
  requests[0].resolve(frame('late-start'));
  await expect(beginning).rejects.toThrow(/cancelled/);
  expect(requests[1]).toMatchObject({ method: 'pcb.native.step', params: { sessionId: 'native-session', operation: 'cancel', params: {} } });
  requests[1].resolve(frame('cancelled'));
  expect(publish).not.toHaveBeenCalled();
  expect(failed).not.toHaveBeenCalled();
});

it('closes once and ignores delayed move replies, pending motion and later controls', async () => {
  const { client, requests, publish, failed, begin } = harness();
  await begin();
  client.move({ at: [2, 2] }); client.move({ at: [3, 3] });
  const pendingControl = expect(client.control('fix', { at: [4, 4] })).rejects.toThrow(/ended/);
  client.close(); client.close();
  requests[1].resolve(frame('late-head')); requests[2].resolve(frame('cancelled'));
  await pendingControl;
  await flush();
  client.move({ at: [4, 4] });
  await expect(client.control('fix')).rejects.toThrow(/ended/);
  expect(requests).toHaveLength(3);
  expect(publish).not.toHaveBeenCalled();
  expect(failed).not.toHaveBeenCalled();
});

it('reports a move failure without publishing a fictional candidate', async () => {
  const { client, requests, publish, failed, begin } = harness();
  await begin();
  client.move({ at: [2, 2] });
  requests[1].reject('native session lost');
  await flush();
  expect(failed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'native session lost' }));
  expect(publish).not.toHaveBeenCalled();
  client.close(); requests.at(-1)!.resolve(frame('cancelled'));
});
