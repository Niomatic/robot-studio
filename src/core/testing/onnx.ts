/**
 * An ONNX file written by hand, for the tests: protobuf as ONNX lays it out (ModelProto → GraphProto → value infos
 * and initializers), so that what Robot Studio reads from a model is held to bytes nobody's library made for it.
 */

const varint = (n: number): number[] => {
  let v = BigInt(n);
  if (v < 0n) v += 1n << 64n;
  const out: number[] = [];
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v) b |= 0x80;
    out.push(b);
  } while (v);
  return out;
};
const int = (field: number, n: number) => [...varint(field * 8), ...varint(n)];
const sub = (field: number, body: number[]) => [...varint(field * 8 + 2), ...varint(body.length), ...body];
const str = (field: number, s: string) => sub(field, [...new TextEncoder().encode(s)]);
const dim = (d: number | string) => sub(1, typeof d === 'number' ? int(1, d) : str(2, d));

/** An input or output: its name, ONNX element type (1 float32, 2 uint8, 7 int64 …) and shape; a name or -1 for a size that is not fixed. */
export const onnxValue = (name: string, type: number, shape: (number | string)[]): number[] => [...str(1, name), ...sub(2, sub(1, [...int(1, type), ...sub(2, shape.flatMap(dim))]))];

/** A weight tensor: its dimensions one by one or packed, `raw` bytes of data in the file, or the file it keeps them in. */
export const onnxWeight = (name: string, dims: number[], more: { packed?: boolean; raw?: number; external?: string; type?: number } = {}): number[] => [
  ...(more.packed ? sub(1, dims.flatMap(varint)) : dims.flatMap((d) => int(1, d))),
  ...int(2, more.type ?? 1),
  ...str(8, name),
  ...(more.raw ? sub(9, new Array<number>(more.raw).fill(7)) : []),
  ...(more.external ? sub(13, [...str(1, 'location'), ...str(2, more.external)]) : []),
];

export const onnxFile = (m: { inputs: number[][]; outputs: number[][]; weights?: number[][]; nodes?: number; opset?: number }): Uint8Array =>
  new Uint8Array([
    ...int(1, 8),
    ...str(2, 'pytorch'),
    ...str(3, '2.5.1'),
    ...sub(7, [...new Array(m.nodes ?? 2).fill(0).flatMap(() => sub(1, str(4, 'Gemm'))), ...str(2, 'main'), ...(m.weights ?? []).flatMap((w) => sub(5, w)), ...m.inputs.flatMap((i) => sub(11, i)), ...m.outputs.flatMap((o) => sub(12, o))]),
    ...sub(8, [...str(1, ''), ...int(2, m.opset ?? 17)]),
  ]);

/** A small walking policy: 48 observations in, 18 actions out, one layer of weights. */
export const policyOnnx = (): Uint8Array =>
  onnxFile({ inputs: [onnxValue('obs', 1, ['batch', 48])], outputs: [onnxValue('actions', 1, [-1, 18])], weights: [onnxWeight('fc1.weight', [256, 48], { raw: 64 }), onnxWeight('fc1.bias', [256], { packed: true })] });
