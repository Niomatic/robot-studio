import { Clapperboard, Download, Ellipsis, Loader } from 'lucide-react';
import { useState } from 'react';
import { simulateFile } from '@/features/toolpath/openToolpath';
import { useApp } from '@/state/store';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import type { BuildFolder } from '../useBuild';

export function MakeActions({ canExport, folder }: { canExport: boolean; folder: BuildFolder }) {
  const desktop = useApp((s) => s.info?.desktop);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const items: MenuItem[] = [];
  if (desktop) items.push({ label: 'Simulate a G-code file…', icon: <Clapperboard size={14} />, run: () => void simulateFile() });
  if (canExport) {
    const writing = folder.busy?.includes('make');
    items.push({
      label: writing ? 'Writing…' : 'Export make files',
      icon: writing ? <Loader size={14} className="spin" /> : <Download size={14} />,
      disabled: folder.busy !== null,
      run: () => void folder.write(['make']),
    });
  }
  if (!items.length) return null;

  return (
    <>
      <button type="button" className="icon-btn" title="More actions" aria-label="More actions" aria-haspopup="menu" aria-expanded={!!anchor} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        <Ellipsis size={18} />
      </button>
      {anchor && <ContextMenu anchor={anchor} items={items} close={() => { setAnchor(null); anchor.focus({ preventScroll: true }); }} />}
    </>
  );
}
