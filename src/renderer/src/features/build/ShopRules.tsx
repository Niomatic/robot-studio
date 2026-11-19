import { BookOpen, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { ProcessGuide } from '@core/processGuides';
import { SHOP_INFO, type Shop } from '@core/shops';

/**
 * The rules the parts of a shop are designed by (brief 174), folded away until they are asked for: the same
 * text an agent reads before it designs a part (get_process_guide).
 */
export function ShopRules({ shop, guide }: { shop: Shop; guide: ProcessGuide }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`bd-rules ${open ? 'open' : ''}`}>
      <button className="bd-rules-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <ChevronRight size={13} className={`bd-chev ${open ? 'open' : ''}`} />
        <BookOpen size={14} />
        <b>Design rules of {SHOP_INFO[shop].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</b>
        <span>{open ? guide.summary : `${guide.rules.length} rules the agent designs these parts by`}</span>
      </button>
      {open && (
        <div className="bd-rules-body">
          <ol>
            {guide.rules.map((r) => (
              <li key={r.id}>
                <b>{r.title}.</b> {r.text}
              </li>
            ))}
          </ol>
          {guide.tables?.map((table) => (
            <div key={table.title} className="bd-rules-table">
              <div className="section-title">{table.title}</div>
              <table className="bd-table">
                <thead>
                  <tr>
                    {table.columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell, i) => (
                        <td key={i} className={i === 0 ? 'bd-strong' : 'mono'}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {table.note && <p>{table.note}</p>}
            </div>
          ))}
          <p className="bd-rules-src">Rules of thumb — a workshop's own limits win. From: {guide.sources.join(' · ')}.</p>
        </div>
      )}
    </div>
  );
}
