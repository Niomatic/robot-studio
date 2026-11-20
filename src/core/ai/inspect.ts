import type { AiFormat, TensorSpec } from './types';

/**
 * What a model file says of itself, read without loading its weights: an ONNX model's inputs, outputs and size, a
 * safetensors file's tensors. The file is read through a window, so a file of gigabytes costs kilobytes.
 * No library: ONNX is protobuf, of which a reader needs four wire types; safetensors is a length and a JSON header.
 */

/** A file, read a piece at a time. */
export interface ByteSource {
  size: number;
  read(offset: number, length: number): Uint8Array;
}

export const bytesSource = (bytes: Uint8Array): ByteSource => ({ size: bytes.length, read: (offset, length) => bytes.subarray(offset, offset + length) });

export interface Inspection {
  inputs?: TensorSpec[];
  outputs?: TensorSpec[];
  parameters?: number;
  precision?: string;
  producer?: string;
  opset?: number;
  /** How many operations an ONNX graph has. */
  nodes?: number;
  /** Files an ONNX model keeps its weights in, beside itself. */
  external?: string[];
}

// ───────────────────────────── protobuf, as much as ONNX needs ─────────────────────────────

const WINDOW = 256 * 1024;
const text = new TextDecoder();

class Wire {
  private window: Uint8Array = new Uint8Array(0);
  private at = 0;
  constructor(private source: ByteSource) {}

  private byte(pos: number): number {
    if (pos < this.at || pos >= this.at + this.window.length) {
      if (pos >= this.source.size) throw new Error('The file ends in the middle of a field.');
      this.at = pos;
      this.window = this.source.read(pos, Math.min(WINDOW, this.source.size - pos));
    }
    return this.window[pos - this.at]!;
  }

  /** A varint and where it ends. A negative int64 (ten bytes) comes back negative. */
  varint(pos: number): [number, number] {
    let value = 0;
    let scale = 1;
    for (let i = 0; i < 10; i++) {
      const b = this.byte(pos + i);
      value += (b & 0x7f) * scale;
      scale *= 128;
      if (b < 0x80) return [i === 9 ? -1 : value, pos + i + 1];
    }
    throw new Error('A number in the file is not a protobuf varint.');
  }

  bytes(start: number, length: number): Uint8Array {
    return this.source.read(start, length);
  }

  /** The fields of the message in [start, end): a varint's value, or (`packed`) where a length-delimited field's bytes are. */
  *fields(start: number, end: number): Generator<{ field: number; packed: boolean; value: number; start: number; length: number }> {
    let pos = start;
    while (pos < end) {
      const [tag, after] = this.varint(pos);
      const field = Math.floor(tag / 8);
      const type = tag % 8;
      if (type === 0) {
        const [value, next] = this.varint(after);
        yield { field, packed: false, value, start: after, length: next - after };
        pos = next;
      } else if (type === 2) {
        const [length, body] = this.varint(after);
        if (length < 0 || body + length > end) throw new Error('A field runs past the end of its message.');
        yield { field, packed: true, value: 0, start: body, length };
        pos = body + length;
      } else if (type === 1 || type === 5) {
        pos = after + (type === 1 ? 8 : 4);
      } else {
        throw new Error('The file is not protobuf as ONNX writes it.');
      }
    }
  }

  string(start: number, length: number): string {
    return text.decode(this.bytes(start, Math.min(length, 4096)));
  }
}

/** ONNX's TensorProto.DataType, as numpy names them. */
const ONNX_TYPES: Record<number, string> = {
  1: 'float32', 2: 'uint8', 3: 'int8', 4: 'uint16', 5: 'int16', 6: 'int32', 7: 'int64', 8: 'string', 9: 'bool', 10: 'float16',
  11: 'float64', 12: 'uint32', 13: 'uint64', 14: 'complex64', 15: 'complex128', 16: 'bfloat16',
};

