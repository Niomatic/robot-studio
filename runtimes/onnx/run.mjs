// The only door to ONNX Runtime. Robot Studio starts this file as a process of its own (src/server/ai/runtime),
// hands it one model and how to call it, and is told what came out and what a call cost. The runtime is native
// code: a model that brings it down takes this process with it, and nothing else.
//
// Two ways in: a trial ({ file, spec }: load, call, measure, answer once, leave) and a session ({ op: 'open', file }:
// load, then answer every { op: 'run', id, feeds } until told to close) — what playing a policy needs.
//
// By hand:  node run.mjs <model.onnx> ['{"fill":"ones","runs":50}']
import { createRequire } from 'node:module';
import { cpus } from 'node:os';

const require = createRequire(import.meta.url);

const ARRAYS = {
  float32: Float32Array, float64: Float64Array, float16: Uint16Array,
  int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, int32: Int32Array, uint32: Uint32Array,
  int64: BigInt64Array, uint64: BigUint64Array, bool: Uint8Array,
};
const FLOATS = new Set(['float32', 'float64', 'float16']);
const MAX_ELEMENTS = 1 << 24;
const BUDGET_MS = 20_000;
/** How many of an output's first numbers are told: a robot's whole joint vector, not a picture. */
const PREVIEW = 32;

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** A number as the 16 bits of a half float (no rounding: these are test inputs). */
function toHalf(x) {
  f32[0] = x;
  const bits = u32[0], sign = (bits >>> 16) & 0x8000, exp = ((bits >>> 23) & 0xff) - 112;
  if (exp <= 0) return sign;
  if (exp >= 31) return sign | 0x7c00;
  return sign | (exp << 10) | ((bits & 0x7fffff) >>> 13);
}
function fromHalf(h) {
  const sign = h & 0x8000 ? -1 : 1, exp = (h >>> 10) & 0x1f, frac = h & 0x3ff;
  if (exp === 0) return sign * frac * 2 ** -24;
  if (exp === 31) return frac ? NaN : sign * Infinity;
  return sign * (1 + frac / 1024) * 2 ** (exp - 15);
}

/** The same numbers for the same seed, on every computer. */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (x, digits = 4) => (Number.isFinite(x) ? Number(x.toPrecision(digits)) : x);

/** One input as the runtime wants it: its shape with every open size filled in, and its numbers. */
function feed(ort, name, meta, spec, next) {
  const dtype = meta?.type ?? 'float32';
  const Typed = ARRAYS[dtype];
  if (meta && meta.isTensor === false) throw new Error(`Input "${name}" is not a tensor: Robot Studio cannot make up its value.`);
  if (!Typed) throw new Error(`Input "${name}" is of type ${dtype}, which Robot Studio cannot fill in here.`);
  const shape = (meta?.shape ?? meta?.dims ?? [1]).map((d) => {
    if (typeof d === 'number' && d > 0) return d;
    const size = spec.sizes?.[typeof d === 'string' && d ? d : '?'] ?? 1;
    if (!Number.isInteger(size) || size < 1) throw new Error(`The size of "${d}" of input "${name}" is a whole number from 1.`);
    return size;
  });
  const count = shape.reduce((a, b) => a * b, 1);
  if (count > MAX_ELEMENTS) throw new Error(`Input "${name}" would be ${count.toLocaleString('en')} numbers (${shape.join(' × ')}): give smaller sizes.`);
  const data = new Typed(count);
  const big = dtype === 'int64' || dtype === 'uint64';
  const put = (i, v) => { data[i] = big ? BigInt(Math.round(v)) : dtype === 'float16' ? toHalf(v) : dtype === 'bool' ? (v ? 1 : 0) : v; };
  const given = spec.values?.[name];
  let fill = spec.fill ?? 'random';
  if (given) {
    if (!Array.isArray(given) || given.length !== count) throw new Error(`Input "${name}" takes ${count} numbers (${shape.join(' × ')}); ${Array.isArray(given) ? given.length : 'none'} were given.`);
    for (let i = 0; i < count; i++) put(i, Number(given[i]));
    fill = 'given';
  } else if (fill === 'ones') {
    for (let i = 0; i < count; i++) put(i, 1);
  } else if (fill === 'random' && FLOATS.has(dtype)) {
    for (let i = 0; i < count; i++) put(i, next() * 2 - 1);
  } else if (fill === 'random') {
    fill = 'zeros'; // a random whole number may be an index the model does not have
  }
  return { tensor: new ort.Tensor(dtype, data, shape), said: { name, dtype, shape, fill } };
}

