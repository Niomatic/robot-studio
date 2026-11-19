import { CircuitBoard, Cog, Crosshair, Disc3, Download, Drill, Hammer, Layers, Loader, Slice, TriangleAlert, Wrench, Zap, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { benchTools, makeIssues, ownNote, refRanges, shopMachines, type BenchLine, type MakeFormat, type MakeGroup, type MakeItem, type PartFit, type ShopMachine } from '@core/build';
import { MAKING_OP } from '@core/making';
import { processGuide } from '@core/processGuides';
import { SHOPS, SHOP_INFO, type Shop } from '@core/shops';
import type { Issue } from '@core/types';
import type { Machine } from '@core/workshop';
import { request, useApp, useIssues } from '@/state/store';
import { Block, ExportButton, SheetHead, Tag, type SheetProps } from './SheetHead';
import { ShopRules } from './ShopRules';
import { MachineBar } from './workshop/MachineBar';
import { SliceBar, SliceLine, sliceNow, useSliceOf } from './workshop/SliceBar';
import { useWorkshop } from './workshop/useWorkshop';

const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);

const SHOP_ICON: Record<Shop, LucideIcon> = { '3d-print': Layers, 'laser-cut': Zap, 'cnc-mill': Drill, 'cnc-turn': Disc3, cnc: Cog, 'sheet-metal': Hammer, other: Wrench, pcb: CircuitBoard };

/** Step 2: what is made for this robot, by the machine it comes off — every part with its route — and the work done at the bench afterwards. */
export function MakeSheet({ plan, status, folder, show }: SheetProps) {
  const unsaid = makeIssues(useIssues());
  const shops = SHOPS.filter((s) => plan.make.some((g) => g.shop === s));
  // Each shop's machine in this computer's workshop, and whether its parts fit it (brief 174).
  const machines = shopMachines(plan.make, useWorkshop());
  return (
    <>
      <SheetHead step="make" icon={Layers} title="Make the custom parts" lead="What is made for this robot, by the machine it comes off: every part with its route, its files, and the work done at the bench afterwards." status={status}>
        {plan.make.length > 0 && <ExportButton folder={folder} steps={['make']} label="Export make files" />}
      </SheetHead>
      <div className="bd-body">
        {!plan.make.length && <p className="bd-none">Every part of this robot is bought. A part made for it — in Parts, or by an agent — appears here with its files.</p>}
        {unsaid.length > 0 && <Unsaid issues={unsaid} />}
        {shops.map((shop) => (
          <ShopSection key={shop} shop={shop} groups={plan.make.filter((g) => g.shop === shop)} machine={machines.find((m) => m.shop === shop)} toBoards={() => show('boards')} />
        ))}
        {plan.bench.length > 0 && <Bench bench={plan.bench} />}
        {plan.make.length > 0 && (
          <p className="bd-note">
            Files follow the shop: <b>STL</b> for a 3D printer's slicer, <b>STEP</b> — the exact solid — for CNC and any other CAD program, <b>DXF</b> — the outline — for a laser. <b>PDF</b> is the part's drawing: sizes, holes, threads, tolerances and how it is made. A file is named
            after the part and how many it takes (<span className="mono">tibia_x6.stl</span>).
          </p>
        )}
      </div>
    </>
  );
}

/** What a workshop would have to ask about these parts, or could not make as designed. */
function Unsaid({ issues }: { issues: Issue[] }) {
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const shown = issues.slice(0, 6);
  return (
    <div className="bd-unsaid">
      <div className="bd-unsaid-head">
        <TriangleAlert size={14} />
        <b>
          {issues.length} {issues.length === 1 ? 'thing' : 'things'} a workshop would have to ask
        </b>
        <span>The agent that designs the parts completes them (set_making, set_tolerances).</span>
      </div>
      {shown.map((issue, i) => (
        <button
          key={i}
          className="bd-unsaid-row"
          title="Show the part in the robot"
          onClick={() => {
            if (!issue.parts?.length) return;
            select(issue.parts);
            setWorkspace('assembly');
          }}
        >
          {issue.message}
        </button>
      ))}
      {issues.length > shown.length && <div className="bd-unsaid-more">and {issues.length - shown.length} more — the health pill in the top bar lists them all.</div>}
    </div>
  );
}