function valueInfo(wire: Wire, start: number, length: number): TensorSpec {
  const spec: TensorSpec = { name: '', dtype: 'unknown', shape: [] };
  for (const f of wire.fields(start, start + length)) {
    if (f.field === 1) spec.name = wire.string(f.start, f.length);
    if (f.field !== 2) continue;
    // TypeProto → tensor_type (1) → elem_type (1), shape (2) → dim (1) → dim_value (1) | dim_param (2).
    for (const type of wire.fields(f.start, f.start + f.length)) {
      if (type.field !== 1) continue;
      for (const tensor of wire.fields(type.start, type.start + type.length)) {
        if (tensor.field === 1) spec.dtype = ONNX_TYPES[tensor.value] ?? 'unknown';
        if (tensor.field !== 2) continue;
        for (const dim of wire.fields(tensor.start, tensor.start + tensor.length)) {
          if (dim.field !== 1) continue;
          let size: number | string = '?';
          for (const d of wire.fields(dim.start, dim.start + dim.length)) {
            if (d.field === 1) size = d.value >= 0 ? d.value : '?';
            if (d.field === 2) size = wire.string(d.start, d.length) || '?';
          }
          spec.shape.push(size);
        }
      }
    }
  }
  return spec;
}

/** A weight tensor: its name, how many numbers it is, their type, and the file it keeps them in when not in the model's own. */
function initializer(wire: Wire, start: number, length: number): { name: string; count: number; dtype: string; external?: string } {
  let name = '';
  let count = 1;
  let dtype = 'unknown';
  let external: string | undefined;
  for (const f of wire.fields(start, start + length)) {
    if (f.field === 8) name = wire.string(f.start, f.length);
    else if (f.field === 2 && !f.packed) dtype = ONNX_TYPES[f.value] ?? 'unknown';
    else if (f.field === 1 && !f.packed) {
      // One dimension as a field of its own…
      count *= Math.max(0, f.value);
    } else if (f.field === 1) {
      // …or all of them packed into one.
      for (let pos = f.start; pos < f.start + f.length; ) {
        const [dim, next] = wire.varint(pos);
        count *= Math.max(0, dim);
        pos = next;
      }
    } else if (f.field === 13) {
      // external_data: a list of key / value pairs; the one keyed "location" names the file.
      let key = '';
      let value = '';
      for (const kv of wire.fields(f.start, f.start + f.length)) {
        if (kv.field === 1) key = wire.string(kv.start, kv.length);
        if (kv.field === 2) value = wire.string(kv.start, kv.length);
      }
      if (key === 'location' && value) external = value;
    }
  }
  return { name, count, dtype, ...(external ? { external } : {}) };
}

/** Reads an ONNX model. Throws, in words, when the file is not one. */
export function inspectOnnx(source: ByteSource): Inspection {
  const wire = new Wire(source);
  const inputs: TensorSpec[] = [];
  const outputs: TensorSpec[] = [];
  const weights = new Set<string>();
  const types = new Map<string, number>();
  const external = new Set<string>();
  let parameters = 0;
  let nodes = 0;
  let producer = '';
  let version = '';
  let opset: number | undefined;
  let graph = false;
  try {
    for (const f of wire.fields(0, source.size)) {
      if (f.field === 2) producer = wire.string(f.start, f.length);
      else if (f.field === 3) version = wire.string(f.start, f.length);
      else if (f.field === 8) {
        // opset_import: the default domain ("" or "ai.onnx") is the model's opset.
        let domain = '';
        let v = 0;
        for (const o of wire.fields(f.start, f.start + f.length)) {
          if (o.field === 1) domain = wire.string(o.start, o.length);
          if (o.field === 2) v = o.value;
        }
        if (domain === '' || domain === 'ai.onnx') opset = v;
      } else if (f.field === 7) {
        graph = true;
        for (const g of wire.fields(f.start, f.start + f.length)) {
          if (g.field === 1) nodes++;
          else if (g.field === 11) inputs.push(valueInfo(wire, g.start, g.length));
          else if (g.field === 12) outputs.push(valueInfo(wire, g.start, g.length));
          else if (g.field === 5) {
            const w = initializer(wire, g.start, g.length);
            weights.add(w.name);
            parameters += w.count;
            types.set(w.dtype, (types.get(w.dtype) ?? 0) + w.count);
            if (w.external) external.add(w.external);
          }
        }
      }
    }
  } catch (error) {
    throw new Error(`This is not an ONNX model that can be read: ${(error as Error).message}`);
  }
  if (!graph || !outputs.length) throw new Error('This is not an ONNX model: it has no graph with outputs.');
  // Before ONNX IR 4 a graph listed its weights among its inputs: those are not what a caller feeds.
  const fed = inputs.filter((input) => !weights.has(input.name));
  const precision = [...types.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    inputs: fed,
    outputs,
    parameters,
    nodes,
    ...(precision && precision !== 'unknown' ? { precision } : {}),
    ...(producer ? { producer: version ? `${producer} ${version}` : producer } : {}),
    ...(opset !== undefined ? { opset } : {}),
    ...(external.size ? { external: [...external].sort() } : {}),
  };
}

