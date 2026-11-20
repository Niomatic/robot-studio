import { PLATFORM_INFO } from '../extensions';
import { MAKING_OP } from '../making';
import { SHOP_INFO } from '../shops';
import type { AssemblyPlan, KitLine } from './assembly';
import { bringUp, MOUNT_LABEL, type BoardPlan } from './boards';
import { STEP_FOLDER, boardFiles } from './layout';
import { benchTools, MAKE_FORMATS, ownNote, type BenchLine } from './make';
import { refRanges, type BuildPlan } from './plan';
import { ROUTE_LABEL, type ProgramItem } from './program';
import { makeGroupTitle } from './status';

/** The words that travel with the files: what the build folder holds, how its boards are checked, how it goes together. */

export function readmeText(plan: BuildPlan, date: string): string {
  const lines = [`${plan.robot} — what it takes to build it`, `Written by Robot Studio on ${date}. Do the steps in order.`, ''];

  lines.push(`1. Buy the standard parts — ${STEP_FOLDER.buy}/`);
  lines.push(plan.buy.length || plan.wires.length ? "   shopping-list.pdf is laid out to print; shopping-list.csv has every designator and every wire's cut lengths." : '   Nothing is bought.', '');

  lines.push(`2. Make the custom parts and the circuit boards — ${STEP_FOLDER.make}/`);
  const groups = plan.make.filter((g) => g.shop !== 'pcb');
  const boards = plan.boards.filter((b) => b.facts);
  if (!groups.length && !boards.length) lines.push('   Nothing to make: every part is bought.');
  for (const g of groups) {
    lines.push(`   ${makeGroupTitle(g.shop, g.material)} (${g.shop}/) — ${SHOP_INFO[g.shop].machine}${g.recipe ? `. Every part: ${g.recipe}` : ''}`);
    for (const i of g.items) {
      const note = ownNote(i, g);
      const files = i.formats.length ? ` — ${i.formats.map((f) => `${i.file}${MAKE_FORMATS[f].ext}`).join(', ')}` : ' — no exact geometry: no file';
      lines.push(`   - ${i.quantity} × ${i.name}${files}${i.stock ? `, from ${i.stock}` : ''}${note ? `\n     ${note.replaceAll('\n', '\n     ')}` : ''}`);
    }
  }
  lines.push(
    '   Each part is written in the files its process is made from: a print as STL and 3MF (laid on the bed as it is printed) for the slicer;',
    '   a machined part as STEP, the exact solid a CAM program cuts from; a laser-cut part as its outline, DXF and SVG at 1 : 1.',
    "   -drawing.pdf is the part's drawing — its views, every size from its datum, holes, threads, tolerances, what it is made of and how —",
    '   to make it or check it by hand, and to print; -drawing.dxf is the same drawing for a CAD or CAM program.',
  );
  if (plan.bench.length) lines.push('   bench-work.txt lists what is done to the parts after the machines — drilled, reamed, tapped, pressed in — and the tools it takes.');
  for (const b of boards) {
    const f = boardFiles(plan, b);
    const inside = (path: string) => path.slice(f.folder.length + 1);
    lines.push(`   Circuit board: ${b.name} (${b.facts!.layers} layers, ${b.facts!.width} × ${b.facts!.height} mm) — ${f.folder}/`);
    lines.push(
      `   - Order: upload ${inside(f.zip)} to a board house (ODB++ and IPC-2581 beside it for a house that asks for them).`,
      `   - Assemble: ${inside(f.guide)} shows what goes where, to solder it by hand; ${inside(f.bom)} and ${inside(f.positions)} are for an assembly house.`,
      `   - Test: follow ${inside(f.bringUp)} before the board goes into the robot.`,
    );
  }
  lines.push('');

  lines.push(`3. Program the controllers — ${STEP_FOLDER.program}/`);
  const controllers = [...plan.boards.flatMap((b) => b.controllers.map((p) => ({ p, on: b.name }))), ...plan.controllers.map((p) => ({ p, on: 'a bought board' }))];
  if (!controllers.length) lines.push('   The robot has no controller.');
  for (const { p, on } of controllers) lines.push(`   - ${p.partId} ${p.board}, on ${on} (${ROUTE_LABEL[p.route]}): ${p.folder}/HOW-TO.txt`);
  lines.push('');

  lines.push(`4. Assemble the robot — ${STEP_FOLDER.assemble}/`);
  lines.push(plan.assembly.stages.length ? `   assembly.txt: ${plan.assembly.steps.length ? `${plan.assembly.steps.length} steps written by its designer, and ` : ''}the kit of every sub-assembly, in the order they are built.` : '   The robot has no parts yet.', '');

  lines.push(`5. Apps and tools — ${STEP_FOLDER.apps}/`);
  if (!plan.apps.length) lines.push('   None was made for this robot.');
  for (const g of plan.apps) for (const app of g.apps) lines.push(`   - ${app.title} (${PLATFORM_INFO[g.platform].label.toLowerCase()}): ${app.id}/${app.description ? ` — ${app.description}` : ''}`);
  return `${lines.join('\n')}\n`;
}

