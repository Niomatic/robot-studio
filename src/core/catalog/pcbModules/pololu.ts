import type { PinDef } from '../../types';
import type { PcbFootprintModel, PcbSilkMark } from '../../pcbFootprint';
import { builtin, COLOR } from '../helpers';
import { boardOutline, carrierPad, courtyard, moduleSubstrate, mountingPorts, MODULE_GAP, padLabels, pinOne } from './common';

// The drawing's mil values retain the exact nominal pitch; printed mm are rounded.
const physical: PinDef[] = [
  { id: 'EN', name: 'EN', kind: 'input', pos: [-3.175, -8.89] },
  { id: 'GND', name: 'GND', kind: 'ground', pos: [-.635, -8.89] },
  { id: 'IN+', name: 'VIN', kind: 'power_in', vmin: 6, vmax: 38, pos: [1.905, -8.89] },
  { id: 'GND', name: 'GND', kind: 'ground', pos: [4.445, -8.89] },
  { id: 'OUT+', name: 'VOUT5V', kind: 'power_out', voltage: 5, pos: [6.985, -8.89] },
];
const pads = physical.map((pin, i) => carrierPad(String(i + 1), pin.id, pin.pos!, i === 0));
const holes = [{ id: 'mount1', at: [-6.731, -8.001] as [number, number], diameter: 2.18 }, { id: 'mount2', at: [6.731, 8.001] as [number, number], diameter: 2.18 }];
const silkMarks: PcbSilkMark[] = [
  ...padLabels(pads, ['EN', 'GND', 'VIN', 'GND', 'VOUT'], (pad) => [pad.at[0], -7.64], 'left', 90),
  pinOne([-4.4, -8.89], 'right', .7),
  { kind: 'text', text: '5V REGULATOR', at: [0, 4.2], size: 1 }, { kind: 'text', text: 'POLOLU D24V50F5', at: [0, 5.9], size: .8 },
];
const models: PcbFootprintModel[] = [{ assetId: 'pololu-d24v50f5-2851', offset: [0, 0, MODULE_GAP], rotation: [0, 0, 0] }, { assetId: 'samtec-ssw-105-01-g-s', offset: [-3.175, -8.89, 0], rotation: [0, 0, 90] }, { assetId: 'samtec-htsw-105-07-g-s', offset: [-3.175, -8.89, MODULE_GAP], rotation: [180, 0, 90] }];

export const POLOLU_D24V50F5 = builtin({
  id: 'power.pololu.d24v50f5-2851', name: 'Pololu D24V50F5 5V regulator #2851', manufacturer: 'Pololu', domain: 'electronic', category: 'power', subcategory: 'DC-DC converter',
  description: 'Manufacturer reg15d fixed 5V buck with reverse-input protection. Exact 5-pin pattern, mounting holes and 1.57 mm PCB from Pololu drawing. The 5A headline is a typical thermal limit. Fixed output tolerance is ±4%; the assembled 3.5A logic branch requires measured load/voltage acceptance. IN-/OUT- share one GND terminal.',
  specs: { mpn: 'D24V50F5', item_number: 2851, input_V: '6–38; H1 cutoff at least 6.8V', output_V: 5, output_accuracy_pct: 4, typical_max_current_A: 5, carrier_logic_branch_A: 3.5, board_mm: '17.78×20.32 (0.7×0.8in)', carrier_gap_mm: MODULE_GAP, pcb_thickness_mm: 1.57, component_top_above_pcb_mm: 6.1, underside_component_mm: 1.1 },
  geometry: moduleSubstrate(17.78, 20.32, pads, holes, COLOR.pcbGreen, 1.57), pins: physical.filter((pin, i) => pin.id !== 'GND' || i === 1), ports: mountingPorts(holes),
  footprint: { width: 17.78, height: 20.32, name: 'Pololu_D24V50F5_2851_Carrier', pads, holes, courtyard: courtyard(17.78, 20.32), silk: [boardOutline(17.78, 20.32)], silkMarks, models,
    provenance: { manufacturer: 'Pololu', mpn: 'D24V50F5 / 2851', revision: 'reg15d; dimension drawing 2018-01-02', url: 'https://www.pololu.com/file/0J1436/d24v50f5-step-down-voltage-regulator-dimensions.pdf' },
    assembly: ['Fit HTSW-105-07-G-S underneath, mating with carrier SSW-105-01-G-S. Use M2×12 mm insulating supports at both Ø2.18 mm holes.', 'Top-view row: EN/GND/VIN/GND/VOUT. Both GND pads are internally connected.', 'Leave EN open. Its pull-up follows reverse-protected VIN; it is not a 3.3V logic input.', 'Use an external 4A fast branch fuse and battery undervoltage cutoff at or above 6.8V. The 3.5A logic design load includes Pi 2.5A plus ESP/peripherals 1A. Servo power bypasses this carrier.', 'Fixed 5V accuracy is ±4% and there is no trim control. Acceptance requires measurement at both controller supply headers over 6.8–8.4V input and the complete load/startup envelope. Target 4.85–5.15V steady and never outside 4.75–5.25V including ripple/transients; reject a unit or assembly that fails.', 'The 5A output rating and Samtec 5.7A-per-contact catalogue rating are conditional thermal/test figures. Verify temperature and voltage in the actual enclosure before use.', 'The bundled module model is a dimensioned envelope; vendor STEP is not redistributed without a licence.'],
  },
});
