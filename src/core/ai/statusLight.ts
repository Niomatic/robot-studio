import type { TrialResult } from './trial';
import type { AiModel } from './types';

export const STATUS_LIGHT_EXAMPLE = 'status-light';
export const STATUS_LIGHT_NAME = 'Status light classifier';
export const STATUS_LIGHT_SAMPLES = ['green', 'amber'] as const;
export const STATUS_LIGHT_SIZE = 32;
export const STATUS_LIGHT_FILE = 'status-light.onnx';
export const STATUS_LIGHT_SHA256 = '542abb0b093e923be79966ea7bb4319399a8e6ec57da3669285f02bf7b9253aa';
export type StatusLightSample = (typeof STATUS_LIGHT_SAMPLES)[number];

export interface StatusLightResult {
  sample: StatusLightSample;
  label: 'Green' | 'Amber';
  scores: Record<StatusLightSample, number>;
  trial: TrialResult;
}

export function isStatusLightExample(model: AiModel): boolean {
  return model.origin.kind === 'example' && model.origin.example === STATUS_LIGHT_EXAMPLE && model.format === 'onnx' &&
    model.files.some((file) => file.path === model.main && file.sha256 === STATUS_LIGHT_SHA256);
}

type Colour = [number, number, number];
const LAMPS: Record<StatusLightSample, Colour> = { green: [85, 226, 175], amber: [255, 186, 78] };

/** The two synthetic sample images. The thumbnail and the model's input use these same RGB bytes. */
export function statusLightPixels(sample: StatusLightSample) {
  const side = STATUS_LIGHT_SIZE;
  const pixels = new Uint8Array(side * side * 3);
  const paint = (colour: Colour, inside: (x: number, y: number) => boolean) => {
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        if (inside(x, y)) pixels.set(colour, (y * side + x) * 3);
      }
    }
  };
  const rect = (colour: Colour, left: number, top: number, right: number, bottom: number) =>
    paint(colour, (x, y) => x >= left && x <= right && y >= top && y <= bottom);
  const circle = (colour: Colour, x: number, y: number, radius: number) =>
    paint(colour, (px, py) => (px - x) ** 2 + (py - y) ** 2 <= radius ** 2);

  const centre = (side - 1) / 2;
  rect([24, 38, 58], 0, 0, 31, 31);
  rect([77, 105, 118], 2, 5, 29, 26);
  rect([32, 62, 66], 3, 6, 28, 25);
  for (const y of [10, 15, 21]) {
    rect([70, 97, 105], 5, y, 26, y);
    rect([181, 156, 101], 4, y - 1, 6, y);
    rect([181, 156, 101], 25, y, 27, y + 1);
  }
  for (const x of [4, 27]) for (const y of [7, 24]) circle([16, 29, 40], x, y, 1);
  rect([22, 31, 39], 9, 9, 22, 22);
  circle([88, 107, 109], centre, centre, 6.8);
  circle([34, 49, 53], centre, centre, 5.9);
  circle(LAMPS[sample], centre, centre, 4.4);
  circle([244, 251, 230], 14, 14, 1.2);
  return pixels;
}

/** Normalized RGB, in NCHW order for the model's image input. */
export function statusLightInput(sample: StatusLightSample): number[] {
  return statusLightRgbInput(statusLightPixels(sample));
}

export function statusLightRgbInput(pixels: Uint8Array): number[] {
  const input: number[] = [];
  for (let channel = 0; channel < 3; channel++) {
    for (let index = channel; index < pixels.length; index += 3) input.push(pixels[index]! / 255);
  }
  return input;
}

/** A 24-bit bitmap of the sample, encoded as a browser image without loading any files. */
export function statusLightImage(sample: StatusLightSample): string {
  const side = STATUS_LIGHT_SIZE;
  const pixels = statusLightPixels(sample);
  const headerSize = 54;
  const bytes = new Uint8Array(headerSize + pixels.length);
  const header = new DataView(bytes.buffer);
  header.setUint16(0, 0x4d42, true);
  header.setUint32(2, bytes.length, true);
  header.setUint32(10, headerSize, true);
  header.setUint32(14, 40, true);
  header.setInt32(18, side, true);
  header.setInt32(22, -side, true);
  header.setUint16(26, 1, true);
  header.setUint16(28, 24, true);
  for (let index = 0; index < pixels.length; index += 3) {
    bytes[headerSize + index] = pixels[index + 2]!;
    bytes[headerSize + index + 1] = pixels[index + 1]!;
    bytes[headerSize + index + 2] = pixels[index]!;
  }
  return `data:image/bmp;base64,${btoa(String.fromCharCode(...bytes))}`;
}
