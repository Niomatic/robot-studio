import { boardFiles, bringUp, type BoardPlan, type BuildPlan, type StepStatus } from '@core/build';
import { Block, Tag } from '../SheetHead';
import { inBoard } from './BoardOrder';

/** The checklist to follow before the board goes into the robot, and where each rail is measured. */
export function BoardTest({ plan, board, status }: { plan: BuildPlan; board: BoardPlan; status: StepStatus }) {
  return (
    <>
      <Block id={`board-${board.id}-test`} title="Before it goes into the robot" sub={`with a multimeter and a current-limited supply · ${inBoard(plan, board, boardFiles(plan, board).bringUp)}`}>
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
