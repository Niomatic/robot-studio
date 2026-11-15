import { useEffect, useState } from 'react';
import { useCode } from '../ide/codeStore';
import type { Controller } from '../ide/controllers';
import { FindInFiles } from './FindInFiles';
import { KeymapSheet } from './KeymapSheet';
import { DeploySettings, InterpreterPopup } from './RunPopups';
import { SearchEverywhere } from './SearchEverywhere';
import { ControllerPicker, FileStructure, RecentFiles, RenamePopup } from './SimplePopups';

/** Whichever popup of the place is up — one at a time, as in JetBrains — and the keymap sheet. */
export function CodePopups({ controllers, picking, onPicked }: { controllers: Controller[]; picking: boolean; onPicked(): void }) {
  const popup = useCode((s) => s.popup);
  const [keymap, setKeymap] = useState(false);
  useEffect(() => {
    const show = () => setKeymap(true);
    window.addEventListener('rs:code-keymap', show);
    return () => window.removeEventListener('rs:code-keymap', show);
  }, []);
  return (
    <>
      {popup?.kind === 'search' && <SearchEverywhere tab={popup.tab} controllers={controllers} />}
      {popup?.kind === 'recent' && <RecentFiles />}
      {popup?.kind === 'structure' && <FileStructure />}
      {popup?.kind === 'findInFiles' && <FindInFiles initial={popup.query} controllers={controllers} />}
      {popup?.kind === 'rename' && <RenamePopup at={popup.at} name={popup.name} />}
      {popup?.kind === 'interpreter' && <InterpreterPopup />}
      {popup?.kind === 'deploy' && <DeploySettings partId={popup.partId} />}
      {picking && <ControllerPicker controllers={controllers} onClose={onPicked} />}
      {keymap && <KeymapSheet onClose={() => setKeymap(false)} />}
    </>
  );
}