const kitLine = (k: KitLine) => `     ${String(k.quantity).padStart(3)} × ${k.name}${k.made ? ' (made)' : ''}  [${refRanges(k.refs, 34)}]`;

/** How the robot goes together: the steps its designer wrote, then the kit of every sub-assembly in the order they are built. */
export function assemblyText(robot: string, assembly: AssemblyPlan): string {
  const lines = [`${robot} — how it goes together`, ''];
  if (assembly.steps.length) {
    lines.push('THE STEPS', '');
    assembly.steps.forEach((s, i) => {
      lines.push(`${i + 1}. ${s.title}${s.assembly ? `  (${s.assembly})` : ''}`);
      if (s.text) lines.push(`   ${s.text.replaceAll('\n', '\n   ')}`);
      if (s.tools.length) lines.push(`   Tools: ${s.tools.join(', ')}`);
      for (const k of s.kit) lines.push(kitLine(k));
      lines.push('');
    });
    if (assembly.tools.length) lines.push(`Tools in all: ${assembly.tools.join(', ')}`, '');
  } else lines.push('No steps have been written for this robot yet. What follows is the order its sub-assemblies give:', 'each is built before the one it goes into.', '');

  lines.push('THE KITS, IN THE ORDER THEY ARE BUILT', '');
  assembly.stages.forEach((s, i) => {
    lines.push(`${String.fromCharCode(65 + (i % 26))}. ${s.title}${s.count > 1 ? `  — ${s.count} built alike; the kit is for one` : ''}`);
    lines.push(`   ${s.path} · ${s.pieces} pieces${s.joints ? ` · ${s.joints} joint${s.joints > 1 ? 's' : ''}` : ''}`);
    if (s.takes.length) lines.push(`   Takes, built before: ${s.takes.join(', ')}`);
    for (const k of s.kit) lines.push(kitLine(k));
    lines.push('');
  });
  if (assembly.wires) lines.push(`Last, lay the ${assembly.wires} wire${assembly.wires > 1 ? 's' : ''}: they are cut by the list in ${STEP_FOLDER.buy}/.`, '');
  return `${lines.join('\n')}\n`;
}

/** What to check on a board before it goes into the robot, with what it carries and where it is measured. */
export function bringUpText(board: BoardPlan): string {
  const lines = [`${board.name} — before it goes into the robot`, 'A checklist to follow with a multimeter. Robot Studio has not tested this board: nobody has yet.', ''];
  bringUp(board).forEach((step, i) => lines.push(`${i + 1}. ${step}`));
  lines.push('', 'Rails');
  for (const r of board.rails) lines.push(`   ${r.net.padEnd(12)} ${r.kind === 'ground' ? 'ground' : 'supply'}   ${r.at.length ? `test point ${r.at.join(', ')}` : 'no test point'}`);
  lines.push('', 'Soldered on');
  for (const p of board.parts) lines.push(`   ${String(p.quantity).padStart(3)} × ${p.name}  — ${MOUNT_LABEL[p.mount].toLowerCase()}, ${p.side}  [${refRanges(p.refs, 34)}]`);
  return `${lines.join('\n')}\n`;
}

/** What is done to the made parts after the machines, by kind of work, and the tools it takes. */
export function benchText(robot: string, bench: BenchLine[]): string {
  const lines = [`${robot} — bench work`, 'What is done to the made parts after the machine that shaped them, by kind of work.', ''];
  const tools = benchTools(bench);
  if (tools.length) lines.push(`Tools: ${tools.join(' · ')}`, '');
  let op = '';
  for (const b of bench) {
    if (b.op !== op) lines.push(MAKING_OP[b.op].label);
    op = b.op;
    lines.push(`   ${String(b.quantity).padStart(3)} × ${b.part}${b.what ? ` — ${b.what}` : ''}${b.tool ? `  [${b.tool}]` : ''}`);
  }
  return `${lines.join('\n')}\n`;
}

export function howToText(item: ProgramItem, binaries: string[]): string {
  const lines = [`${item.partId} — ${item.board}`, `${item.name}`, '', `How: ${ROUTE_LABEL[item.route]}`, item.how, ''];
  if (item.fqbn) lines.push(`Board name (FQBN): ${item.fqbn}`);
  lines.push(`Sources: ${item.files.length ? item.files.join(', ') : 'none yet'}`, `Made from the design: ${item.generated.join(', ')} — the pin map, the robot model and the motions. They follow the design: do not edit them by hand.`);
  if (item.route === 'built-in') {
    lines.push(
      binaries.length ? `Compiled program: compiled/${binaries.join(', compiled/')}` : 'Compiled program: none — build it in Robot Studio (Code, or Build → Program) and export again.',
      '',
      'From Robot Studio: Build → Program, or Code → Program.',
      ...(item.sketch ? [`By hand, in this folder: arduino-cli compile --fqbn ${item.fqbn} ${item.sketch}`, `  then: arduino-cli upload --fqbn ${item.fqbn} --port <port> ${item.sketch}`, `The ${item.sketch}/ folder also opens in the Arduino IDE as it is.`] : []),
    );
  }
  return `${lines.join('\n')}\n`;
}
