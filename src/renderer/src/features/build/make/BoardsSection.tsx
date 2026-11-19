import { ArrowUpRight, Check, CircuitBoard } from 'lucide-react';
import { BOARD_FORMATS, BOARD_PHASES, PHASE_LABEL, boardPhases, madeBoards, type BoardPlan, type BuildPlan } from '@core/build';
import { useApp, useIssues, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { SectionHead } from '../SectionFolder';
import { MachineArt } from '../workshop/MachineArt';
import { ExportMenu } from './ExportMenu';

/** A board's picture: its own module where it stands in the robot (its picture, else drawn in 3D), else a board drawn. */
export function BoardPicture({ plan, board, size }: { plan: BuildPlan; board: BoardPlan; size: number }) {
  const lookup = useLookup();
  const item = plan.make.flatMap((g) => g.items).find((i) => i.boardId === board.id);
  return <PartThumb def={item ? lookup(item.moduleId) : undefined} size={size} fallback={<MachineArt kind="pcb" size={size * 0.7} />} />;
}

/**
 * The circuit boards of the Make step (brief 214), in short: each board with its picture, its size and what is on it,
 * and where it stands in the three things that make it — ordered, soldered, checked. The whole of it, with the guide
 * that shows what goes where, opens in a window of its own.
 */
export function BoardsSection({ plan }: { plan: BuildPlan }) {
  const boards = madeBoards(plan);
  if (!boards.length) return null;
  return (
    <section className="mk-shop" id="bd-make-boards">
      <SectionHead folder={<MachineArt kind="pcb" />} title="Circuit boards" line="Ordered from a board house, its parts soldered on, and checked before it goes into the robot" count={boards.length} unit={boards.length === 1 ? 'board' : 'boards'} />
      <div className="mk-boards">
        {boards.map((board) => (
          <BoardCard key={board.id} plan={plan} board={board} />
        ))}
      </div>
    </section>
  );
}

function BoardCard({ plan, board }: { plan: BuildPlan; board: BoardPlan }) {
  const issues = useIssues();
  const openWindow = useApp((s) => s.openWindow);
  const phases = boardPhases(board, issues, board === plan.boards[0]);
  const b = board.facts!;
  const count = (mount: string) => board.parts.filter((p) => p.mount === mount).reduce((n, p) => n + p.quantity, 0);
  const kinds = [count('smd') && `${count('smd')} surface-mount`, count('tht') && `${count('tht')} through-hole`, count('module') && `${count('module')} ${count('module') === 1 ? 'module' : 'modules'}`].filter(Boolean).join(' · ');
  const open = () => openWindow({ board: board.id });
  return (
    <article className="mk-board" id={`bd-make-board-${board.id}`}>
      <button className="mk-board-main" title="Open it in a window of its own: the files for the board house, what goes where, and its check" onClick={open}>
        <BoardPicture plan={plan} board={board} size={64} />
        <span className="mk-board-text">
          <span className="mk-board-name">
            <b>{board.name}</b>
            <span className="mono">{board.id}</span>
          </span>
          <span className="mk-sub">
            {b.width} × {b.height} mm · {b.layers} {b.layers === 1 ? 'layer' : 'layers'} · {kinds || 'nothing to solder'}
          </span>
          <span className="mk-phases">
            {BOARD_PHASES.map((p, i) => (
              <span key={p} className={`mk-phase ${phases[p].state}`} title={phases[p].verdict}>
                <span className="mk-phase-n">{phases[p].state === 'ready' ? <Check size={11} strokeWidth={3} /> : i + 1}</span>
                {PHASE_LABEL[p]}
                {/* The size is said above it: what is left of an order's summary is whether it is ready. */}
                <i>{p === 'order' ? phases.order.summary.split(' · ').slice(2).join(' · ') : phases[p].summary}</i>
              </span>
            ))}
          </span>
        </span>
        <span className="btn sm mk-board-open">
          <CircuitBoard size={13} />
          Open
          <ArrowUpRight size={12} />
        </span>
      </button>
      <ExportMenu item={{ moduleId: '', boardId: board.id, name: board.name, formats: BOARD_FORMATS }} />
    </article>
  );
}
