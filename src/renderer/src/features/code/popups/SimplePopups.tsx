import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { matchScore } from '../model/match';
import { KIND_LETTER } from '../model/symbols';
import { useApp } from '@/state/store';
import { rename } from '../ide/actions';
import { useCode, type Located } from '../ide/codeStore';
import { filesOf, type Controller } from '../ide/controllers';
import { FileIcon } from '../ide/FileIcon';
import { TOOL_WINDOWS } from '../ide/toolWindows';
import { refKey } from '../editor/sources';
import { ListPopup, type ListItem } from './ListPopup';

const close = () => useCode.getState().setPopup(null);

/** Recent Files (Ctrl+E): the files opened lately, then the tool windows. */
export function RecentFiles() {
  const recent = useCode((s) => s.recent);
  const open = useCode((s) => s.openFile);
  const items = useCallback(
    (q: string): ListItem[] => [
      ...recent.filter((r) => matchScore(q, r.path)).map((r) => ({ key: `r:${refKey(r)}`, group: 'Recent files', icon: <FileIcon path={r.path} />, label: r.path, detail: r.partId, run: () => open(r) })),
      ...TOOL_WINDOWS.filter((t) => matchScore(q, t.name)).map((t) => {
        const Icon = t.icon;
        return { key: `t:${t.id}`, group: 'Tool windows', icon: <Icon size={14} />, label: t.name, right: t.keys ? <kbd>{t.keys}</kbd> : undefined, run: () => useCode.getState().showTool(t.id) };
      }),
    ],
    [recent, open],
  );
  return <ListPopup title="Recent Files" placeholder="Filter" items={items} width={520} onClose={close} />;
}

/** File Structure (Ctrl+F12): what the open file holds, filtered as one types. */
export function FileStructure() {
  const active = useCode((s) => s.active);
  const symbols = useCode((s) => s.symbols);
  const rows = active && symbols?.key === refKey(active) ? symbols.rows : [];
  const items = useCallback(
    (q: string): ListItem[] =>
      rows
        .filter((r) => matchScore(q, r.name))
        .map((r) => ({
          key: `${r.line}:${r.name}:${r.level}`,
          icon: (
            <>
              <span style={{ width: q ? 0 : r.level * 14 }} />
              <span className={`ide-sk ${r.kind}`}>{KIND_LETTER[r.kind]}</span>
            </>
          ),
          label: r.name,
          detail: r.detail,
          right: String(r.line),
          run: () => active && useCode.setState({ reveal: { ...active, line: r.line, column: 1, nonce: Date.now() } }),
        })),
    [rows, active],
  );
  return <ListPopup title={`File structure · ${active?.path ?? ''}`} placeholder="Name to find" items={items} width={560} onClose={close} />;
}

/** The controller the code runs on (the toolbar's target widget): choosing one opens its first file. */
export function ControllerPicker({ controllers, onClose }: { controllers: Controller[]; onClose(): void }) {
  const open = useCode((s) => s.openFile);
  const firmware = useApp((s) => s.project!.firmware);
  const items = useCallback(
    (q: string): ListItem[] =>
      controllers
        .filter((c) => matchScore(q, `${c.part.id} ${c.def.name}`))
        .map((c) => ({
          key: c.part.id,
          label: `${c.part.id} · ${c.def.name}`,
          detail: c.def.programmable?.platform === 'linux' ? 'Linux computer' : c.part.build?.fqbn ?? c.def.programmable?.fqbn ?? '',
          run: () => {
            const tabs = useCode.getState().tabs.filter((t) => t.partId === c.part.id);
            open(tabs[0] ?? filesOf(c, firmware)[0]);
          },
        })),
    [controllers, open, firmware],
  );
  return <ListPopup title="Controller" placeholder="Filter" items={items} width={460} onClose={onClose} />;
}

/** Rename (Shift+F6): the new name, then every place clangd finds it is changed — one step of the history. */
export function RenamePopup({ at, name }: { at: Located; name: string }) {
  const [value, setValue] = useState(name);
  const valid = /^[A-Za-z_]\w*$/.test(value);
  const done = () => {
    close();
    if (valid && value !== name) void rename(at, value);
  };
  return createPortal(
    <div className="ide-pop-veil" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="ide-pop small" role="dialog">
        <div className="ide-pop-head">
          <span className="ide-pop-title">Rename {name}</span>
        </div>
        <label className="ide-pop-input">
          <input
            autoFocus
            spellCheck={false}
            value={value}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') done();
              if (e.key === 'Escape') close();
            }}
          />
        </label>
        <div className="ide-pop-foot">
          <span>{valid ? `Every use in ${at.partId}'s files, found by clangd` : 'A name is letters, digits and _, not starting with a digit'}</span>
          <span>Enter rename · Esc</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

