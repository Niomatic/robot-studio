import { Crosshair, Download, Printer } from 'lucide-react';
import { makeGroupTitle, ownNote, refRanges, type MakeFormat, type MakeGroup, type MakeItem } from '@core/build';
import { request, useApp } from '@/state/store';
import { Block, ExportButton, SheetHead, type SheetProps } from './SheetHead';

const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);

/** Step 1: the parts designed for this robot, by process and material, with the files a maker builds them from. */
export function MakeSheet({ plan, status, folder }: SheetProps) {
  return (
    <>
      <SheetHead icon={Printer} title="1 · Make the custom parts" lead="The parts designed for this robot, with the files a maker builds them from — named after the part and how many it takes." status={status}>
        <ExportButton folder={folder} steps={['make']} label="Export make files" />
      </SheetHead>
      <div className="bd-body">
        {!plan.make.length && <p className="bd-none">Every part of this robot is bought. A part made for it — in Parts, or by an agent — appears here with its files.</p>}
        {plan.make.map((g) => (
          <Block key={`${g.process}-${g.material}`} id={`make-${g.process}-${g.material ?? ''}`} title={makeGroupTitle(g.process, g.material)} sub={`${g.pieces} pieces${g.mass_g ? ` · ${grams(g.mass_g)} in all` : ''}`}>
            {g.recipe && (
              <p className="bd-recipe">
                Every part: <b>{g.recipe}</b>
              </p>
            )}
            <table className="bd-table">
              <colgroup>
                <col style={{ width: 50 }} />
                <col style={{ width: '26%' }} />
                <col />
                <col style={{ width: 70 }} />
                <col style={{ width: 150 }} />
              </colgroup>
              <thead>
                <tr>
                  <th className="num">Qty</th>
                  <th>Part</th>
                  <th>How it is made</th>
                  <th className="num">Each</th>
                  <th className="right">Files</th>
                </tr>
              </thead>
              <tbody>
                {g.items.map((item) => (
                  <MakeRow key={item.moduleId} item={item} group={g} />
                ))}
              </tbody>
            </table>
          </Block>
        ))}
        <p className="bd-note">
          Formats follow the process: <b>STL</b> for a 3D printer's slicer, <b>STEP</b> — the exact solid — for CNC and any other CAD program, <b>DXF</b> — the outline — for a laser. <b>PDF</b> is the part's drawing: sizes, holes, threads, tolerances and how it is made. A file is named after the part and how many it takes (<span className="mono">tibia_x6.stl</span>).
        </p>
      </div>
    </>
  );
}

function MakeRow({ item, group }: { item: MakeItem; group: MakeGroup }) {
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  // The solid as it is; the outline a sheet part is cut by and the part's drawing come from the drawing service.
  const save = async (format: MakeFormat) => {
    const solid = format === 'stl' || format === 'step';
    const r = await request<{ path?: string; warning?: string }>(solid ? 'solid.export' : 'drawing.export', { moduleId: item.moduleId, format: format === 'dxf' ? 'outline' : format });
    if (r?.path) toast('info', r.warning ?? `Saved ${r.path}`);
  };
  return (
    <tr>
      <td className="num bd-q">{item.quantity}</td>
      <td className="bd-strong">
        {item.name}
        <span className="bd-refs">{refRanges(item.refs, 30)}</span>
        {item.stock && <span className="bd-stock">from {item.stock}</span>}
      </td>
      <td className="bd-how">{ownNote(item, group) ?? '—'}</td>
      <td className="num">{item.mass_g !== undefined ? `${item.mass_g} g` : '—'}</td>
      <td>
        <div className="bd-files">
          <button
            className="btn sm ghost"
            title="Show it in the robot"
            onClick={() => {
              select(item.refs);
              setWorkspace('assembly');
            }}
          >
            <Crosshair size={12} />
          </button>
          {item.formats.length ? (
            item.formats.map((f) => (
              <button key={f} className="bd-file" disabled={!desktop} title={desktop ? `Save ${item.file}.${f} somewhere` : 'Saving one file needs the desktop window — Export writes them all'} onClick={() => void save(f)}>
                <Download size={11} />
                {f.toUpperCase()}
              </button>
            ))
          ) : (
            <span className="bd-nofile" title="Drawn from simple shapes, not as an exact solid">
              No exact solid
            </span>
          )}
        </div>
      </td>
    </tr>
  );
}
