import { PCB_ENGINEERING_SOURCES } from '../../pcbEngineering';
import { normalizePcbEngineering, type PcbEngineeringSpec } from '../../pcbEngineeringSpec';
import type { Project } from '../../types';

/** Prototype operating assumptions, retained with the manufactured board; not test results. */
export function h1PcbEngineering(project: Project): PcbEngineeringSpec {
  const budgets = [['+5V', 3.5], ['GND', 3.6], ['VBAT', 3.5], ['+3V3', .05]] as const;
  return normalizePcbEngineering({
    temperatureRise: 20, ambient: 40, minCopper: .06, minPlating: .02, widthTolerance: .2, drillTolerance: .1,
    currents: budgets.map(([name, current]) => {
      const found = project.nets.filter((net) => net.name === name);
      if (found.length !== 1) throw new Error(`H1 engineering budget needs exactly one ${name} net.`);
      return { netId: found[0].id, current };
    }),
    notes: [
      'Ground and controller 3V3 pours use solid pad connections: the existing dense header routing leaves incomplete isolated thermal spokes at two contacts. Original 1 mm supply/return tracks remain. Account for plane thermal mass when soldering the carrier headers; assembly and load measurements remain required.',
      'H1 carrier only: 3.5 A logic design budget (Pi 2.5 A plus ESP/peripherals 1 A), 3.6 A common-return budget, 50 mA on 3V3. Servo power/return current stays in the external UBEC/star harness; only PWM signals connect to driver headers. Driver V+ remains unconnected.',
      'Order 2 oz nominal 70 µm copper with finished minimum 60 µm; minimum PTH plating 20 µm. Obtain fabricator confirmation of 20% maximum width loss and ±0.10 mm finished-hole tolerance.',
      'Prototype operating condition: 40 °C ambient and 20 °C copper-rise target (60 °C copper). This does not prove Pi/component temperatures from an uncoupled copper estimate; verify all component temperature ratings in the assembled enclosure.',
      'External 4 A fast fuse on the 2S VBAT logic branch; undervoltage cutoff at or above 6.8 V. Verify fuse/wire coordination. The Samtec 5.7 A/contact family figure is a conditional two-positions-powered test rating.',
      'Pololu D24V50F5 fixed 5 V accuracy is ±4%, with no trim. Measure at the Pi 5V/GND and ESP VIN/GND headers over 6.8–8.4 V input, Pi 0–2.5 A and ESP/peripherals 0–1 A including startup. Chosen acceptance margin: 4.85–5.15 V steady; never outside 4.75–5.25 V including ripple/transients. Reject failing units/assemblies.',
      'Voltage and temperature acceptance require physical measurements; native DRC/export readiness and hardware validation are separate. Remove the ESP32 completely before USB programming; reinstall only with USB disconnected and carrier power off.',
    ],
    sources: [
      ...PCB_ENGINEERING_SOURCES,
      'https://www.pololu.com/product/2851',
      'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#power-supply',
      'https://pip-assets.raspberrypi.com/categories/584-raspberry-pi-zero-2-w/documents/RP-008359-DS-1-raspberry-pi-zero-2-w-product-brief.pdf',
      'https://suddendocs.samtec.com/catalog_english/ssw_th.pdf',
      'https://suddendocs.samtec.com/catalog_english/tsw_th.pdf',
      'https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts',
    ],
  });
}
