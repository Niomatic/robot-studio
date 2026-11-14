import { CircuitBoard } from 'lucide-react';
import { boardProblems } from '@core/build';
import { useApp, useIssues } from '@/state/store';
import { Block, ExportButton, SheetHead, type SheetProps } from './SheetHead';

/** The files of the board, in the three uses they have. */
function fileGroups(slug: string): { title: string; sub: string; files: [string, string, string][] }[] {
  return [
    {
      title: 'For the board house',
      sub: 'upload the zip',
      files: [
        [`${slug}-gerbers.zip`, 'Gerber + Excellon', 'Every layer and the drill file in one archive — the one file to upload.'],
        ['gerbers/', 'Gerber RS-274X', 'Copper top and bottom, solder mask, silkscreen, outline and the drill file, one file each.'],
      ],
    },
    {
      title: 'For assembly',
      sub: 'the parts and where they sit',
      files: [
        ['bom.csv', 'CSV', 'What sits on the board: designators, quantity, part.'],
        ['positions.csv', 'CSV', 'Pick and place: the centre of each part in mm from the top-left corner, its rotation and side.'],
      ],
    },
    { title: 'To go on in another program', sub: '', files: [[`${slug}.kicad_pcb`, 'KiCad 9', 'The board with its copper, to open in KiCad.']] },
  ];
}

/** Step 2: the circuit board — is it ready to order, and the files a board house and an assembler work from. */
export function BoardStep({ plan, status, folder }: SheetProps) {
  const setWorkspace = useApp((s) => s.setWorkspace);
  const problems = boardProblems(useIssues());
  const b = plan.board;
  return (
    <>
      <SheetHead icon={CircuitBoard} title="2 · Order the circuit board" lead="The files a board house makes the board from, and the files an assembler places the parts by." status={status}>
        <button className="btn ghost" onClick={() => setWorkspace('pcb')}>
          <CircuitBoard size={14} /> Open in PCB
        </button>
        {b && <ExportButton folder={folder} steps={['board']} label="Export board files" />}
      </SheetHead>
      <div className="bd-body">
        {!b ? (
          <p className="bd-none">Nothing is placed on the circuit board yet. In PCB, place the parts that belong on it and route it; its files appear here.</p>
        ) : (
          <>
            <div className="bd-facts">
              <Fact value={`${b.width} × ${b.height}`} label="mm · 2 layers, FR-4" />
              <Fact value={String(b.placed)} label="parts on the board" />
              <Fact value={b.traces ? String(b.open) : '—'} label={b.traces ? 'connections still open' : 'not routed yet'} good={!!b.traces && !b.open} />
              <Fact value={problems.text} label="places breaking the rules" good={!!b.traces && !problems.count} />
            </div>
            {fileGroups(plan.slug).map((g) => (
              <Block key={g.title} id={`board-${g.title}`} title={g.title} sub={g.sub}>
                <table className="bd-table">
                  <colgroup>
                    <col style={{ width: '30%' }} />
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
                    {g.files.map(([file, format, what]) => (
                      <tr key={file}>
                        <td className="bd-strong mono">{file}</td>
                        <td>{format}</td>
                        <td className="bd-how">{what}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Block>
            ))}
            <p className="bd-note">
              The modules sit on pin headers: the board is ordered bare and the headers are soldered by hand. <b>The files have not been checked by a person or a board house yet</b> — look at the Gerbers in the house's own viewer before paying.
            </p>
          </>
        )}
      </div>
    </>
  );
}

function Fact({ value, label, good }: { value: string; label: string; good?: boolean }) {
  return (
    <div className={`bd-fact ${good ? 'good' : ''}`}>
      <div className="bd-fact-v">{value}</div>
      <div className="bd-fact-k">{label}</div>
    </div>
  );
}
