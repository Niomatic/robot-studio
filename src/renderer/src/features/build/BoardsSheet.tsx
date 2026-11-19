import { CircuitBoard } from 'lucide-react';
import { useState } from 'react';
import { BOARD_PHASES, MOUNT_LABEL, PHASE_LABEL, ROUTE_LABEL, STEP_FOLDER, boardFiles, boardPhases, boardProblems, bringUp, programFolder, refRanges, type BoardPhase, type BoardPlan, type BuildPlan, type ProgramRoute, type StepStatus } from '@core/build';
import { useApp, useIssues } from '@/state/store';
import { Tabs } from '@/ui/Tabs';
import { ControllerCard } from './ControllerCard';
import { Block, ExportButton, Fact, SheetHead, Tag, type SheetProps } from './SheetHead';

const LEGEND: [ProgramRoute, string][] = [
  ['built-in', 'The whole way is open source — arduino-cli, and the uploader that comes with the board package: avrdude for AVR, esptool for ESP32, picotool for RP2040. Robot Studio runs them itself.'],
  ['copy', 'A computer that runs Linux gets files, not firmware: they are exported with a note on how to copy them onto it.'],
  ['vendor', 'A chip Robot Studio cannot write — arduino-cli has no board for it, or it needs an external programmer: its sources are exported for the tool its maker provides.'],
];

