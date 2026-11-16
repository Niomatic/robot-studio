import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const executableFlag = process.argv.indexOf('--executable');
const executable = executableFlag >= 0 ? resolve(process.argv[executableFlag + 1]) : resolve(root, '.tools/kicad-pns/robot-pns.exe');
const evidence = resolve(root, '.tools/pns-spike/native-proof');
mkdirSync(evidence, { recursive: true });
const nm = (value) => Math.round(value * 1_000_000);
const at = (x, y) => [nm(x), nm(y)];
const pad = (id, netId, x, y) => ({ id: 'pad:' + id, key: id, netId, atNm: at(x, y), sizeNm: at(1.2, 1.2), drillNm: nm(.6), shape: 'circle', rotation: 0 });
const fixture = () => ({ sizeNm: at(30, 20), layers: ['top', 'bottom'], nets: [{ id: 'A', name: 'ROUTE_A', minWidthNm: nm(.5) }, { id: 'B', name: 'EXISTING_B', minWidthNm: nm(.5) }], pads: [pad('A1', 'A', 5, 3), pad('A2', 'A', 25, 3), pad('B1', 'B', 2, 5.6), pad('B2', 'B', 28, 5.6)], holes: [], traces: [{ id: 'TR1:0', sourceId: 'TR1:0', netId: 'B', layer: 'top', widthNm: nm(.5), pointsNm: [at(2, 5.6), at(28, 5.6)] }], vias: [], rules: { clearanceNm: nm(.2), edgeClearanceNm: nm(.5), viaDrillNm: nm(.4), viaDiameterNm: nm(.8) } });
const op = (method, params = {}) => ({ method, params });
const start = (patch = {}) => op('start', { netId: 'A', atNm: at(5, 3), anchorId: 'pad:A1', layer: 'top', widthNm: nm(.5), behavior: 'shove', angle: '45', alternate: false, ...patch });
const move = (x, y, anchorId) => op('move', { atNm: at(x, y), ...(anchorId ? { anchorId } : {}) });
const fix = (x, y, finish = false, anchorId) => op('fix', { atNm: at(x, y), finish, ...(anchorId ? { anchorId } : {}) });
function run(name, requests, allowRejection = false) {
  requests = [op('hello'), ...requests].map((request, i) => ({ id: i + 1, ...request }));
  const process = spawnSync(executable, [], { input: requests.map((value) => JSON.stringify(value)).join('\n') + '\n', encoding: 'utf8', timeout: 20000, maxBuffer: 32 * 1024 * 1024, windowsHide: true, env: { ...globalThis.process.env, PATH: resolve(root, '.tools/kicad-pns-build/deps/wx-3.3.3/lib/vc14x_x64_dll') + ';' + globalThis.process.env.PATH } });
  const replies = process.stdout.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  writeFileSync(resolve(evidence, name + '.json'), JSON.stringify({ requests, replies, exitCode: process.status, stderr: process.stderr }, null, 2));
  assert.equal(process.status, 0, process.stderr || name + ': native process failed');
  assert.equal(replies.length, requests.length);
  for (const reply of replies) if (!allowRejection) assert.equal(reply.ok, true, `${name}: ${reply.error ?? 'request failed'}`);
  for (const reply of replies) if (reply.ok) assert.equal(reply.result.sourceCommit, 'e432beac2668303194ba2040274f9e5efe773fc0');
  console.log('PASS', name);
  return replies.map((reply) => reply.ok ? reply.result.state : { error: reply.error });
}

