import { box, extrude, rectPoints } from '../../catalog/helpers';
import type { PinDef, Primitive, Vec2, Vec3 } from '../../types';

export const LIGHTING = {
  strip: 'tripod.led.neopixel-2963-single',
  ring: 'tripod.led.neopixel-2963-ring38',
  driver: 'tripod.driver.neodriver-5766',
  pitch_mm: 1000 / 60,
  ring_radius_mm: 101,
  ring_pixels: 38,
  front_first: 38,
  front_pixels: 4,
  shin_first: 42,
  shin_pixels: 3,
  pixels: 45,
  i2c_address: 0x60,
  seesaw_pin: 15,
  brightness: 40,
  // Conservative old-generation pixel allowance; verify the exact supplied strip and temperature.
  full_white_budget_A: 45 * .06,
  source: 'https://www.adafruit.com/product/2963',
  driver_source: 'https://learn.adafruit.com/adafruit-neodriver-i2c-to-neopixel-driver/pinouts',
} as const;

const stripPins = (input: Vec2, output: Vec2): PinDef[] => [
  { id: '5V', name: '+5V', kind: 'power_in', vmin: 4.5, vmax: 5.25, pos: input },
  { id: 'GND', name: 'GND', kind: 'ground', pos: input },
  { id: 'DIN', name: 'DIN', kind: 'input', functions: ['NEOPIXEL'], pos: input },
  { id: 'DOUT', name: 'DOUT', kind: 'output', functions: ['NEOPIXEL'], pos: output },
];

const strip = (id: string, name: string, pixels: number, geometry: Primitive[], pins: PinDef[], contactHeight = .125): Record<string, unknown> => ({
  id, name, domain: 'electronic', category: 'display', group: 'electronics', refPrefix: 'LED', manufacturer: 'Adafruit',
  description: `Purchased Adafruit #2963 Mini Skinny RGB NeoPixel strip, cut at its marked pixel boundaries (${pixels} pixel${pixels === 1 ? '' : 's'}). Remove the IP65 sleeve for the 5 mm bare-flex mounting channel. Flex is 60 pixels/m nominal; measure the supplied cut spacing and bare package thickness before making final holders. The 0.25 mm flex and 1.75 mm LED envelopes are assembly assumptions, not a vendor thickness drawing. Only the LED lens is emissive.`,
  tags: ['neopixel', 'lighting', 'rgb', 'purchased', 'tripod'],
  specs: { mpn: '2963', pixels, pixels_per_m: 60, cut_length_mm: pixels * LIGHTING.pitch_mm, bare_width_mm: 5, cased_width_mm: 7.5, cased_thickness_mm: 4, supply_V: 5, conservative_full_white_A: pixels * .06, source: LIGHTING.source, mass_assumption_g_per_pixel: .2, note: 'May ship with WS2812B or SK6812 LEDs. Do not feed from the 6 V servo rail. Cut only on the printed cut marks; replace nominal pitch with the measured reel pitch before assembly. Mass uses an unmeasured 0.2 g/pixel allowance.' },
  mass_g: Math.round(pixels * .2 * 10) / 10,
  geometry: { primitives: geometry }, pins,
  ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Bare flex backing, retained by removable adhesive and the designed channel.' }, ...pins.map((pin) => ({ id: `pin_${pin.id}`, kind: 'axis', position: [...pin.pos!, contactHeight], axis: [0, 0, 1], note: 'Solder-pad centre on the bare flexible strip.' }))],
});

function ringModule(): Record<string, unknown> {
  const r = LIGHTING.ring_radius_mm;
  const angle = LIGHTING.ring_pixels * LIGHTING.pitch_mm / r;
  const start = Math.PI + (2 * Math.PI - angle) / 2;
  const point = (radius: number, a: number): Vec2 => [radius * Math.cos(a), radius * Math.sin(a)];
  const edge = (radius: number, reverse = false): Vec2[] => Array.from({ length: 153 }, (_, i) => point(radius, start + angle * (reverse ? 152 - i : i) / 152));
  const backing: Primitive = { shape: { type: 'extrude', points: [...edge(r + .125), ...edge(r - .125, true)], height: 5 }, position: [0, 0, 2.5], color: '#e6e7df', material: 'pcb' };
  const pixels = Array.from({ length: LIGHTING.ring_pixels }, (_, i): Primitive => {
    const a = start + (i + .5) * LIGHTING.pitch_mm / r;
    const xy = point(r + 1, a);
    return box([1.75, 3.5, 3.5], [...xy, 2.5], '#f4f9ff', 'emissive', [0, 0, a * 180 / Math.PI]);
  });
  return strip(LIGHTING.ring, 'NeoPixel status ring · 38 pixels', LIGHTING.ring_pixels, [backing, ...pixels], stripPins(point(r, start), point(r, start + angle)), 2.5);
}

