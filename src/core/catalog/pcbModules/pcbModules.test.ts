import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { poseMatrix, round } from '../../math';
import { normalizePcbFootprint, resolvedFootprint } from '../../pcbFootprint';
import { ESP32_DEVKITC_32UE as esp, RASPBERRY_PI_ZERO_2W as pi, ADAFRUIT_PCA9685_815 as driver, ADAFRUIT_MPU6050_3886 as imu, POLOLU_D24V50F5 as buck, PHOENIX_LOGIC_INPUT as terminal, VISHAY_OE_PULLUP as resistor, TAOGLAS_WIFI_ANTENNA as antenna, PCB_MODULES } from './index';

describe('sourced H1 carrier interfaces', () => {
  it('retains every explicit interface across JSON normalization with complete logical classification', () => {
    expect(new Set(PCB_MODULES.map((module) => module.id)).size).toBe(8);
    for (const module of PCB_MODULES) {
      const f = resolvedFootprint(module);
      expect(f.verified, module.id).toBe(true);
      expect(f.warnings).toEqual([]);
      expect(normalizePcbFootprint(JSON.parse(JSON.stringify(module.footprint)), module.pins)).toEqual(module.footprint);
    }
    expect([esp, pi, driver, imu, buck, terminal, resistor].map((module) => resolvedFootprint(module).pads.length)).toEqual([38, 40, 6, 12, 5, 2, 2]);
  });
  it('matches the Espressif38-pin numbering, common grounds and actual H1 GPIO aliases', () => {
    const f = resolvedFootprint(esp), pad = (number: number) => f.pads.find((item) => item.number === String(number))!;
    expect([pad(1).pinId, pad(14).pinId, pad(19).pinId, pad(20).pinId, pad(38).pinId]).toEqual(['3V3', 'GND', 'VIN', 'CLK', 'GND']);
    expect(pad(1).at).toEqual([-12.7, 22.86]); expect(pad(20).at).toEqual([12.7, -22.86]);
    expect([pad(9).pinId, pad(33).pinId, pad(36).pinId, pad(28).pinId, pad(27).pinId]).toEqual(['D25', 'D21', 'D22', 'TX2', 'RX2']);
    expect(f.pads.filter((item) => item.pinId === 'GND')).toHaveLength(3);
    expect(esp.pins!.filter((pin) => pin.id === 'GND')).toHaveLength(1);
    expect(f.offboardPins).toContain('ANT');
  });
  it('matches the Raspberry Pi physical power/UART pins without splitting internally common rails', () => {
    const pads = resolvedFootprint(pi).pads, ids = (id: string) => pads.filter((pad) => pad.pinId === id).map((pad) => pad.number);
    expect(ids('5V')).toEqual(['2', '4']); expect(ids('3V3')).toEqual(['1', '17']);
    expect(ids('GND')).toEqual(['6', '9', '14', '20', '25', '30', '34', '39']);
    expect(pads.find((pad) => pad.number === '8')!.pinId).toBe('GPIO14'); expect(pads.find((pad) => pad.number === '10')!.pinId).toBe('GPIO15');
    expect(pads[0].at).toEqual([-24.13, 10.23]); expect(pads[39].at).toEqual([24.13, 12.77]);
    expect(resolvedFootprint(pi).holes.map((hole) => hole.at)).toContainEqual([29, 11.5]);
  });
  it('puts only the Adafruit JP3 bus on the carrier and keeps all16 actual grouped output positions on the module', () => {
    const f = resolvedFootprint(driver);
    expect(f.pads.map((pad) => [pad.number, pad.pinId])).toEqual([['JP3.1', 'V+'], ['JP3.2', 'VCC'], ['JP3.3', 'SDA'], ['JP3.4', 'SCL'], ['JP3.5', 'OE'], ['JP3.6', 'GND']]);
    expect(f.pads[0].at).toEqual([-29.21, -6.223]); expect(f.pads[5].at).toEqual([-29.21, 6.477]);
    expect(f.offboardPins).toHaveLength(16);
    expect(driver.pins!.find((pin) => pin.id === 'PWM0')!.pos).toEqual([-24.13, -6.223]);
    expect(driver.pins!.find((pin) => pin.id === 'PWM8')!.pos).toEqual([3.81, -6.223]);
    expect(driver.pins!.find((pin) => pin.id === 'V+')!.kind).toBe('passive');
    expect(f.holes[0].at).toEqual([-27.94, -9.525]); expect(f.holes[2].at).toEqual([27.94, 9.525]);
    expect(f.assembly.join(' ')).toContain('ONLY the PWM signal');
    for (const pin of driver.pins!.filter((item) => item.id.startsWith('PWM'))) {
      expect(driver.geometry.primitives.some((primitive) => primitive.material === 'metal' && primitive.shape.type === 'box' && primitive.shape.size[0] === .64 && primitive.position?.[0] === pin.pos![0] && primitive.position?.[1] === pin.pos![1] && Math.abs(8 - primitive.position![2]) < primitive.shape.size[2] / 2), pin.id + ' has an actual upper signal post').toBe(true);
    }
  });
  it('distinguishes Adafruit VIN from the regulator output and resolves the two ground contacts', () => {
    const f = resolvedFootprint(imu);
    expect(f.pads.slice(0, 6).map((pad) => pad.pinId)).toEqual(['VCC', '3VO', 'GND', 'SCL', 'SDA', 'INT']);
    expect(f.pads.slice(6).map((pad) => pad.pinId)).toEqual(['AD0', 'FSYNC', 'SCL_EXT', 'SDA_EXT', 'CLKIN', 'GND']);
    expect(f.pads[0].at[1]).toBe(-6.35); expect(f.pads[6].at[1]).toBe(6.35);
    expect(imu.pins!.find((pin) => pin.id === '3VO')!.kind).toBe('power_out');
  });
  it('uses the Pololu offset5-pin row, source-specific terminal pitch and formed resistor pitch', () => {
    const f = resolvedFootprint(buck);
    expect(f.pads.map((pad) => pad.pinId)).toEqual(['EN', 'GND', 'IN+', 'GND', 'OUT+']);
    expect(f.pads[0].at).toEqual([-3.175, -8.89]); expect(f.pads[4].at).toEqual([6.985, -8.89]);
    expect(f.holes[1]).toEqual({ id: 'mount2', at: [6.731, 8.001], diameter: 2.18 });
    expect(resolvedFootprint(terminal).pads.map((pad) => pad.at)).toEqual([[-2.54, 0], [2.54, 0]]);
    expect(resolvedFootprint(resistor).pads.map((pad) => pad.at)).toEqual([[-5.08, 0], [5.08, 0]]);
    expect(resistor.ports!.find((port) => port.id === 'seat')).toMatchObject({ position: [0, 0, 0], axis: [0, 0, -1] });
  });
  it('aligns every socket and inverted mating-header contact with its carrier drill pattern', () => {
    const key = (x: number, y: number) => `${round(x, 5)},${round(y, 5)}`;
    for (const module of [esp, pi, driver, imu, buck]) {
      const f = resolvedFootprint(module), expected = new Set(f.pads.map((pad) => key(...pad.at)));
      for (const family of ['ssw', 'htsw']) {
        const headers = f.models.filter((model) => model.assetId.startsWith('samtec-' + family));
        if (module === esp && family === 'htsw') continue; // Factory header is not sourced as Samtec.
        const contacts = new Set<string>();
        for (const model of headers) {
          const match = model.assetId.match(/-(1\d{2})-\d{2}-g-([sd])$/)!;
          const count = Number(match[1]) - 100, rows = match[2] === 'd' ? 2 : 1;
          const matrix = poseMatrix(model.offset, model.rotation);
          // Source model pin1=(0,0); each position advances -Y; second row is +X.
          for (let row = 0; row < rows; row++) for (let index = 0; index < count; index++) {
            const contact = new Vector3(row * 2.54, -index * 2.54, 0).applyMatrix4(matrix);
            contacts.add(key(contact.x, contact.y));
            expect(contact.z, model.assetId).toBeCloseTo(family === 'htsw' ? 12 : 0, 6);
          }
          const normal = new Vector3(0, 0, 1).transformDirection(matrix);
          expect(normal.z, model.assetId).toBeCloseTo(family === 'htsw' ? -1 : 1, 6);
        }
        expect(contacts, `${module.id}: ${family} drill alignment`).toEqual(expected);
      }
    }
  });
  it('keeps the RF feed unsited and provides a real flex-face mounting interface', () => {
    expect(antenna.refPrefix).toBe('ANT');
    expect(antenna.pins!.every((pin) => pin.pos === undefined)).toBe(true);
    expect(esp.pins!.find((pin) => pin.id === 'ANT')!.pos).toBeUndefined();
    expect(antenna.ports!.find((port) => port.id === 'adhesive')).toMatchObject({ position: [0, 0, .1], axis: [0, 0, 1] });
    expect(resolvedFootprint(terminal).assembly.join(' ')).toContain('4 A fast fuse');
    expect(terminal.specs.logic_branch_design_A).toBe(3.5);
    expect(resolvedFootprint(buck).assembly.join(' ')).toContain('4.75–5.25V');
  });
});
