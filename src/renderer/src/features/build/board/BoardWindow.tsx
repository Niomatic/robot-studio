import { CircuitBoard, Cpu } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BOARD_FORMATS, BOARD_PHASES, PHASE_LABEL, PHASE_WHAT, boardPhases, type BoardPhase } from '@core/build';
import { useAnnotatePlace } from '@/features/annotate/targets';
import { AnnotateButton } from '@/features/annotate/AnnotateButton';
import { useApp, useIssues } from '@/state/store';
import { Tabs } from '@/ui/Tabs';
import { ExportMenu } from '../make/ExportMenu';
import { BoardPicture } from '../make/BoardsSection';
import { useBuildPlan } from '../useBuild';
import { BoardGuide } from './BoardGuide';
import { BoardOrder } from './BoardOrder';
import { BoardTest } from './BoardTest';
import '../build.css';
import '../make/make.css';
import './boardWindow.css';

/**
 * A circuit board as it is made, in a window of its own (brief 214): the bare board ordered from a board house, its
 * parts soldered on by a guide that shows what goes where, and the check before it goes into the robot. The Make
 * step shows each board in short; this is the whole of it, to keep open beside the bench.
 */
export function BoardWindow({ boardId }: { boardId: string }) {
  const { plan } = useBuildPlan();
  const issues = useIssues();
  const openPcb = useApp((s) => s.openPcb);
  const board = plan.boards.find((b) => b.id === boardId);
  const first = board === plan.boards[0];
  const phases = useMemo(() => (board ? boardPhases(board, issues, first) : null), [board, issues, first]);
  const [phase, setPhase] = useState<BoardPhase>(() => (phases ? (BOARD_PHASES.find((p) => phases[p].state === 'todo' && p !== 'test') ?? 'assemble') : 'order'));
  useAnnotatePlace('build', { source: () => (board ? { kind: 'board', label: board.name, boardId: board.id } : null) });

  if (!board || !phases) return <div className="bw-empty">There is no board {boardId} in this project any more. Close this window.</div>;
  const b = board.facts;
  return (
    <div className="bw">
      <header className="bw-head">
        <BoardPicture plan={plan} board={board} size={64} />
        <div className="bw-head-text">
          <div className="bw-head-k">Circuit board · made in step 2 of the build</div>
          <h1>{board.name}</h1>
          <p>
            {b ? `${board.id} · ${b.width} × ${b.height} mm · ${b.layers} ${b.layers === 1 ? 'layer' : 'layers'} · ${b.placed} parts on it` : `${board.id} · nothing placed on it yet`}
            {board.controllers.length > 0 && (
              <span className="bw-then">
                <Cpu size={12} /> Then {board.controllers.map((c) => c.partId).join(' and ')} {board.controllers.length === 1 ? 'is' : 'are'} programmed: step 3 of the build
              </span>
            )}
          </p>
        </div>
        <div className="bw-head-actions">
          <AnnotateButton />
          <button className="btn" onClick={() => openPcb(board.id)}>
            <CircuitBoard size={14} /> Open in PCB
          </button>
          {b && <ExportMenu item={{ moduleId: '', boardId: board.id, name: board.name, formats: BOARD_FORMATS }} />}
        </div>
      </header>
      {!b ? (
        <div className="bw-body">
          <p className="bd-none">Nothing is placed on this board yet. In PCB, place the parts that belong on it and route it: how it is ordered, soldered and checked appears here.</p>
        </div>
      ) : (
        <>
          <Tabs<BoardPhase>
            className="bw-tabs"
            label={`How ${board.name} is made`}
            tab={phase}
            onPick={setPhase}
            tabs={BOARD_PHASES.map((p, i) => ({ id: p, label: PHASE_LABEL[p], title: `${PHASE_WHAT[p]} — ${phases[p].verdict}`, icon: <span className={`bd-phase-n ${phases[p].state}`}>{i + 1}</span> }))}
          />
          <div className="bw-body">
            <div className={`bd-verdict bd-phase-verdict ${phases[phase].state}`}>
              <span className="dot" />
              <b>{PHASE_WHAT[phase]}.</b> {phases[phase].verdict}
            </div>
            {phase === 'order' && <BoardOrder plan={plan} board={board} first={first} />}
            {phase === 'assemble' && <BoardGuide plan={plan} board={board} />}
            {phase === 'test' && <BoardTest plan={plan} board={board} status={phases.test} />}
          </div>
        </>
      )}
    </div>
  );
}
