import { useCallback } from 'react';
import { useApp } from '@/state/store';
import { matchScore } from '../model/match';
import { fromText, KIND_LETTER } from '../model/symbols';
import { actionList, runAction } from '../ide/actions';
import { useCode, type SearchTab } from '../ide/codeStore';
import { filesOf, type Controller } from '../ide/controllers';
import { FileIcon } from '../ide/FileIcon';
import { textOf } from '../editor/sources';
import { ListPopup, type ListItem } from './ListPopup';

const TABS: SearchTab[] = ['All', 'Files', 'Symbols', 'Actions'];

/** Best matches first; each kind of row capped. */
function best<T extends { label: string }>(rows: T[], query: string, max: number): T[] {
  return rows
    .map((r) => ({ r, s: matchScore(query, r.label) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.r.label.length - b.r.label.length)
    .slice(0, max)
    .map((x) => x.r);
}

/**
 * Search Everywhere (Double Shift), and its tabs as Go to File (Ctrl+Shift+N), Go to Symbol
 * (Ctrl+Alt+Shift+N) and Find Action (Ctrl+Shift+A): every file of every controller, what each
 * file defines, and every action of the place and of the editor — with the key that does it.
 */
export function SearchEverywhere({ tab, controllers }: { tab: SearchTab; controllers: Controller[] }) {
  const project = useApp((s) => s.project)!;
  const open = useCode((s) => s.openFile);
  const close = () => useCode.getState().setPopup(null);

  const items = useCallback(
    (query: string): ListItem[] => {
      const files: ListItem[] = controllers.flatMap((c) =>
        filesOf(c, project.firmware).map((f) => ({ key: `f:${f.partId}/${f.path}`, group: 'Files', icon: <FileIcon path={f.path} />, label: f.path, detail: `${f.partId} · ${c.def.name}${f.generated ? ' · from the schematic' : ''}`, run: () => open(f) })),
      );
      const symbols: ListItem[] = controllers.flatMap((c) =>
        filesOf(c, project.firmware).flatMap((f) =>
          fromText(f.path, textOf(project, f) ?? '').map((s) => ({ key: `s:${f.partId}/${f.path}:${s.line}:${s.name}`, group: 'Symbols', icon: <span className={`ide-sk ${s.kind}`}>{KIND_LETTER[s.kind]}</span>, label: s.name, detail: `${f.path}:${s.line} · ${f.partId}`, run: () => open(f, { line: s.line }) })),
        ),
      );
      const actions: ListItem[] = actionList().map((a) => ({ key: `a:${a.id}`, group: 'Actions', label: a.label, right: a.keys ? <kbd>{a.keys}</kbd> : undefined, run: () => runAction(a.id) }));
      if (tab === 'Files') return best(files, query, 60);
      if (tab === 'Symbols') return best(symbols, query, 80);
      if (tab === 'Actions') return best(actions, query, 80);
      return [...best(files, query, query ? 6 : 5), ...best(symbols, query, query ? 8 : 5), ...best(actions, query, query ? 6 : 4)];
    },
    [controllers, project, tab, open],
  );

  return (
    <ListPopup
      tabs={TABS}
      tab={tab}
      onTab={(t) => useCode.getState().setPopup({ kind: 'search', tab: t as SearchTab })}
      placeholder={tab === 'Actions' ? 'Find an action' : tab === 'Files' ? 'File name' : tab === 'Symbols' ? 'Function, type or constant' : 'Files, symbols, actions'}
      items={items}
      width={700}
      onClose={close}
      footer={<><span>Shift Shift opens this</span><span>Tab next tab</span><span>↑ ↓ move</span><span>Enter open</span></>}
    />
  );
}
