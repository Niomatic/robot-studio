import { STATUS_LIGHT_SIZE } from '@core/ai/statusLight';

function varint(value: number): number[] {
  const bytes: number[] = [];
  while (value >= 128) {
    bytes.push((value & 127) | 128);
    value >>>= 7;
  }
  bytes.push(value);
  return bytes;
}

const number = (field: number, value: number): number[] => [field * 8, ...varint(value)];
const message = (field: number, body: readonly number[]): number[] => [field * 8 + 2, ...varint(body.length), ...body];
const string = (field: number, value: string): number[] => message(field, [...Buffer.from(value)]);

function tensorInfo(name: string, dimensions: number[]): number[] {
  const shape = dimensions.flatMap((size) => message(1, number(1, size)));
  return [...string(1, name), ...message(2, message(1, [...number(1, 1), ...message(2, shape)]))];
}

const axes = (name: string, values: number[]): number[] => [
  ...number(1, values.length), ...number(2, 7), ...values.flatMap((value) => number(7, value)), ...string(8, name),
];

function node(operator: string, inputs: string[], output: string): number[] {
  return message(1, [...inputs.flatMap((input) => string(1, input)), ...string(2, output), ...string(4, operator)]);
}

/** ONNX opset 17. Hand-set weights yield green–red and red–green scores for the light at the centre of each sample. */
export function statusLightOnnx(): Buffer {
  const weights = Buffer.alloc(6 * 4);
  [-4, 4, 4, -4, 0, 0].forEach((value, index) => weights.writeFloatLE(value, index * 4));
  const centre = STATUS_LIGHT_SIZE / 2;
  const graph = [
    ...node('Slice', ['image', 'start', 'end', 'axes'], 'lamp'),
    ...node('GlobalAveragePool', ['lamp'], 'average'),
    ...node('Flatten', ['average'], 'colour'),
    ...node('MatMul', ['colour', 'weights'], 'logits'),
    ...node('Softmax', ['logits'], 'scores'),
    ...string(2, 'status_light'),
    ...message(5, axes('start', [centre - 3, centre - 3])),
    ...message(5, axes('end', [centre + 3, centre + 3])),
    ...message(5, axes('axes', [2, 3])),
    ...message(5, [...number(1, 3), ...number(1, 2), ...number(2, 1), ...string(8, 'weights'), ...message(9, [...weights])]),
    ...message(11, tensorInfo('image', [1, 3, STATUS_LIGHT_SIZE, STATUS_LIGHT_SIZE])),
    ...message(12, tensorInfo('scores', [1, 2])),
  ];
  return Buffer.from([...number(1, 8), ...string(2, 'Robot Studio'), ...message(7, graph), ...message(8, number(2, 17))]);
}
