import { Warehouse } from 'lucide-react';
import { BUILD_STEPS } from '@core/build';
import { useApp } from '@/state/store';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { ExportButton } from './SheetHead';
import type { BuildFolder } from './useBuild';

export function BuildDock({ folder }: { folder: BuildFolder }) {
  const openWorkshop = useApp((s) => s.setWorkshopDialog);
  return (
    <WorkspaceDock label="Build tools" className="bd-dock">
      <button type="button" className="tool" title="Manage the machines used to make parts" onClick={() => openWorkshop({})}>
        <Warehouse size={15} /> Machines
      </button>
      <ExportButton folder={folder} steps={BUILD_STEPS} label="Export all" className="tool" />
    </WorkspaceDock>
  );
}
