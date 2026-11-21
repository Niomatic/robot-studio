import { Check, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

const currencyNames = new Intl.DisplayNames('en', { type: 'currency', fallback: 'none' });

export function BuyCurrencyPicker({ currency, options, choose }: {
  currency: string;
  options: string[];
  choose(code: string): void;
}) {
  const id = useId();
  const listId = `${id}-currencies`;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const words = query.trim().toLowerCase().split(/\s+/);
  const choices = open ? [currency, ...options.filter((code) => code !== currency)]
    .map((code) => ({ code, name: currencyNames.of(code) ?? code }))
    .filter(({ code, name }) => words.every((word) => `${code} ${name}`.toLowerCase().includes(word))) : [];
  const active = choices.find(({ code }) => code === highlighted)?.code ?? choices[0]?.code;

  useEffect(() => {
    if (highlighted) document.getElementById(`${id}-${highlighted}`)?.scrollIntoView({ block: 'nearest' });
  }, [highlighted, id]);

  const close = () => {
    panel.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  };
  const select = (code: string) => {
    choose(code);
    close();
  };

  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Tab') {
      panel.current?.hidePopover();
      return;
    }
    if (event.key === 'Escape') close();
    else if (event.key === 'Enter' && active) select(active);
    else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && choices.length) {
      const index = choices.findIndex(({ code }) => code === active);
      const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
      setHighlighted(choices[next].code);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <>
      <button ref={trigger} type="button" className="buy-currency-trigger" popoverTarget={id}
        aria-haspopup="dialog" aria-controls={id} aria-expanded={open} aria-label={`Change currency, ${currency}`}>{currency}</button>
      <div ref={panel} id={id} popover="auto" className="buy-currency-popover" role="dialog" aria-label="Choose currency"
        onToggle={(event) => {
          const visible = event.newState === 'open';
          setOpen(visible);
          setQuery('');
          setHighlighted(null);
          if (visible) search.current?.focus({ preventScroll: true });
        }}>
        <div className="buy-currency-search">
          <Search size={15} aria-hidden="true" />
          <input ref={search} value={query} type="search" placeholder="Search currencies…" aria-label="Search currencies"
            role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls={listId}
            aria-activedescendant={active ? `${id}-${active}` : undefined} onKeyDown={keys}
            onChange={(event) => { setQuery(event.currentTarget.value); setHighlighted(null); }} />
        </div>
        <div id={listId} className="buy-currency-options" role="listbox" aria-label="Currencies">
          {choices.map(({ code, name }) => (
            <button key={code} id={`${id}-${code}`} type="button" role="option" tabIndex={-1}
              aria-selected={code === currency} data-active={code === active ? '' : undefined} onClick={() => select(code)}>
              <b>{code}</b><span>{name}</span>{code === currency && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
        {open && choices.length === 0 && <div className="buy-currency-empty" role="status">No matching currencies</div>}
      </div>
    </>
  );
}
