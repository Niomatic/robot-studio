import { ROUTE_LABEL, type ProgramItem } from './program';
import { STEP_FOLDER } from './layout';
import { ownNote, type BuildPlan } from './plan';
import { makeGroupTitle } from './status';

/** The words that travel with the files: what the build folder holds, and how a controller is programmed. */

export function readmeText(plan: BuildPlan, date: string): string {
  const lines = [`${plan.robot} — what it takes to build it`, `Written by Robot Studio on ${date}. Do the steps in order.`, ''];
  lines.push(`1. Make the custom parts — ${STEP_FOLDER.make}/`);
  if (!plan.make.length) lines.push('   Nothing to make: every part is bought.');
  for (const g of plan.make) {
    lines.push(`   ${makeGroupTitle(g.process, g.material)} (${g.process}/)${g.recipe ? ` — every part: ${g.recipe}` : ''}`);
    for (const i of g.items) {
      const note = ownNote(i, g);
      lines.push(`   - ${i.quantity} × ${i.name}${i.formats.length ? ` — ${i.file}.${i.formats.join(', .')}` : ' — no exact geometry: no file'}${i.stock ? `, from ${i.stock}` : ''}${note ? `\n     ${note.replaceAll('\n', '\n     ')}` : ''}`);
    }
  }
  lines.push('   STL is for a 3D printer\'s slicer; STEP is the exact solid, for CNC, cutting and any CAD program; DXF is the outline a laser cuts a sheet part by.', '   The PDF is the part\'s drawing: its sizes, holes, threads and tolerances, what it is made of and how — hand it over with the part\'s file.', '');
  lines.push(`2. Order the circuit board — ${STEP_FOLDER.board}/`);
  lines.push(
    plan.board
      ? `   Upload ${plan.slug}-gerbers.zip to a board house (2 layers, ${plan.board.width} × ${plan.board.height} mm). bom.csv and positions.csv are for assembly; ${plan.slug}.kicad_pcb opens in KiCad.`
      : '   Nothing is placed on the board yet.',
    '',
  );
  lines.push(`3. Buy the standard parts — ${STEP_FOLDER.buy}/`);
  lines.push('   shopping-list.pdf is laid out to print; shopping-list.csv has every designator and every wire\'s cut lengths.', '');
  lines.push(`4. Program the controllers — ${STEP_FOLDER.program}/`);
  if (!plan.program.length) lines.push('   No controller.');
  for (const p of plan.program) lines.push(`   - ${p.partId} ${p.board} (${ROUTE_LABEL[p.route]}): ${p.folder}/HOW-TO.txt`);
  return `${lines.join('\n')}\n`;
}

export function howToText(item: ProgramItem, binaries: string[]): string {
  const lines = [`${item.partId} — ${item.board}`, `${item.name}`, '', `How: ${ROUTE_LABEL[item.route]}`, item.how, ''];
  if (item.fqbn) lines.push(`Board name (FQBN): ${item.fqbn}`);
  lines.push(`Sources: ${item.files.length ? item.files.join(', ') : 'none yet'}`, `Pin map: ${item.pinMap} — made from the wiring, do not edit it by hand.`);
  if (item.route === 'built-in') {
    lines.push(
      binaries.length ? `Compiled program: compiled/${binaries.join(', compiled/')}` : 'Compiled program: none — build it in Robot Studio (Code or Build → Program) and export again.',
      '',
      'From Robot Studio: Build → Program, or Code → Program.',
      ...(item.sketch ? [`By hand, in this folder: arduino-cli compile --fqbn ${item.fqbn} ${item.sketch}`, `  then: arduino-cli upload --fqbn ${item.fqbn} --port <port> ${item.sketch}`, `The ${item.sketch}/ folder also opens in the Arduino IDE as it is.`] : []),
    );
  }
  return `${lines.join('\n')}\n`;
}