// ───────────────────────────── safetensors ─────────────────────────────

const SAFETENSORS_TYPES: Record<string, string> = {
  F64: 'float64', F32: 'float32', F16: 'float16', BF16: 'bfloat16', I64: 'int64', I32: 'int32', I16: 'int16', I8: 'int8', U8: 'uint8', U16: 'uint16', U32: 'uint32', U64: 'uint64', BOOL: 'bool',
};
const MAX_HEADER = 64 * 1024 * 1024;

/** A safetensors file's header, and where its data begins. */
function safetensorsHeader(source: ByteSource): { header: Record<string, unknown>; data: number } {
  if (source.size < 10) throw new Error('This is not a safetensors file: it is too short.');
  const head = source.read(0, 8);
  const length = new DataView(head.buffer, head.byteOffset, 8).getBigUint64(0, true);
  if (length < 2n || length > BigInt(MAX_HEADER) || Number(length) + 8 > source.size) throw new Error('This is not a safetensors file: its header length makes no sense.');
  try {
    return { header: JSON.parse(text.decode(source.read(8, Number(length)))) as Record<string, unknown>, data: 8 + Number(length) };
  } catch {
    throw new Error('This is not a safetensors file: its header is not JSON.');
  }
}

/**
 * The numbers of a safetensors file's small float32 tensors, by name: what a policy's fed-back input starts from. A
 * tensor of another type, or of more than `most` numbers, is left out — this is not a way to load weights.
 */
export function safetensorsValues(source: ByteSource, most = 65536): Record<string, number[]> {
  const { header, data } = safetensorsHeader(source);
  const out: Record<string, number[]> = {};
  for (const [name, entry] of Object.entries(header)) {
    const { dtype, data_offsets: at } = (entry ?? {}) as { dtype?: unknown; data_offsets?: unknown };
    if (name === '__metadata__' || dtype !== 'F32' || !Array.isArray(at) || typeof at[0] !== 'number' || typeof at[1] !== 'number') continue;
    const bytes = at[1] - at[0];
    if (bytes < 0 || bytes % 4 || bytes / 4 > most || data + at[1] > source.size) continue;
    const raw = source.read(data + at[0], bytes);
    const view = new DataView(raw.buffer, raw.byteOffset, bytes);
    out[name] = Array.from({ length: bytes / 4 }, (_, i) => view.getFloat32(i * 4, true));
  }
  return out;
}

/** Reads a safetensors file's header: how many numbers its tensors are and their dominant type. It has no inputs or outputs of its own. */
export function inspectSafetensors(source: ByteSource): Inspection {
  const { header } = safetensorsHeader(source);
  let parameters = 0;
  const types = new Map<string, number>();
  for (const [name, entry] of Object.entries(header)) {
    if (name === '__metadata__' || !entry || typeof entry !== 'object') continue;
    const { dtype, shape } = entry as { dtype?: unknown; shape?: unknown };
    if (!Array.isArray(shape)) continue;
    const count = shape.reduce<number>((n, d) => n * (typeof d === 'number' && d >= 0 ? d : 0), 1);
    parameters += count;
    const type = SAFETENSORS_TYPES[String(dtype)] ?? 'unknown';
    types.set(type, (types.get(type) ?? 0) + count);
  }
  const precision = [...types.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const format = (header.__metadata__ as { format?: unknown } | undefined)?.format;
  return { parameters, ...(precision && precision !== 'unknown' ? { precision } : {}), ...(typeof format === 'string' ? { producer: format === 'pt' ? 'pytorch' : format } : {}) };
}

/** What a format's main file says of itself; nothing for a format that is not read. */
export function inspectModel(format: AiFormat, source: ByteSource): Inspection | null {
  if (format === 'onnx') return inspectOnnx(source);
  if (format === 'safetensors') return inspectSafetensors(source);
  return null;
}

/** A model's architecture as a Hugging Face `config.json` names it. */
export function architectureOf(config: unknown): string | undefined {
  if (!config || typeof config !== 'object') return undefined;
  const { architectures, model_type, type } = config as { architectures?: unknown; model_type?: unknown; type?: unknown };
  const named = Array.isArray(architectures) && typeof architectures[0] === 'string' ? architectures[0] : typeof model_type === 'string' ? model_type : typeof type === 'string' ? type : undefined;
  return named ? named.slice(0, 80) : undefined;
}