/** What came out, in a few numbers: never the whole tensor. */
function describe(name, value) {
  if (!value || value.data === undefined) return { name, dtype: 'other', shape: [], count: 0, nonFinite: 0, preview: [] }; // a sequence or a map
  const dtype = value.type, shape = Array.from(value.dims ?? []), data = value.data;
  const count = data?.length ?? 0;
  if (dtype === 'string' || !ARRAYS[dtype]) return { name, dtype, shape, count, nonFinite: 0, preview: Array.from(data ?? []).slice(0, PREVIEW).map(String) };
  const half = dtype === 'float16' && data instanceof Uint16Array;
  const at = (i) => (half ? fromHalf(data[i]) : Number(data[i]));
  let min = Infinity, max = -Infinity, sum = 0, nonFinite = 0;
  for (let i = 0; i < count; i++) {
    const v = at(i);
    if (!Number.isFinite(v)) { nonFinite++; continue; }
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  const finite = count - nonFinite;
  const preview = [];
  for (let i = 0; i < Math.min(count, PREVIEW); i++) preview.push(Number.isFinite(at(i)) ? round(at(i), 6) : String(at(i)));
  return { name, dtype, shape, count, ...(finite ? { min: round(min, 6), max: round(max, 6), mean: round(sum / finite, 6) } : {}), nonFinite, preview };
}

async function trial(file, spec, progress) {
  const ort = require('onnxruntime-node');
  const version = require('onnxruntime-node/package.json').version;
  const threads = Number.isInteger(spec.threads) && spec.threads >= 1 ? Math.min(spec.threads, 64) : 1;
  const runs = Number.isInteger(spec.runs) && spec.runs >= 1 ? Math.min(spec.runs, 1000) : 20;
  progress({ phase: 'load' });
  const baseline = process.memoryUsage().rss;
  const t0 = performance.now();
  const session = await ort.InferenceSession.create(file, { executionProviders: ['cpu'], intraOpNumThreads: threads, interOpNumThreads: 1, logSeverityLevel: 3 });
  const load_ms = performance.now() - t0;

  const metadata = session.inputMetadata;
  const next = random(Number.isInteger(spec.seed) ? spec.seed : 1);
  const feeds = {};
  const inputs = session.inputNames.map((name, i) => {
    const made = feed(ort, name, Array.isArray(metadata) ? metadata[i] : metadata?.[name], spec, next);
    feeds[name] = made.tensor;
    return made.said;
  });
  const unknown = Object.keys(spec.values ?? {}).filter((name) => !session.inputNames.includes(name));
  if (unknown.length) throw new Error(`The model has no input "${unknown[0]}". Its inputs: ${session.inputNames.join(', ')}.`);

  const t1 = performance.now();
  let out = await session.run(feeds);
  const first_ms = performance.now() - t1;
  const times = [];
  const started = performance.now();
  let told = started;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    out = await session.run(feeds);
    const now = performance.now();
    times.push(now - t);
    if (now - told > 150) { progress({ phase: 'run', done: i + 1, of: runs }); told = now; }
    if (now - started > BUDGET_MS) break;
  }
  times.sort((a, b) => a - b);
  const peak = Math.max(process.resourceUsage().maxRSS * 1024, process.memoryUsage().rss);
  const MB = (bytes) => Math.round((bytes / 1048576) * 10) / 10;
  return {
    runtime: { id: 'onnxruntime', name: 'ONNX Runtime', version, provider: 'cpu', threads },
    machine: { cpu: (cpus()[0]?.model ?? 'unknown').trim(), cores: cpus().length, platform: process.platform, arch: process.arch },
    load_ms: round(load_ms),
    first_ms: round(first_ms),
    runs: times.length,
    median_ms: round(times[Math.floor(times.length / 2)]),
    min_ms: round(times[0]),
    max_ms: round(times[times.length - 1]),
    memory: { baseline_MB: MB(baseline), peak_MB: MB(peak), model_MB: MB(Math.max(0, peak - baseline)) },
    inputs,
    outputs: session.outputNames.map((name) => describe(name, out[name])),
  };
}

