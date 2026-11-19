import { useEffect, useMemo, useRef, useState } from 'react';
import { MOUNT_LABEL, SOLDER_HOW, boardFiles, boardMap, boardMapSvg, mapSides, refRanges, solderGroups, type BoardPartLine, type BoardPlan, type BuildPlan } from '@core/build';
import type { PcbSide } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { ExportMenu } from '../make/ExportMenu';
import { Block } from '../SheetHead';
import { FileRows, inBoard } from './BoardOrder';

const lineKey = (l: BoardPartLine) => `${l.moduleId}|${l.side}`;

/** Which lines of a board are ticked off as soldered: this computer's, kept in the browser — a note to oneself, not the design. */
function useSoldered(projectId: string, boardId: string): [Set<string>, (key: string) => void] {
  const store = `rs.soldered.${projectId}.${boardId}`;
  const [done, setDone] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(store) ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  });
  const flip = (key: string) =>
    setDone((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      try {
        localStorage.setItem(store, JSON.stringify([...next]));
      } catch {
        /* nowhere to keep it: it is kept while the window is open */
      }
      return next;
    });
  return [done, flip];
}

/**
 * What goes where (brief 214), for whoever solders the board by hand: the board as a map — each side as it is looked at —
 * and its parts in the order they are soldered. Pointing at a line lights where its parts go; pointing at a part lights
 * its line; a click keeps it lit; a box ticks a line off. The same guide is written beside the files an assembly house
 * takes (assembly-guide.html).
 */
export function BoardGuide({ plan, board }: { plan: BuildPlan; board: BoardPlan }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const map = useMemo(() => boardMap(project, lookup, board.id), [project, lookup, board.id]);
  const sides = mapSides(map);
  const [side, setSide] = useState<PcbSide>(sides[0] ?? 'top');
  const svg = useMemo(() => boardMapSvg(map, side), [map, side]);
  const groups = useMemo(() => solderGroups(board), [board]);
  const lines = useMemo(() => groups.flatMap((g) => g.lines), [groups]);
  const [hover, setHover] = useState<string | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const [done, flip] = useSoldered(project.id, board.id);
  const mapRef = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<string, HTMLElement>());

  const lineOf = (ref: string) => lines.find((l) => l.refs.includes(ref));
  const active = hover ?? held;
  const lit = useMemo(() => new Set(lines.find((l) => lineKey(l) === active)?.refs ?? []), [lines, active]);
  const soldered = useMemo(() => new Set(lines.filter((l) => done.has(lineKey(l))).flatMap((l) => l.refs)), [lines, done]);

  // The drawing is one string: what is lit and what is done are classes put on its parts.
  useEffect(() => {
    for (const el of mapRef.current?.querySelectorAll<SVGGElement>('.bm-part') ?? []) {
      el.classList.toggle('lit', lit.has(el.dataset.ref ?? ''));
      el.classList.toggle('done', soldered.has(el.dataset.ref ?? ''));
    }
  }, [svg, lit, soldered]);

  const partAt = (target: EventTarget) => (target as Element).closest?.('[data-ref]')?.getAttribute('data-ref') ?? null;
  const hold = (line: BoardPartLine) => {
    const key = lineKey(line);
    setHeld(held === key ? null : key);
    if (line.side !== side && sides.includes(line.side)) setSide(line.side);
  };
  const solderedCount = lines.filter((l) => done.has(lineKey(l))).length;
  const lands = map.parts.filter((p) => p.land && p.side === side).map((p) => p.ref);
  const f = boardFiles(plan, board);

  return (
    <>
      <div className="bw-guide">
        <figure className="bw-map">
          <div className="bw-map-head">
            {sides.length > 1 ? (
              <div className="seg">
                {sides.map((s) => (
                  <button key={s} className={s === side ? 'on' : ''} onClick={() => setSide(s)}>
                    {s === 'top' ? 'Top side' : 'Bottom side'}
                  </button>
                ))}
              </div>
            ) : (
              <b>{side === 'top' ? 'Top side' : 'Bottom side'}</b>
            )}
            <span>{side === 'top' ? 'As you look at it' : 'Seen from below'} · pad 1 ringed</span>
          </div>
          <div
            ref={mapRef}
            className="bw-map-svg"
            onMouseOver={(e) => {
              const ref = partAt(e.target);
              const line = ref ? lineOf(ref) : undefined;
              setHover(line ? lineKey(line) : null);
              if (line) rows.current.get(lineKey(line))?.scrollIntoView({ block: 'nearest' });
            }}
            onMouseLeave={() => setHover(null)}
            onClick={(e) => {
              const ref = partAt(e.target);
              const line = ref ? lineOf(ref) : undefined;
              if (line) hold(line);
            }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          {lands.length > 0 && <figcaption>{lands.join(', ')} {lands.length === 1 ? 'is a test pad' : 'are test pads'} of the board itself: nothing is soldered there.</figcaption>}
        </figure>
        <div className="bw-lines">
          <div className="bw-lines-head">
            <b>In the order they are soldered</b>
            <span className="bw-meter" title="Ticked off on this computer as you go">
              <i style={{ width: `${lines.length ? (solderedCount / lines.length) * 100 : 0}%` }} />
            </span>
            <span>
              {solderedCount} of {lines.length} done
            </span>
          </div>
          {groups.map(({ mount, lines: group }, i) => (
            <section key={mount} className="bw-group">
              <header>
                <span className="bw-group-n">{i + 1}</span>
                <span>
                  <b>{MOUNT_LABEL[mount]}</b>
                  <i>{SOLDER_HOW[mount]}</i>
                </span>
              </header>
              {group.map((line) => {
                const key = lineKey(line);
                return (
                  <div
                    key={key}
                    ref={(el) => {
                      if (el) rows.current.set(key, el);
                    }}
                    className={`bw-line ${active === key ? 'lit' : ''} ${held === key ? 'held' : ''} ${done.has(key) ? 'done' : ''}`}
                    onMouseEnter={() => setHover(key)}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => hold(line)}
                  >
                    <input type="checkbox" checked={done.has(key)} aria-label={`${line.name} soldered`} onClick={(e) => e.stopPropagation()} onChange={() => flip(key)} />
                    <PartThumb def={lookup(line.moduleId)} size={38} />
                    <span className="bw-line-text">
                      <b>
                        {line.quantity} × {line.name}
                      </b>
                      <span className="mono">{refRanges(line.refs, 44)}</span>
                    </span>
                    <span className={`bw-side ${line.side}`}>{line.side}</span>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
      <Block id={`board-${board.id}-assembly-files`} title="For whoever solders it" sub="by hand from the guide, or an assembly house from the tables" right={<ExportMenu item={{ moduleId: '', boardId: board.id, name: board.name, formats: ['assembly'] }} />}>
        <FileRows
          rows={[
            [inBoard(plan, board, f.guide), 'HTML', 'This guide as a page of its own: both sides and the parts in order — opens in any browser, and prints.'],
            [inBoard(plan, board, f.bom), 'CSV', 'What sits on the board: designators, quantity, part.'],
            [inBoard(plan, board, f.positions), 'CSV', 'Pick and place: the centre of each part in mm from the top-left corner, its rotation and side.'],
          ]}
        />
      </Block>
    </>
  );
}
