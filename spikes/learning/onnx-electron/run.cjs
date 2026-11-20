// L0, step 5: does an exported policy load and infer with onnxruntime-node in Electron's main process and in a
// worker thread, and how long is a step? Run with Node or with Electron (ELECTRON_RUN_AS_NODE unset):
//   node run.cjs <model.onnx> <onnxruntime-node dir>
//   electron.exe run.cjs <model.onnx> <onnxruntime-node dir>
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const path = require('node:path');

async function bench(model, ortDir, where) {
  const ort = require(path.join(ortDir, 'node_modules', 'onnxruntime-node'));
  const t0 = performance.now();
  const session = await ort.InferenceSession.create(model, { executionProviders: ['cpu'], intraOpNumThreads: 1 });
  const loadMs = performance.now() - t0;
  const meta = session.inputMetadata ?? [];
  const feeds = {};
  const inputs = session.inputNames.map((name, i) => {
    const m = Array.isArray(meta) ? meta[i] : meta[name];
    const dims = (m?.shape ?? m?.dims ?? [1]).map((d) => (typeof d === 'number' && d > 0 ? d : 1));
    const type = m?.type ?? 'float32';
    const size = dims.reduce((a, b) => a * b, 1);
    feeds[name] = new ort.Tensor(type, type === 'float32' ? new Float32Array(size).fill(0.1) : new Float32Array(size), dims);
    return { name, dims, type };
  });
  let out = await session.run(feeds);
  const N = 2000;
  const t1 = performance.now();
  for (let i = 0; i < N; i++) out = await session.run(feeds);
  const stepUs = ((performance.now() - t1) / N) * 1000;
  const outputs = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { dims: v.dims, first: Array.from(v.data.slice(0, 4)) }]));
  return { where, versions: process.versions.electron ? { electron: process.versions.electron, node: process.versions.node } : { node: process.versions.node }, loadMs: +loadMs.toFixed(1), stepUs: +stepUs.toFixed(1), inputs, outputs };
}

if (!isMainThread) {
  bench(workerData.model, workerData.ortDir, 'worker thread').then((r) => parentPort.postMessage(r), (e) => parentPort.postMessage({ error: String(e?.stack ?? e) }));
} else {
  const [model, ortDir] = process.argv.slice(-2);
  (async () => {
    const results = [];
    const main = process.versions.electron ? 'Electron main process' : 'Node main thread';
    try { results.push(await bench(model, ortDir, main)); } catch (e) { results.push({ where: main, error: String(e?.stack ?? e) }); }
    results.push(await new Promise((resolve) => {
      const w = new Worker(__filename, { workerData: { model, ortDir } });
      w.once('message', resolve);
      w.once('error', (e) => resolve({ where: 'worker thread', error: String(e?.stack ?? e) }));
    }));
    console.log(JSON.stringify(results, null, 1));
    if (process.versions.electron) require('electron').app.exit(0);
  })();
}