function driverModule(): Record<string, unknown> {
  const holes: Vec2[] = [[-10.16, -10.16], [10.16, -10.16], [-10.16, 2.54], [10.16, 2.54]];
  return {
    id: LIGHTING.driver, name: 'Adafruit NeoDriver #5766', manufacturer: 'Adafruit', domain: 'electronic', category: 'driver', group: 'electronics', refPrefix: 'U',
    description: 'Purchased ATtiny1616/seesaw I²C NeoPixel driver. VIN follows the 3.3 V logic supply; its charge pump produces 5 V data. Feed LEDs from a separate regulated 5 V rail, never from STEMMA power. Board outline, mounting and pad coordinates follow the released Adafruit Eagle CAD; small component interiors are omitted. Adafruit Industries, designed by Limor Fried/Ladyada; source CAD is CC BY-SA, preserve that attribution with redistributed derived CAD.',
    specs: { mpn: '5766', i2c_address: '0x60', seesaw_pixel_pin: 15, board_mm: '25.4×25.4 nominal CAD; product rounds to 25.3', height_mm: 10.3, logic_V: 3.3, leds: LIGHTING.pixels, source: LIGHTING.driver_source, cad_source: 'https://github.com/adafruit/Adafruit-NeoDriver-STEMMA-QT-PCB' }, mass_g: 4.4,
    geometry: { primitives: [
      extrude(rectPoints(25.4, 25.4, 2.54), 1.6, [0, 0, .8], '#1d242b', 'pcb', { circles: holes.map(([x, y]): Vec3 => [x, y, 1.25]) }),
      box([7, 7, 8.7], [-5.35, 7.72, 5.95], '#2b7147', 'plastic'),
      box([10.5, 7, 8.7], [3.5, 7.72, 5.95], '#2b7147', 'plastic'),
      box([3, 3, .7], [0, -2.032, 1.95], '#333842', 'plastic'),
    ] },
    pins: [
      { id: 'VIN', name: 'VIN · logic', kind: 'power_in', vmin: 3, vmax: 5.5, pos: [-6.35, -10.16] },
      { id: 'GND', name: 'GND', kind: 'ground', pos: [-3.81, -10.16] },
      { id: 'SCL', name: 'SCL', kind: 'io', functions: ['I2C_SCL'], pos: [-1.27, -10.16] },
      { id: 'SDA', name: 'SDA', kind: 'io', functions: ['I2C_SDA'], pos: [1.27, -10.16] },
      { id: 'NEO', name: 'NEO · 5V data', kind: 'output', functions: ['NEOPIXEL'], pos: [3.5, 7.62] },
      { id: '5VIN', name: '5Vin · LED power', kind: 'power_in', vmin: 4.5, vmax: 5.25, pos: [-7.05, 7.62] },
      { id: '5VO', name: '5Vo · passthrough', kind: 'passive', pos: [7, 7.62] },
    ],
    ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }, ...holes.map((at, i) => ({ id: `mount${i + 1}`, kind: 'hole', position: [...at, 0], axis: [0, 0, -1], diameter: 2.5 }))],
  };
}

export function t2LightingModules(): Record<string, unknown>[] {
  return [ringModule(), strip(LIGHTING.strip, 'NeoPixel light insert · one pixel', 1, [box([LIGHTING.pitch_mm, 5, .25], [0, 0, .125], '#e5e6df', 'pcb'), box([3.5, 3.5, 1.75], [0, 0, 1.125], '#f4f9ff', 'emissive')], stripPins([-LIGHTING.pitch_mm / 2, 0], [LIGHTING.pitch_mm / 2, 0])), driverModule()];
}

/** Logical chain order is also the firmware's pixel index contract. */
export interface T2Lights { ring: string; front: string[]; shins: string[] }

export function connectLights(connect: (name: string, ...pins: string[]) => void, driver: string, lights: T2Lights): void {
  const chain = [lights.ring, ...lights.front, ...lights.shins];
  if (lights.front.length !== LIGHTING.front_pixels || lights.shins.length !== LIGHTING.shin_pixels) throw new Error('T2 lighting needs four front inserts and three shin inserts.');
  chain.forEach((part, i) => connect(`LIGHT_DATA_${i}`, i ? `${chain[i - 1]}.DOUT` : `${driver}.NEO`, `${part}.DIN`));
}
