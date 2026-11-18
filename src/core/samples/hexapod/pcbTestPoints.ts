import { TEST_POINT_SMD } from '../../catalog/testPoints';
import type { PcbGraphic } from '../../pcbGraphics';
import type { Vec2 } from '../../types';
import type { Assembler, Run } from './assembler';
import { BOARD, TOP } from './dims';
import { at } from './kit';

/**
 * Where H1's carrier is probed when it is first powered (brief 160): the battery input and ground side by side beside the
 * battery terminal, the 5 V rail beside its regulator, the 3.3 V rail. Each is a test pad of the board's own copper
 * (brief 159) — nothing to buy, no paste — laid on a track of its rail, or for ground in the top ground pour, so nothing
 * is routed for it; IPC-D-356 lists them for the bare-board test. Board mm, as the routed copper has them.
 */
export const H1_TEST_POINTS: { net: string; at: Vec2; label: string; labelAt: Vec2 }[] = [
  { net: 'VBAT', at: [30.34, 25.83], label: 'VBAT', labelAt: [26.8, 25.83] },
  { net: 'GND', at: [30, 31], label: 'GND', labelAt: [30, 33.2] },
  { net: '+5V', at: [130.5, 31.38], label: '5V', labelAt: [127.7, 31.38] },
  { net: '+3V3', at: [32.66, 89.68], label: '3V3', labelAt: [32.66, 91.9] },
];

/** Each test pad as a part on the carrier: in 3D on its top face, on the net it probes, placed on the board. */
export function buildH1TestPoints(asm: Assembler, run: Run, group: string): string[] {
  const boardTop = TOP + BOARD.lift + BOARD.thickness;
  return H1_TEST_POINTS.map(({ net, at: [x, y] }) => {
    const id = asm.add(TEST_POINT_SMD, group, `Test point · ${net}`, at([x - BOARD.width / 2, BOARD.height / 2 - y, boardTop]));
    run({ type: 'net.connect', net, pins: [{ partId: id, pinId: '1' }] });
    run({ type: 'pcb.place', partId: id, x, y, rotation: 0, side: 'top' });
    return id;
  });
}

/** What each pad is, printed beside it, clear of the reference its footprint prints above it (TP1 …). */
export const h1TestPointLabels = (): PcbGraphic[] => H1_TEST_POINTS.map(({ label, labelAt }) => ({ id: `TP_${label}`, layer: 'top-silk', kind: 'text', at: labelAt, text: label, height: 1, rotation: 0, width: .15 }));
