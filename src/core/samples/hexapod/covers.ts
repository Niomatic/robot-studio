import { holePort } from '../../boardModule';
import type { Assembler } from './assembler';
import { BOARD, BOARD_POSTS, COVER, TOP } from './dims';
import { at } from './kit';
import type { Body } from './mechanics';
import { PART } from './parts';

/**
 * The covers of the hexapod (briefs 25, 76): parts that carry nothing and drive nothing —
 * the robot works without them — and that no leg reaches in any pose. For now one: the
 * canopy over the electronics.
 */

const POST = `fastener.standoff.m3x${COVER.post}-mf`;

export interface Cover {
  group: string;
  shell: string;
  line: string;
}

export function buildCover(asm: Assembler, body: Body): Cover {
  const group = asm.group('Top cover', body.group);
  const onBoard = TOP + BOARD.lift + BOARD.thickness;
  const roof = onBoard + COVER.post;
  // Four standoffs on the controller board. Their studs go down through its holes into the standoffs it stands on: they are what holds the board.
  const posts = BOARD_POSTS.map((p, i) => asm.fixed(POST, group, `Cover standoff ${i + 1}`, at([p[0], p[1], onBoard]), `${body.board}.${holePort('CHASSIS' + (i + 1), 'top')}`, 'bottom'));
  const shell = asm.fixed(PART.cover, group, 'Top cover', at([0, 0, roof]), `${posts[0]}.top`, 'post_1');
  BOARD_POSTS.forEach((_, i) => asm.screw('m3x6', `${shell}.screw_${i + 1}`, group));
  const line = asm.fixed(PART.coverLine, group, 'Cover line', at([0, 0, roof + COVER.wall - COVER.line.depth]), `${shell}.line`, 'seat');
  return { group, shell, line };
}