/** One shop: the machine, how much it has to make, its parts by material, and the rules they are designed by. */
function ShopSection({ shop, groups, machine, toBoards }: { shop: Shop; groups: MakeGroup[]; machine?: ShopMachine; toBoards(): void }) {
  const Icon = SHOP_ICON[shop];
  const info = SHOP_INFO[shop];
  const pieces = groups.reduce((n, g) => n + g.pieces, 0);
  const kinds = groups.reduce((n, g) => n + g.items.length, 0);
  const guide = processGuide(shop);
  return (
    <section className="bd-shop">
      <header className="bd-shop-head">
        <div className="bd-shop-icon">
          <Icon size={17} />
        </div>
        <div className="bd-shop-text">
          <h2>{info.label}</h2>
          <p>
            {info.machine} — {info.what}
          </p>
        </div>
        <div className="bd-shop-count">
          <b>{pieces}</b> {pieces === 1 ? 'piece' : 'pieces'} · {kinds} {kinds === 1 ? 'part' : 'parts'}
        </div>
      </header>
      {machine && <MachineBar entry={machine} materials={groups.flatMap((g) => (g.material ? [g.material] : []))} />}
      {machine && shop === '3d-print' && <SliceBar entry={machine} groups={groups} />}
      {groups.map((g) => (
        <Block key={g.material ?? ''} id={`make-${g.shop}-${g.material ?? ''}`} title={g.material ?? 'Material not said'} sub={`${g.pieces} pieces${g.mass_g ? ` · ${grams(g.mass_g)} in all` : ''}`}>
          {g.recipe && (
            <p className="bd-recipe">
              Every part: <b>{g.recipe}</b>
            </p>
          )}
          <table className="bd-table">
            <colgroup>
              <col style={{ width: 46 }} />
              <col style={{ width: '25%' }} />
              <col />
              <col style={{ width: 64 }} />
              <col style={{ width: shop === '3d-print' ? 292 : 226 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="num">Qty</th>
                <th>Part</th>
                <th>Route — how it is made</th>
                <th className="num">Each</th>
                <th className="right">Files</th>
              </tr>
            </thead>
            <tbody>
              {g.items.map((item) => (
                <MakeRow key={item.moduleId} item={item} group={g} fit={machine?.parts.find((p) => p.moduleId === item.moduleId)} printer={shop === '3d-print' ? machine?.machine : undefined} />
              ))}
            </tbody>
          </table>
        </Block>
      ))}
      {shop === '3d-print' && <p className="bd-shop-note">A part is sliced one piece to a file, by PrusaSlicer with the printer's own profiles; the part's own settings and the printer's calibration are laid over them. A sliced part is sent to the printer where Workshop says how files reach it. The STL is there for any other slicer.</p>}
      {shop === 'pcb' && (
        <p className="bd-shop-note">
          A board's substrate is made with its board: it is ordered in{' '}
          <button className="bd-link" onClick={toBoards}>
            step 3 · Circuit boards
          </button>
          .
        </p>
      )}
      {guide && <ShopRules shop={shop} guide={guide} />}
    </section>
  );
}

function MakeRow({ item, group, fit, printer }: { item: MakeItem; group: MakeGroup; fit?: PartFit; printer?: Machine }) {
  const desktop = useApp((s) => s.info?.desktop);
  // A printed part and the slicer: whether it can be sliced for this printer, and the slice there is.
  const sliced = useSliceOf(item, printer);
  const [slicing, setSlicing] = useState(false);
  const slice = async () => {
    if (!printer) return;
    setSlicing(true);
    await sliceNow(item.moduleId, printer);
    setSlicing(false);
  };
  const toast = useApp((s) => s.toast);
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  // The solid as it is; the outline a sheet part is cut by and the part's drawing come from the drawing service.
  const save = async (format: MakeFormat) => {
    const solid = format === 'stl' || format === 'step';
    const r = await request<{ path?: string; warning?: string }>(solid ? 'solid.export' : 'drawing.export', { moduleId: item.moduleId, format: format === 'dxf' ? 'outline' : format });
    if (r?.path) toast('info', r.warning ?? `Saved ${r.path}`);
  };
  // The recipe its group says once is left out of the first step's note.
  const lead = group.recipe;
  const rest = !item.steps.length ? ownNote(item, group) : undefined;
  return (
    <tr>
      <td className="num bd-q">{item.quantity}</td>
      <td className="bd-strong">
        {item.name}
        <span className="bd-refs">{refRanges(item.refs, 30)}</span>
        {item.size_mm && <span className="bd-stock">{item.size_mm.join(' × ')} mm</span>}
        {item.stock && <span className="bd-stock">from {item.stock}</span>}
        <span className="bd-tags">
          {fit && fit.fit.fits !== 'yes' && (
            <Tag tone="warn" title={fit.fit.text}>
              {fit.fit.fits === 'no' ? 'does not fit the machine' : 'fits only upright'}
            </Tag>
          )}
          {item.tolerance && <Tag title="General tolerance, ISO 2768-1">ISO 2768-{item.tolerance}</Tag>}
          {item.threads.map((t) => (
            <Tag key={t} tone="accent" title="A thread on one of its holes">
              {t}
            </Tag>
          ))}
          {item.fits.map((f) => (
            <Tag key={f} tone="accent" title="A fit on one of its holes or shafts">
              {f}
            </Tag>
          ))}
        </span>
      </td>
      <td className="bd-way">
        {item.steps.length ? (
          item.steps.map((s, i) => {
            // The group's recipe is the start of the first step as it is written out: what follows it is this part's own.
            const written = `${s.label} — ${s.note ?? ''}`;
            const note = i === 0 && lead && written.startsWith(lead) ? written.slice(lead.length).trim() : s.note;
            // A print's numbers as tags: the face on the bed, then what its group does not already say.
            const facts = (s.facts ?? []).filter((f) => !group.shared?.includes(f));
            return (
              <div key={i} className="bd-way-step">
                <span className={`bd-op ${i === 0 ? 'shape' : ''}`} title={MAKING_OP[s.op].what}>
                  {s.label}
                </span>
                <span className="bd-way-what">
                  {facts.length > 0 && (
                    <span className="wk-facts">
                      {facts.map((f) => (
                        <Tag key={f}>{f}</Tag>
                      ))}
                    </span>
                  )}
                  {[s.on, note].filter(Boolean).join(' — ') || (i === 0 || facts.length ? '' : '—')}
                </span>
              </div>
            );
          })
        ) : (
          <span className="bd-way-none">{rest ?? 'Its route is not said yet'}</span>
        )}
        {sliced.result && <SliceLine item={item} result={sliced.result} stale={sliced.stale} machine={printer} />}
      </td>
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
          {printer && item.formats.includes('stl') && (
            <button className="bd-file" disabled={!!sliced.why || slicing} title={sliced.why ?? `Slice it for ${printer.name} with PrusaSlicer: its print time, filament and G-code`} onClick={() => void slice()}>
              {slicing ? <Loader size={11} className="spin" /> : <Slice size={11} />}
              {sliced.result && !sliced.stale ? 'SLICED' : 'SLICE'}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

/** What is done to the parts after the machine that shaped them, by kind of work, and the tools it takes. */
function Bench({ bench }: { bench: BenchLine[] }) {
  const tools = benchTools(bench);
  return (
    <section className="bd-shop">
      <header className="bd-shop-head">
        <div className="bd-shop-icon">
          <Wrench size={17} />
        </div>
        <div className="bd-shop-text">
          <h2>After the machines</h2>
          <p>Bench work — what is drilled, reamed, tapped, pressed in or finished once a part has its shape.</p>
        </div>
        <div className="bd-shop-count">
          <b>{bench.length}</b> {bench.length === 1 ? 'job' : 'jobs'}
        </div>
      </header>
      <div className="bd-block" id="bd-make-bench">
        {tools.length > 0 && (
          <div className="bd-toolline">
            <span>Tools it takes</span>
            {tools.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
        )}
        <table className="bd-table">
          <colgroup>
            <col style={{ width: 120 }} />
            <col style={{ width: 46 }} />
            <col style={{ width: '24%' }} />
            <col />
            <col style={{ width: '22%' }} />
          </colgroup>
          <thead>
            <tr>
              <th>Work</th>
              <th className="num">Qty</th>
              <th>Part</th>
              <th>On what</th>
              <th>Tool</th>
            </tr>
          </thead>
          <tbody>
            {bench.map((b, i) => (
              <tr key={i}>
                <td>
                  <span className="bd-op" title={MAKING_OP[b.op].what}>
                    {MAKING_OP[b.op].label}
                  </span>
                </td>
                <td className="num bd-q">{b.quantity}</td>
                <td className="bd-strong">{b.part}</td>
                <td className="bd-how">{b.what || '—'}</td>
                <td className="bd-how mono">{b.tool ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
