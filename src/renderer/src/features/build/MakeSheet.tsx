import { Clapperboard, ClipboardList, Layers } from 'lucide-react';
import { boardPhases, madeBoards, makeIssues, shopMachines } from '@core/build';
import { SHOPS } from '@core/shops';
import { coreOf, slicerName } from '@core/slicing';
import type { Issue } from '@core/types';
import { useApp, useIssues, useLookup } from '@/state/store';
import { BenchSection } from './make/BenchSection';
import { BoardsSection } from './make/BoardsSection';
import { MakeNext } from './make/MakeNext';
import { makeProgress, type MakeAction } from './make/makeProgress';
import { ShopSection } from './make/ShopSection';
import './make/make.css';
import { ExportButton, SheetHead, scrollToBlock, type SheetProps } from './SheetHead';
import { sliceCounts, sliceParts, useSlicing } from './workshop/SliceBar';
import { useSlicer } from './workshop/useSlicer';
import { useWorkshop } from './workshop/useWorkshop';
import { simulateFile } from '@/features/toolpath/openToolpath';

/**
 * Step 2 (briefs 174, 203, 214): what is made for this robot. At the top the one thing to do next and the path of the
 * step; then each shop with its machine, drawn, and its parts — a row each, opened on a click; then the circuit boards,
 * each opening in a window of its own; then the work at the bench.
 */
export function MakeSheet({ plan, status, folder }: SheetProps) {
  const unsaid = makeIssues(useIssues());
  const openWindow = useApp((s) => s.openWindow);
  const lookup = useLookup();
  const slicer = useSlicer();
  const busy = useSlicing();
  const openWorkshop = useApp((s) => s.setWorkshopDialog);
  const desktop = useApp((s) => s.info?.desktop);
  // A board's substrate is told as its board, below the shops.
  const shops = SHOPS.filter((s) => s !== 'pcb' && plan.make.some((g) => g.shop === s));
  const boards = madeBoards(plan);
  const issues = useIssues();
  const waiting = boards.find((b) => boardPhases(b, issues, b === plan.boards[0]).order.state === 'todo');
  // Each shop's machine in this computer's workshop, and whether its parts fit it (brief 174).
  const machines = shopMachines(plan.make, useWorkshop());

  // The printed parts against the printer, for the slicing step of the path.
  const printShop = machines.find((m) => m.shop === '3d-print');
  const printer = printShop?.machine?.kind === 'printer' ? printShop.machine : undefined;
  const printed = plan.make.filter((g) => g.shop === '3d-print').flatMap((g) => g.items).filter((i) => i.formats.includes('stl'));
  const counts = printer ? sliceCounts(printed, printer, slicer.slices, lookup) : undefined;
  const core = coreOf(printer?.slicer);
  const last = folder.state?.last;
  const checks = makeProgress({
    parts: plan.make.reduce((n, g) => n + g.items.filter((i) => !i.boardId).length, 0),
    ...(boards.length ? { boards: { count: boards.length, ...(waiting ? { waiting: { id: waiting.id, name: waiting.name, why: boardPhases(waiting, issues, waiting === plan.boards[0]).order.verdict } } : {}) } } : {}),
    unsaid: unsaid.length,
    machines,
    ...(printed.length ? { printing: { parts: printed.length, sliced: counts?.current.length ?? 0, slicer: slicerName(core), slicerReady: !slicer.known || !!slicer.cores[core]?.available, ...(printer ? { printer: { id: printer.id, name: printer.name } } : {}) } } : {}),
    ...(last?.steps.includes('make') ? { written: new Date(last.finishedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) } : {}),
  });
  const act = (a: MakeAction) => {
    if (a.kind === 'unsaid') scrollToBlock('make-unsaid');
    else if (a.kind === 'workshop') openWorkshop({ ...(a.adding ? { adding: a.adding } : {}), ...(a.machine ? { machine: a.machine } : {}), ...(a.tab ? { tab: a.tab } : {}) });
    else if (a.kind === 'slice' && printer && counts) void sliceParts(printer, counts.open);
    else if (a.kind === 'board') openWindow({ board: a.board });
    else if (a.kind === 'export') void folder.write(['make']);
    else if (a.kind === 'reveal') folder.reveal();
  };
  const working = busy.name ? `Slicing ${busy.name}…` : folder.busy?.includes('make') ? 'Writing the files…' : null;

  return (
    <>
      <SheetHead step="make" icon={Layers} title="Make the parts and the boards" lead="Every part made for this robot, by the machine it comes off, with its files and the work at the bench afterwards — and every circuit board: ordered, soldered, checked." status={status}>
        {desktop && (
          <button className="btn" title="Plays a G-code program of your own as its machine will run it: a 3D printer's, a mill's, a router's or a laser's" onClick={() => void simulateFile()}>
            <Clapperboard size={14} />
            Simulate a G-code file…
          </button>
        )}
        {plan.make.length > 0 && <ExportButton folder={folder} steps={['make']} label="Export make files" />}
      </SheetHead>
      <div className="bd-body">
        {!plan.make.length && !boards.length && <p className="bd-none">Every part of this robot is bought, and nothing is placed on a circuit board. A part made for it — in Parts, or by an agent — and a board designed in PCB appear here with their files.</p>}
        {(plan.make.length > 0 || boards.length > 0) && <MakeNext checks={checks} act={act} busy={working} />}
        {unsaid.length > 0 && <Unsaid issues={unsaid} />}
        {shops.map((shop) => (
          <ShopSection key={shop} shop={shop} groups={plan.make.filter((g) => g.shop === shop)} machine={machines.find((m) => m.shop === shop)} />
        ))}
        <BoardsSection plan={plan} />
        {plan.bench.length > 0 && <BenchSection bench={plan.bench} />}
      </div>
    </>
  );
}

/** What a workshop would have to ask about these parts, or could not make as designed: each line leads to its part. */
function Unsaid({ issues }: { issues: Issue[] }) {
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const shown = issues.slice(0, 6);
  return (
    <div className="mk-unsaid" id="bd-make-unsaid">
      <div className="mk-unsaid-head">
        <span className="mk-unsaid-icon">
          <ClipboardList size={16} />
        </span>
        <span>
          <b>
            {issues.length} {issues.length === 1 ? 'thing' : 'things'} a workshop would have to ask
          </b>
          <i>The agent that designs the parts completes them (set_making, set_tolerances). A line shows the part in the robot.</i>
        </span>
      </div>
      {shown.map((issue, i) => (
        <button
          key={i}
          className="mk-unsaid-row"
          onClick={() => {
            if (!issue.parts?.length) return;
            select(issue.parts);
            setWorkspace('assembly');
          }}
        >
          {issue.message}
        </button>
      ))}
      {issues.length > shown.length && <div className="mk-unsaid-more">and {issues.length - shown.length} more — the health pill in the top bar lists them all.</div>}
    </div>
  );
}
