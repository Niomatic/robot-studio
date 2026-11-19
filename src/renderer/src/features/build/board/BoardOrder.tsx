import { BOARD_FORMATS, boardFiles, boardProblems, type BoardPlan, type BuildPlan } from '@core/build';
import { useIssues } from '@/state/store';
import { ExportMenu } from '../make/ExportMenu';
import { Block, Fact } from '../SheetHead';

/** A file of the board, where its folder holds it, and what it is. */
export function FileRows({ rows }: { rows: [string, string, string][] }) {
  return (
    <table className="bd-table">
      <colgroup>
        <col style={{ width: '36%' }} />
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

/** A path of the board's folder, from inside it. */
export const inBoard = (plan: BuildPlan, board: BoardPlan, path: string): string => path.slice(boardFiles(plan, board).folder.length + 1);

/** The bare board from a board house: is it ready, and the files the house makes it from. */
export function BoardOrder({ plan, board, first }: { plan: BuildPlan; board: BoardPlan; first: boolean }) {
  const problems = boardProblems(useIssues(), board.id, first);
  const b = board.facts!;
  const f = boardFiles(plan, board);
  const at = (path: string) => inBoard(plan, board, path);
  return (
    <>
      <div className="bd-facts">
        <Fact value={`${b.width} × ${b.height}`} label={`mm · ${b.layers} ${b.layers === 1 ? 'layer' : 'layers'}`} />
        <Fact value={String(b.placed)} label="parts on the board" />
        <Fact value={b.traces ? String(b.open) : '—'} label={b.traces ? 'connections still open' : 'not routed yet'} good={!!b.traces && !b.open} warn={!b.traces || b.open > 0} />
        <Fact value={problems.text} label="places breaking the rules" good={!!b.traces && !problems.count} warn={problems.count > 0} />
      </div>
      <Block id={`board-${board.id}-order`} title="For the board house" sub="upload the Gerber zip — or ODB++ or IPC-2581 where the house asks for one" right={<ExportMenu item={{ moduleId: '', boardId: board.id, name: board.name, formats: BOARD_FORMATS }} />}>
        <FileRows
          rows={[
            [at(f.zip), 'Gerber + Excellon', 'Every layer and the drill files in one archive — the one file every board house takes.'],
            [at(f.gerbers), 'Gerber', 'Copper, solder mask, silkscreen, outline and the drill files, one file each.'],
            [at(f.odb), 'ODB++', 'The whole board in one file, for houses and assemblers that ask for it. Written by KiCad.'],
            [at(f.ipc2581), 'IPC-2581', 'The open standard of the whole board: layers, stack, drills, nets and parts. Written by KiCad.'],
            [at(f.netlist), 'IPC-D-356', 'The netlist a house tests the bare board against. Written by KiCad.'],
            [at(f.stackup), 'JSON', 'The stack the board is ordered with: layers, thickness, copper, mask.'],
            [at(f.project), 'KiCad project', 'To open in KiCad — and in Altium Designer, whose Import Wizard reads KiCad projects.'],
            [at(f.kicad), 'KiCad board', 'The board alone, with its copper.'],
          ]}
        />
      </Block>
      <p className="bd-note">
        <b>These files have not been checked by a person or a board house yet</b> — look at the Gerbers in the house's own viewer before paying. The PCB place writes the full KiCad fabrication package, with its rule check, when one is asked for.
      </p>
    </>
  );
}