/** An output as plain numbers, whatever type the model gives it in. */
function numbers(value) {
  if (!value || value.data === undefined || value.type === 'string') return [];
  const half = value.type === 'float16' && value.data instanceof Uint16Array;
  return Array.from(value.data, (v) => (half ? fromHalf(v) : Number(v)));
}

/** A model kept loaded and called whenever asked: every input's numbers by its name, row by row; a size the model leaves open is 1. */
async function serve(file, threads) {
  const ort = require('onnxruntime-node');
  const session = await ort.InferenceSession.create(file, { executionProviders: ['cpu'], intraOpNumThreads: threads >= 1 ? threads : 1, interOpNumThreads: 1, logSeverityLevel: 3 });
  const metadata = session.inputMetadata;
  const meta = (name, i) => (Array.isArray(metadata) ? metadata[i] : metadata?.[name]);
  const shape = (m) => (m?.shape ?? m?.dims ?? [1]).map((d) => (typeof d === 'number' && d > 0 ? d : 1));
  process.send({ type: 'opened', inputs: session.inputNames.map((name, i) => ({ name, dtype: meta(name, i)?.type ?? 'float32', shape: shape(meta(name, i)) })), outputs: [...session.outputNames] });
  let busy = Promise.resolve();
  process.on('message', (m) => {
    if (m.op === 'close') return process.exit(0);
    if (m.op !== 'run') return;
    // One call at a time, in the order they were asked.
    busy = busy.then(async () => {
      try {
        const feeds = {};
        session.inputNames.forEach((name, i) => {
          if (!Array.isArray(m.feeds?.[name])) throw new Error(`Input "${name}" was not given.`);
          feeds[name] = feed(ort, name, meta(name, i), { values: m.feeds }, () => 0).tensor;
        });
        const out = await session.run(feeds);
        process.send({ type: 'ran', id: m.id, outputs: Object.fromEntries(session.outputNames.map((name) => [name, numbers(out[name])])) });
      } catch (error) {
        process.send({ type: 'failed', id: m.id, message: words(error) });
      }
    });
  });
}

/** An error in a line, without the runtime's own source paths. */
const words = (error) => String(error?.message ?? error).replace(/(?:[A-Za-z]:\\|\/)\S*?\.(?:cc|h):\d+\s+\S+\s+/g, ' ').split('\n').map((line) => line.trim()).filter(Boolean).join(' ').slice(0, 800);

if (process.send) {
  process.on('disconnect', () => process.exit(0)); // the studio is gone: nobody is waiting for the answer
  process.once('message', ({ op, file, spec, threads }) => {
    if (op === 'open') return void serve(file, threads).catch((error) => process.send({ type: 'error', message: words(error) }, () => process.exit(0)));
    trial(file, spec ?? {}, (p) => process.send({ type: 'progress', ...p })).then(
      (result) => process.send({ type: 'result', result }, () => process.exit(0)),
      (error) => process.send({ type: 'error', message: words(error) }, () => process.exit(0)),
    );
  });
} else {
  const [file, spec] = process.argv.slice(2);
  trial(file, spec ? JSON.parse(spec) : {}, () => {}).then(
    (result) => console.log(JSON.stringify(result, null, 1)),
    (error) => { console.error(words(error)); process.exitCode = 1; },
  );
}