/** Step 3: every circuit board in the order it happens — ordered, assembled, tested, programmed — and the bought boards that are only programmed. */
export function BoardsSheet({ plan, status, folder, show }: SheetProps) {
  const setWorkspace = useApp((s) => s.setWorkspace);
  const boards = plan.boards.filter((b) => b.facts || b.controllers.length);
  const any = boards.length > 0 || plan.controllers.length > 0;
  return (
    <>
      <SheetHead step="boards" icon={CircuitBoard} title="The circuit boards" lead="Each board in the order it happens: ordered from a board house, its parts soldered on, tested on the bench, and programmed." status={status}>
        <button className="btn ghost" onClick={() => setWorkspace('pcb')}>
          <CircuitBoard size={14} /> Open in PCB
        </button>
        {any && <ExportButton folder={folder} steps={['boards']} label="Export board files" />}
      </SheetHead>
      <div className="bd-body">
        {!any && <p className="bd-none">Nothing is placed on a circuit board yet, and the robot has no controller. In PCB, place the parts that belong on the board and route it; a board that runs a program — an ESP32, an Arduino, a Raspberry Pi — appears here when it is added.</p>}
        {boards.map((board) => (
          <BoardCard key={board.id} plan={plan} board={board} first={board === plan.boards[0]} show={show} />
        ))}
        {plan.controllers.length > 0 && (
          <section className="bd-shop" id="bd-board-bought">
            <header className="bd-shop-head">
              <div className="bd-shop-icon">
                <CircuitBoard size={17} />
              </div>
              <div className="bd-shop-text">
                <h2>Bought boards</h2>
                <p>Controllers that sit on none of the robot's own boards: they are bought ready, and only programmed.</p>
              </div>
            </header>
            {plan.controllers.map((item) => (
              <ControllerCard key={item.partId} item={item} folder={`${STEP_FOLDER.boards}/${programFolder(plan, item)}`} show={show} />
            ))}
          </section>
        )}
        {(plan.controllers.length > 0 || boards.some((b) => b.controllers.length)) && (
          <div className="bd-legend">
            {LEGEND.map(([route, text]) => (
              <div key={route} className="bd-legend-item">
                <span className={`bd-route ${route}`}>{ROUTE_LABEL[route]}</span>
                <p>{text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/** One board through its four phases; the phase shown first is the first that still has something to do. */
function BoardCard({ plan, board, first, show }: { plan: BuildPlan; board: BoardPlan; first: boolean; show: SheetProps['show'] }) {
  const issues = useIssues();
  const firmware = useApp((s) => s.firmware);
  const phases = boardPhases(board, issues, firmware, first);
  const [phase, setPhase] = useState<BoardPhase>(() => BOARD_PHASES.find((p) => phases[p].state === 'todo') ?? 'order');
  const b = board.facts;
  return (
    <section className="bd-shop" id={`bd-board-${board.id}`}>
      <header className="bd-shop-head">
        <div className="bd-shop-icon">
          <CircuitBoard size={17} />
        </div>
        <div className="bd-shop-text">
          <h2>{board.name}</h2>
          <p>{b ? `${board.id} · ${b.width} × ${b.height} mm · ${b.layers} ${b.layers === 1 ? 'layer' : 'layers'} · ${b.placed} parts on it` : `${board.id} · nothing placed on it yet`}</p>
        </div>
      </header>
      <Tabs<BoardPhase>
        className="bd-phases"
        label={`Phases of ${board.name}`}
        tab={phase}
        onPick={setPhase}
        tabs={BOARD_PHASES.map((p, i) => ({ id: p, label: PHASE_LABEL[p], title: phases[p].verdict, icon: <span className={`bd-phase-n ${phases[p].state}`}>{i + 1}</span> }))}
      />
      <div className={`bd-verdict bd-phase-verdict ${phases[phase].state}`}>
        <span className="dot" />
        {phases[phase].verdict}
      </div>
      {phase === 'order' && <Order plan={plan} board={board} first={first} />}
      {phase === 'assemble' && <Solder plan={plan} board={board} />}
      {phase === 'test' && <Test board={board} status={phases.test} />}
      {phase === 'program' && (board.controllers.length ? board.controllers.map((item) => <ControllerCard key={item.partId} item={item} folder={`${STEP_FOLDER.boards}/${programFolder(plan, item)}`} show={show} />) : <p className="bd-none">No controller sits on this board, so nothing is programmed on it.</p>)}
    </section>
  );
}

const inside = (board: BoardPlan, path: string) => path.slice(board.folder.length + 1);

function FileRows({ rows }: { rows: [string, string, string][] }) {
  return (
    <table className="bd-table">
      <colgroup>
        <col style={{ width: '34%' }} />
        <col style={{ width: '18%' }} />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th>File</th>
          <th>Format</th>
          <th>What it is</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([file, format, what]) => (
          <tr key={file}>
            <td className="bd-strong mono">{file}</td>
            <td>{format}</td>
            <td className="bd-how">{what}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Is it ready for a board house, and the files one makes it from. */
function Order({ plan, board, first }: { plan: BuildPlan; board: BoardPlan; first: boolean }) {
  const problems = boardProblems(useIssues(), board.id, first);
  const b = board.facts;
  if (!b) return <p className="bd-none">Nothing is placed on this board yet. In PCB, place the parts that belong on it and route it; its files appear here.</p>;
  const f = boardFiles(plan, board);
  return (
    <>
      <div className="bd-facts">
        <Fact value={`${b.width} × ${b.height}`} label={`mm · ${b.layers} ${b.layers === 1 ? 'layer' : 'layers'}`} />
        <Fact value={String(b.placed)} label="parts on the board" />
        <Fact value={b.traces ? String(b.open) : '—'} label={b.traces ? 'connections still open' : 'not routed yet'} good={!!b.traces && !b.open} warn={!b.traces || b.open > 0} />
        <Fact value={problems.text} label="places breaking the rules" good={!!b.traces && !problems.count} warn={problems.count > 0} />
      </div>
      <Block id={`board-${board.id}-order`} title="For the board house" sub="upload the zip">
        <FileRows
          rows={[
            [inside(board, f.zip), 'Gerber + Excellon', 'Every layer and the drill file in one archive — the one file to upload.'],
            [inside(board, f.gerbers), 'Gerber RS-274X', 'Copper, solder mask, silkscreen, outline and the drill file, one file each.'],
            ['fabrication/stackup.json', 'JSON', 'The stack the board is ordered with: layers, thickness, copper, mask.'],
            [inside(board, f.kicad), 'KiCad', 'The board with its copper, to open in KiCad.'],
          ]}
        />
      </Block>
      <p className="bd-note">
        <b>These files have not been checked by a person or a board house yet</b> — look at the Gerbers in the house's own viewer before paying. The PCB place writes the full KiCad fabrication package, with its rule check, when one is asked for.
      </p>
    </>
  );
}

/** What is soldered onto it, how, and the files an assembler places the parts by. */
function Solder({ plan, board }: { plan: BuildPlan; board: BoardPlan }) {
  if (!board.facts) return <p className="bd-none">Nothing is placed on this board yet.</p>;
  const f = boardFiles(plan, board);
  const count = (mount: string) => board.parts.filter((p) => p.mount === mount).reduce((n, p) => n + p.quantity, 0);
  return (
    <>
      <div className="bd-facts three">
        <Fact value={String(count('smd'))} label="surface-mount — paste and reflow, or a fine iron" />
        <Fact value={String(count('tht'))} label="through-hole — soldered by hand" />
        <Fact value={String(count('module'))} label="modules — seated on headers" />
      </div>
      <Block id={`board-${board.id}-assemble`} title="What goes on the board" sub="smallest first: surface-mount, then through-hole, modules last">
        <table className="bd-table">
          <colgroup>
            <col style={{ width: 46 }} />
            <col style={{ width: '40%' }} />
            <col style={{ width: 150 }} />
            <col style={{ width: 70 }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th className="num">Qty</th>
              <th>Part</th>
              <th>How it is mounted</th>
              <th>Side</th>
              <th>Where</th>
            </tr>
          </thead>
          <tbody>
            {board.parts.map((p) => (
              <tr key={`${p.moduleId}-${p.side}`}>
                <td className="num bd-q">{p.quantity}</td>
                <td className="bd-strong">{p.name}</td>
                <td>{MOUNT_LABEL[p.mount]}</td>
                <td>{p.side}</td>
                <td className="mono bd-where">{refRanges(p.refs, 30)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>
      <Block id={`board-${board.id}-assembly-files`} title="For whoever solders it" sub="by hand, or an assembly house">
        <FileRows
          rows={[
            [inside(board, f.bom), 'CSV', 'What sits on the board: designators, quantity, part.'],
            [inside(board, f.positions), 'CSV', 'Pick and place: the centre of each part in mm from the top-left corner, its rotation and side.'],
          ]}
        />
      </Block>
    </>
  );
}

/** The checklist to follow before the board goes into the robot, and where each rail is measured. */
function Test({ board, status }: { board: BoardPlan; status: StepStatus }) {
  if (!board.facts) return <p className="bd-none">Nothing is placed on this board yet.</p>;
  return (
    <>
      <Block id={`board-${board.id}-test`} title="Before it goes into the robot" sub="with a multimeter and a current-limited supply">
        <ol className="bd-checklist">
          {bringUp(board).map((step, i) => (
            <li key={i}>
              <span className="bd-check-n">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </Block>
      {board.rails.length > 0 && (
        <Block id={`board-${board.id}-rails`} title="Rails" sub={status.summary}>
          <table className="bd-table">
            <colgroup>
              <col style={{ width: '30%' }} />
              <col style={{ width: '20%' }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>Rail</th>
                <th>Kind</th>
                <th>Measured at</th>
              </tr>
            </thead>
            <tbody>
              {board.rails.map((r) => (
                <tr key={r.net}>
                  <td className="bd-strong mono">{r.net}</td>
                  <td>{r.kind === 'ground' ? 'Ground' : 'Supply'}</td>
                  <td>{r.at.length ? r.at.map((t) => <Tag key={t} tone="ok">{t}</Tag>) : <span className="bd-nofile">No test point — at a pad</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}
      <p className="bd-note">
        The checklist is worked out from the board's supplies and test points. <b>Robot Studio has not tested this board, and nobody has built it yet</b>: it says what to measure, not what was measured.
      </p>
    </>
  );
}