const source = fixture();
const route = [start(), move(5, 5), fix(5, 5), move(25, 5), fix(25, 5), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')];
const shoved = run('foreign-track-shove', [op('init', { snapshot: source }), ...route]);
const last = shoved.at(-1);
assert.equal(last.status, 'idle');
assert.equal(last.traces.filter((trace) => trace.netId === 'A').length, 3);
assert.equal(last.traces.filter((trace) => trace.netId === 'B').length, 3);
assert(last.traces.filter((trace) => trace.netId === 'B').every((trace) => trace.sourceId === 'TR1:0'));
assert(last.traces.some((trace) => trace.netId === 'B' && JSON.stringify(trace.pointsNm) !== JSON.stringify(source.traces[0].pointsNm)));
const detour = run('walk-around-fixed-corner-terminal', [op('init', { snapshot: source }), start({ behavior: 'walkaround' }), move(25, 8), fix(25, 8), move(25, 3, 'pad:A2'), op('checkpoint'), fix(25, 3, true, 'pad:A2')]).at(-1);
assert.equal(detour.status, 'idle');
assert(detour.traces.some((trace) => trace.netId === 'A'));
assert.equal(detour.traces.filter((trace) => trace.netId === 'B').length, 1);
assert.deepEqual(detour.traces.find((trace) => trace.netId === 'B').pointsNm, source.traces[0].pointsNm);
const restored = run('restore-after-terminal-fix', [op('init', { snapshot: source }), ...route.slice(0, -1), op('checkpoint'), route.at(-1), op('restore'), op('configure', { widthNm: nm(.6) }), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]);
assert.equal(restored.at(-4).status, 'routing');
assert.equal(restored.at(-1).status, 'idle');

const cancelled = run('cancel-after-fixed-corner', [op('init', { snapshot: source }), ...route.slice(0, 5), op('cancel')]).at(-1);
assert.equal(cancelled.status, 'idle'); assert.equal(cancelled.traces.length, 1); assert.deepEqual(cancelled.traces[0].pointsNm, source.traces[0].pointsNm);
const back = run('undo-native-corner', [op('init', { snapshot: source }), ...route.slice(0, 4), op('back'), op('cancel')]);
assert.equal(back.at(-1).traces.length, 1);

const clear = fixture(); clear.traces = []; clear.pads = clear.pads.filter((pad) => pad.netId === 'A');
for (const behavior of ['shove', 'walkaround', 'highlight']) {
  const stopped = run('finish-at-last-fixed-corner-' + behavior, [op('init', { snapshot: clear }), start({ behavior }), move(10, 3), fix(10, 3), op('checkpoint'), fix(10, 3, true)]).at(-1);
  assert.equal(stopped.status, 'idle'); assert(stopped.traces.some((trace) => trace.netId === 'A'));
}
const emptyFinish = run('reject-finish-without-any-copper', [op('init', { snapshot: clear }), start({ behavior: 'highlight' }), fix(5, 3, true)], true).at(-1);
assert.match(emptyFinish.error, /final route geometry/);
const four = structuredClone(clear); four.layers = ['top', 'inner1', 'inner2', 'bottom'];
const shoveStack = structuredClone(source); shoveStack.layers = four.layers;
const shoveVias = run('foreign-shove-two-private-vias', [op('init', { snapshot: shoveStack }), ...route.slice(0, 5), op('via', { layer: 'inner2' }), move(20, 5), op('via', { layer: 'top' }), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]).at(-1);
assert.equal(shoveVias.status, 'idle'); assert.equal(shoveVias.vias.length, 2);
assert.equal(shoveVias.traces.filter((trace) => trace.netId === 'B').length, 3);
assert(shoveVias.traces.filter((trace) => trace.netId === 'B').every((trace) => trace.sourceId === 'TR1:0'));
const via = run('four-layer-through-via', [op('init', { snapshot: four }), start(), move(10, 3), op('via', { layer: 'inner2' }), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]).at(-1);
assert.deepEqual(via.traces.map((trace) => trace.layer).sort(), ['inner2', 'top']);
assert.equal(via.vias.length, 1); assert.deepEqual(via.vias[0].atNm, at(10, 3));
const viaBack = run('four-layer-via-back-repeat', [op('init', { snapshot: four }), start(), move(10, 3), fix(10, 3), op('via', { layer: 'inner2' }), op('back'), op('flip'), op('configure', { widthNm: nm(.75) }), move(15, 3), op('via', { layer: 'inner2' }), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]);
assert.equal(viaBack[6].vias.length, 0); assert.equal(viaBack[6].heads[0].layer, 'top');
assert.equal(viaBack.at(-1).status, 'idle'); assert.equal(viaBack.at(-1).vias.length, 1);
assert.deepEqual(viaBack.at(-1).vias[0].atNm, at(15, 3));
assert(viaBack.at(-1).traces.some((trace) => trace.layer === 'inner2' && trace.widthNm === nm(.75)));
const sameVia = run('four-layer-via-back-same-position', [op('init', { snapshot: four }), start(), move(10, 3), fix(10, 3), op('via', { layer: 'inner2' }), op('back'), move(10, 3), op('via', { layer: 'inner2' }), move(10, 3), move(25, 3, 'pad:A2'), op('checkpoint'), fix(25, 3, true, 'pad:A2'), op('restore'), fix(25, 3, true, 'pad:A2')]);
assert.equal(sameVia[6].vias.length, 0); assert(sameVia[6].traces.some((trace) => trace.layer === 'top' && trace.pointsNm.some((point) => JSON.stringify(point) === JSON.stringify(at(5, 3)))));
assert.equal(sameVia[8].vias.length, 1); assert.equal(sameVia.at(-1).status, 'idle');
assert.equal(sameVia.at(-1).vias.length, 1); assert.deepEqual(sameVia.at(-1).vias[0].atNm, at(10, 3));
assert.deepEqual(sameVia.at(-1).traces.map((trace) => trace.layer).sort(), ['inner2', 'top']);
const cancelledVia = run('cancel-after-private-via-commit', [op('init', { snapshot: four }), start(), move(10, 3), fix(10, 3), op('via', { layer: 'inner2' }), move(20, 3), op('cancel')]).at(-1);
assert.equal(cancelledVia.status, 'idle'); assert.equal(cancelledVia.traces.length, 0); assert.equal(cancelledVia.vias.length, 0);
const nestedBack = run('via-back-after-another-fixed-corner', [op('init', { snapshot: four }), start(), move(10, 3), fix(10, 3), op('via', { layer: 'inner2' }), move(15, 3), fix(15, 3), move(20, 3), op('back'), op('back')]).at(-1);
assert.equal(nestedBack.vias.length, 0); assert.equal(nestedBack.heads[0].layer, 'top');
assert.deepEqual(nestedBack.traces.map((trace) => trace.pointsNm), [[at(5, 3), at(10, 3)]]);

const hole = structuredClone(clear); hole.holes.push({ id: 'H1', atNm: at(15, 3), diameterNm: nm(3) });
const around = run('walk-around-npth', [op('init', { snapshot: hole }), start({ behavior: 'walkaround' }), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]).at(-1);
assert(around.traces.length > 1); assert.equal(around.status, 'idle');
const wider = run('change-active-width', [op('init', { snapshot: clear }), start(), op('configure', { widthNm: nm(.75) }), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]).at(-1);
assert(wider.traces.every((trace) => trace.widthNm === nm(.75)));

const rotated = structuredClone(clear); rotated.pads[0].shape = 'rect'; rotated.pads[0].sizeNm = at(1.2, 2.8); rotated.pads[0].rotation = 37;
assert.equal(run('arbitrary-rotated-rect-pad', [op('init', { snapshot: rotated }), start(), move(25, 3, 'pad:A2'), fix(25, 3, true, 'pad:A2')]).at(-1).status, 'idle');
const edge = run('board-edge-is-blocked', [op('init', { snapshot: clear }), start(), move(0, 3)]).at(-1);
assert.equal(edge.status, 'blocked');
const inaccessible = structuredClone(clear); inaccessible.traces.push({ id: 'LOWER:0', sourceId: 'LOWER:0', netId: 'A', layer: 'bottom', widthNm: nm(.5), pointsNm: [at(5, 3), at(25, 3)] });
assert.match(run('reject-inaccessible-start-layer', [op('init', { snapshot: inaccessible }), start({ anchorId: 'LOWER:0', layer: 'top' })], true).at(-1).error, /copper layer|removed routing anchor/);
const extent = structuredClone(clear); extent.pads[0].atNm[0] = -1_300_000_000; extent.pads[1].atNm[0] = 1_300_000_000;
assert.match(run('reject-unsafe-source-extent', [op('init', { snapshot: extent })], true).at(-1).error, /safe coordinate extent/);

// UIDs belong to native frames; resolving a newly drawn stroke must survive another Move and replay.
async function currentFrameAnchor() {
  const child = spawn(executable, [], { windowsHide: true, env: { ...process.env, PATH: resolve(root, '.tools/kicad-pns-build/deps/wx-3.3.3/lib/vc14x_x64_dll') + ';' + process.env.PATH } });
  const log = [], pending = new Map(); let sequence = 0;
  createInterface({ input: child.stdout }).on('line', (line) => { const reply = JSON.parse(line), waiter = pending.get(reply.id); if (waiter) { pending.delete(reply.id); clearTimeout(waiter.timer); waiter.resolve(reply); } });
  child.on('error', (error) => { for (const waiter of pending.values()) waiter.reject(error); });
  child.on('exit', (code) => { for (const waiter of pending.values()) waiter.reject(new Error('Native frame test exited: ' + code)); });
  async function call(request) {
    const input = { id: ++sequence, ...request };
    const reply = await new Promise((resolve, reject) => { const timer = setTimeout(() => { child.kill(); reject(new Error('Native frame test timed out')); }, 10000); pending.set(input.id, { resolve, reject, timer }); child.stdin.write(JSON.stringify(input) + '\n'); });
    log.push({ input, reply }); assert.equal(reply.ok, true, reply.error); return reply.result.state;
  }
  try {
    await call(op('init', { snapshot: clear })); await call(start()); await call(move(5, 7));
    const fixed = await call(fix(5, 7)); const id = fixed.traces.find((trace) => trace.netId === 'A').id;
    await call(move(20, 7)); await call(fix(20, 7));
    await call(move(5, 5, id)); await call(move(5, 5, id)); await call(op('checkpoint'));
    assert.equal((await call(fix(5, 5, true, id))).status, 'idle');
    const replayed = await call(op('restore')); assert.equal(replayed.status, 'routing');
    const target = at(5, 5);
    const current = replayed.traces.find((trace) => { const [a, b] = trace.pointsNm; return (target[0] - a[0]) * (b[1] - a[1]) === (target[1] - a[1]) * (b[0] - a[0]) && target[0] >= Math.min(a[0], b[0]) && target[0] <= Math.max(a[0], b[0]) && target[1] >= Math.min(a[1], b[1]) && target[1] <= Math.max(a[1], b[1]); });
    assert(current, 'Restored native frame must expose its actual anchor');
    assert.equal((await call(fix(5, 5, true, current.id))).status, 'idle');
    console.log('PASS current-frame-anchor-and-checkpoint-replay');
  } finally { child.stdin.end(); writeFileSync(resolve(evidence, 'current-frame-anchor-and-checkpoint-replay.json'), JSON.stringify(log, null, 2)); }
}
await currentFrameAnchor();

const h1Argument = process.argv.indexOf('--h1');
if (h1Argument >= 0) {
  const snapshot = JSON.parse(readFileSync(resolve(process.argv[h1Argument + 1]), 'utf8'));
  const selected = snapshot.pads.find((pad) => pad.netId), net = snapshot.nets.find((net) => net.id === selected.netId);
  const h1 = run('actual-h1-source', [op('init', { snapshot }), start({ netId: selected.netId, atNm: selected.atNm, anchorId: selected.id, widthNm: net.minWidthNm }), op('cancel')]);
  assert.equal(h1.at(-1).traces.length, snapshot.traces.length); assert.equal(h1.at(-1).vias.length, snapshot.vias.length);
}
console.log('Native KiCad PNS verification passed; evidence:', evidence);
