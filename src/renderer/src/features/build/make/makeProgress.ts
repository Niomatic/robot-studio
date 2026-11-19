import type { ShopMachine } from '@core/build';
import { SHOP_INFO } from '@core/shops';
import { MACHINE_INFO, MACHINE_KINDS, type MachineKind } from '@core/workshop';

/**
 * The path of the Make step (brief 203), so that a person sees at once what to do next: the parts say how they are
 * made, the workshop has a machine for each shop that every part fits, the printed parts are sliced, and the files
 * are written. Each check is done, the one to do now, or still to come; the one to do now carries its action.
 */

export type MakeAction =
  | { kind: 'unsaid' }
  | { kind: 'workshop'; adding?: MachineKind; machine?: string; tab?: 'calibration' | 'slicer' }
  | { kind: 'slice' }
  | { kind: 'board'; board: string }
  | { kind: 'export' }
  | { kind: 'reveal' };

export interface MakeCheck {
  id: 'described' | 'machines' | 'boards' | 'sliced' | 'files';
  /** A word for the step on the path. */
  label: string;
  state: 'done' | 'now' | 'todo';
  /** What it is, or what is left, in a line. */
  title: string;
  text: string;
  /** What the button of the step to do now does, and what it says. */
  action?: MakeAction;
  button?: string;
}

export interface MakeProgressInput {
  /** How many kinds of part are made. */
  parts: number;
  /** What the parts leave unsaid about how they are made. */
  unsaid: number;
  /** Each shop that can have a machine of the workshop, with the one it has. */
  machines: ShopMachine[];
  /** The printed parts against the printer, when there are printed parts. */
  printing?: { parts: number; sliced: number; slicer: string; slicerReady: boolean; printer?: { id: string; name: string } };
  /** The circuit boards made with the parts (brief 214), and the first that is not ready to order. */
  boards?: { count: number; waiting?: { id: string; name: string; why: string } };
  /** When the make files were last written into the build folder. */
  written?: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const kindOf = (m: ShopMachine): MachineKind | undefined => MACHINE_KINDS.find((k) => MACHINE_INFO[k].shops.includes(m.shop));

export function makeProgress(input: MakeProgressInput): MakeCheck[] {
  const checks: Omit<MakeCheck, 'state'>[] = [];
  const done = new Set<MakeCheck['id']>();

  // 1. Every part says how it is made.
  if (!input.unsaid) done.add('described');
  checks.push(
    input.unsaid
      ? { id: 'described', label: 'Described', title: `Say how the parts are made: ${plural(input.unsaid, 'thing')} unsaid`, text: 'A material, a route or a tolerance a workshop would have to ask for. The agent that designs the parts completes them.', action: { kind: 'unsaid' }, button: 'Show what is missing' }
      : { id: 'described', label: 'Described', title: 'Every part says how it is made', text: `${plural(input.parts, 'part')}, each with its material, its route and its files.` },
  );

  // 2. The workshop has a machine for each shop, and every part fits it.
  const missing = input.machines.filter((m) => !m.machine);
  const big = input.machines.flatMap((m) => m.parts.filter((p) => p.fit.fits === 'no').map((p) => ({ part: p.name, machine: m.machine! })));
  if (missing.length) {
    const kind = kindOf(missing[0]);
    const label = kind ? lowerFirst(MACHINE_INFO[kind].label) : 'machine';
    checks.push({ id: 'machines', label: 'Machines', title: `Add your ${label} to the workshop`, text: `${SHOP_INFO[missing[0].shop].label} has no machine yet. With it the studio checks that every part fits${kind === 'printer' ? ', and slices the parts for it' : ''}.`, action: { kind: 'workshop', ...(kind ? { adding: kind } : {}) }, button: `Add a ${label}` });
  } else if (big.length) {
    checks.push({ id: 'machines', label: 'Machines', title: `${plural(big.length, 'part')} ${big.length === 1 ? 'does' : 'do'} not fit ${big[0].machine.name}`, text: `${big.map((b) => b.part).join(', ')}: make ${big.length === 1 ? 'it' : 'them'} in pieces, or on a larger machine.`, action: { kind: 'workshop', machine: big[0].machine.id }, button: 'Open the workshop' });
  } else {
    done.add('machines');
    checks.push({ id: 'machines', label: 'Machines', title: input.machines.length ? 'Every part fits its machine' : 'No machine of the workshop is needed', text: input.machines.map((m) => m.machine!.name).join(', ') || 'These parts are made elsewhere.' });
  }

  // 3. The boards are ready for a board house.
  const b = input.boards;
  if (b && b.count) {
    if (b.waiting) checks.push({ id: 'boards', label: 'Boards', title: `${b.waiting.name} is not ready to order`, text: b.waiting.why, action: { kind: 'board', board: b.waiting.id }, button: 'Open the board' });
    else {
      done.add('boards');
      checks.push({ id: 'boards', label: 'Boards', title: `${b.count === 1 ? 'The board is' : `The ${b.count} boards are`} ready to order`, text: 'Routed and within the fabrication rules: its files, what goes where and its check are in its window.' });
    }
  }

  // 4. The printed parts are sliced.
  const p = input.printing;
  if (p && p.parts) {
    if (p.sliced >= p.parts) {
      done.add('sliced');
      checks.push({ id: 'sliced', label: 'Sliced', title: `Every printed part is sliced`, text: `By ${p.slicer}, for ${p.printer?.name ?? 'the printer'}: send each to the printer from its row.` });
    } else if (!p.printer) checks.push({ id: 'sliced', label: 'Sliced', title: `Slice the ${plural(p.parts, 'printed part')}`, text: 'Once the workshop has a 3D printer, the slicer works out each part’s print time, filament and G-code.' });
    else if (!p.slicerReady) checks.push({ id: 'sliced', label: 'Sliced', title: `Install ${p.slicer} to slice the parts`, text: `It is not on this computer yet. With it, the studio slices every printed part for ${p.printer.name} itself.`, action: { kind: 'workshop', machine: p.printer.id, tab: 'slicer' }, button: `Install ${p.slicer}` });
    else checks.push({ id: 'sliced', label: 'Sliced', title: p.sliced ? `Slice the ${plural(p.parts - p.sliced, 'printed part')} left` : `Slice the ${plural(p.parts, 'printed part')}`, text: `${p.slicer} works out each part’s print time, filament and G-code for ${p.printer.name}.`, action: { kind: 'slice' }, button: p.sliced ? 'Slice the rest' : 'Slice all' });
  }

  // 5. The files are in the build folder.
  if (input.written) {
    done.add('files');
    checks.push({ id: 'files', label: 'Files', title: 'The make files are written', text: `Every part's files and drawing${b?.count ? ', and the boards\' files for the board house and the assembler,' : ''} in the build folder, ${input.written}.`, action: { kind: 'reveal' }, button: 'Show the folder' });
  } else checks.push({ id: 'files', label: 'Files', title: 'Write the make files', text: `Each part's STL, STEP, outline and drawing, named after it${b?.count ? ', and every board\'s files and assembly guide' : ''}, into the build folder.`, action: { kind: 'export' }, button: 'Export make files' });

  // The first that is not done is the one to do now; the files can be written at any time.
  const now = checks.find((c) => !done.has(c.id))?.id;
  return checks.map((c) => ({ ...c, state: done.has(c.id) ? 'done' : c.id === now ? 'now' : 'todo' }));
}

/** The step to do now — or, with everything done, the last one, which leads to the folder. */
export const nextCheck = (checks: MakeCheck[]): MakeCheck => checks.find((c) => c.state === 'now') ?? checks[checks.length - 1];
