import { useState } from 'react';
import type { MakeGroup, ShopMachine } from '@core/build';
import { processGuide } from '@core/processGuides';
import { SHOP_INFO, type Shop } from '@core/shops';
import { partColor } from '@/features/details/process';
import { useLookup } from '@/state/store';
import { ShopRules } from '@/features/build/ShopRules';
import { MachineArt, SHOP_ART } from '@/features/build/workshop/MachineArt';
import { MachineBar } from '@/features/build/workshop/MachineBar';
import { SliceBar } from '@/features/build/workshop/SliceBar';
import { PartRow } from './PartRow';

const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * One shop of the Make sheet (brief 203): the machine its parts come off, drawn; the machine of the workshop they are
 * made on and their slicing; then its parts by material, a row each that opens onto what a workshop needs; and the
 * rules its parts are designed by, folded away.
 */
export function ShopSection({ shop, groups, machine, toBoards }: { shop: Shop; groups: MakeGroup[]; machine?: ShopMachine; toBoards(): void }) {
  const lookup = useLookup();
  const [open, setOpen] = useState<string | null>(null);
  const info = SHOP_INFO[shop];
  const pieces = groups.reduce((n, g) => n + g.pieces, 0);
  const kinds = groups.reduce((n, g) => n + g.items.length, 0);
  const guide = processGuide(shop);
  return (
    <section className="mk-shop">
      <header className="mk-shop-head">
        <span className="mk-shop-art">
          <MachineArt kind={SHOP_ART[shop]} size={50} />
        </span>
        <span className="mk-shop-text">
          <h2>{info.label}</h2>
          <p>
            {info.machine} · {info.what}
          </p>
        </span>
        <span className="mk-shop-count">
          <b>{pieces}</b> {pieces === 1 ? 'piece' : 'pieces'}
          <i>{plural(kinds, 'part')}</i>
        </span>
      </header>
      {machine && (
        <div className="wk-card">
          <MachineBar entry={machine} materials={groups.flatMap((g) => (g.material ? [g.material] : []))} />
          {shop === '3d-print' && <SliceBar entry={machine} groups={groups} />}
        </div>
      )}
      {groups.map((g) => {
        const first = lookup(g.items[0]?.moduleId ?? '');
        return (
          <div key={g.material ?? ''} className="mk-group" id={`bd-make-${g.shop}-${g.material ?? ''}`}>
            <div className="mk-group-head">
              <span className="mk-swatch" style={{ background: (first && partColor(first)) || 'var(--text-3)' }} />
              <b>{g.material ?? 'Material not said'}</b>
              <span>
                {plural(g.pieces, 'piece')}
                {g.mass_g ? ` · ${grams(g.mass_g)}` : ''}
              </span>
              {g.recipe && (
                <span className="mk-recipe" title="What every part of this material is printed with; each part's own settings are in its row">
                  Every part: {g.recipe}
                </span>
              )}
            </div>
            <div className="mk-list">
              {g.items.map((item) => (
                <PartRow key={item.moduleId} item={item} group={g} fit={machine?.parts.find((p) => p.moduleId === item.moduleId)} machine={machine?.machine} open={open === item.moduleId} onToggle={() => setOpen(open === item.moduleId ? null : item.moduleId)} />
              ))}
            </div>
          </div>
        );
      })}
      {shop === 'pcb' && (
        <p className="mk-shop-note">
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
