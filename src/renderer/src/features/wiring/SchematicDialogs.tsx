import { SchematicAddDialog } from '@/features/wiring/SchematicAddDialog';
import { SchematicConnectionDialog } from '@/features/wiring/SchematicConnectionDialog';
import { SchematicManageDialog } from '@/features/wiring/SchematicManageDialog';
import { SchematicOrganizeDialog } from '@/features/wiring/SchematicOrganizeDialog';
import { SchematicAppearanceDialog } from '@/features/wiring/SchematicAppearanceDialog';
import { SchematicExportDialog } from '@/features/wiring/SchematicExportDialog';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import type { SchematicAddKind, SchematicManageTarget } from '@/features/wiring/schematicUi';

export type SchematicDialog = { kind: 'add'; initialKind: SchematicAddKind } | { kind: 'manage'; target: SchematicManageTarget } | { kind: 'appearance'; target: SchematicAppearanceTarget } | { kind: 'connect' } | { kind: 'organize' } | { kind: 'export'; boardId?: string };

export function SchematicDialogs({ dialog, change, close }: { dialog: SchematicDialog | null; change(dialog: SchematicDialog): void; close(): void }) {
  if (!dialog) return null;
  if (dialog.kind === 'add') return <SchematicAddDialog key={dialog.initialKind} initialKind={dialog.initialKind} close={close} />;
  if (dialog.kind === 'manage') return <SchematicManageDialog key={JSON.stringify(dialog.target)} target={dialog.target} close={close} manage={(target) => change({ kind: 'manage', target })} customize={(target) => change({ kind: 'appearance', target })} />;
  if (dialog.kind === 'appearance') return <SchematicAppearanceDialog key={JSON.stringify(dialog.target)} target={dialog.target} close={close} />;
  if (dialog.kind === 'connect') return <SchematicConnectionDialog close={close} />;
  if (dialog.kind === 'export') return <SchematicExportDialog boardId={dialog.boardId} close={close} />;
  return <SchematicOrganizeDialog close={close} />;
}
