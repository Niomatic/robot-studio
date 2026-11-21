import { Download, Loader } from 'lucide-react';
import { useState } from 'react';
import { shoppingHtml, type BuildPlan } from '@core/build';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { printHtml, type BuildFolder } from '../useBuild';
import { BuyExportDialog, type ShoppingListReceipt } from './BuyExportDialog';

export function BuyExportButton({ folder, plan }: { folder: BuildFolder; plan: BuildPlan }) {
  const desktop = Boolean(useApp((s) => s.info?.desktop));
  const [receipt, setReceipt] = useState<ShoppingListReceipt | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');
  const busy = folder.busy?.includes('buy');

  const reveal = async (exportFolder: string) => {
    setOpening(true);
    setOpenError('');
    try {
      await client.call('build.reveal', { shoppingList: exportFolder });
    } catch (error) {
      setOpenError((error as Error).message);
    } finally {
      setOpening(false);
    }
  };

  const save = async () => {
    try {
      const done = await folder.saveShoppingList(desktop);
      if (!done) return;
      setReceipt({ export: done, print: () => printHtml(shoppingHtml(plan, done.finishedAt.slice(0, 10))) });
      if (desktop) void reveal(done.folder);
    } catch (error) {
      setReceipt({ error: (error as Error).message });
    }
  };

  return (
    <>
      <button type="button" className="btn" disabled={folder.busy !== null} aria-busy={busy || undefined} onClick={() => void save()}>
        {busy ? <Loader size={14} className="spin" /> : <Download size={14} />}
        {busy ? 'Exporting…' : 'Export PDF and CSV'}
      </button>
      {receipt && (
        <BuyExportDialog receipt={receipt} desktop={desktop} opening={opening} openError={openError} reveal={reveal} close={() => setReceipt(null)} />
      )}
    </>
  );
}
