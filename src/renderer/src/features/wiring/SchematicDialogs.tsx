import { SchematicAddDialog } from '@/features/wiring/SchematicAddDialog';
import { SchematicConnectionDialog } from '@/features/wiring/SchematicConnectionDialog';
import { SchematicManageDialog } from '@/features/wiring/SchematicManageDialog';
import { SchematicOrganizeDialog } from '@/features/wiring/SchematicOrganizeDialog';
import { SchematicAppearanceDialog } from '@/features/wiring/SchematicAppearanceDialog';
import { SchematicExportDialog } from '@/features/wiring/SchematicExportDialog';
import { SchematicNoteDialog } from '@/features/wiring/SchematicNoteDialog';
import { SchematicNetDialog } from '@/features/wiring/SchematicNetDialog';
import { SchematicRenameDialog } from '@/features/wiring/SchematicRenameDialog';
import { SchematicValueDialog } from '@/features/wiring/SchematicValueDialog';
import { SchematicFrameDialog } from '@/features/wiring/SchematicFrameDialog';
import { SchematicLengthDialog } from '@/features/wiring/SchematicLengthDialog';
import { SchematicRepeatDialog } from '@/features/wiring/SchematicRepeatDialog';
import { SchematicBusDialog } from '@/features/wiring/SchematicBusDialog';
import { SchematicSymbolDialog } from '@/features/wiring/SchematicSymbolDialog';
import { SchematicComponentDialog } from '@/features/wiring/SchematicComponentDialog';
import { SchematicBlockSaveDialog } from '@/features/wiring/SchematicBlockSaveDialog';
import { SchematicUnitsDialog } from '@/features/wiring/SchematicUnitsDialog';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import type { PinRef, Vec2 } from '@core/types';
import type { ComponentSource } from '@/features/library/ComponentTabs';
import type { SchematicAddKind, SchematicManageTarget } from '@/features/wiring/schematicUi';

/** Where an added part goes (brief 166): a board and page chosen beforehand, the point right-clicked on it, the family to start on. */
export interface SchematicAddOptions { boardId?: string; sheetId?: string; at?: Vec2; source?: ComponentSource }

export type SchematicDialog =
  | ({ kind: 'add'; initialKind: SchematicAddKind } & SchematicAddOptions)
  | { kind: 'manage'; target: SchematicManageTarget }
  | { kind: 'appearance'; target: SchematicAppearanceTarget }
  | { kind: 'connect' }
  | { kind: 'organize' }
  | { kind: 'export'; boardId?: string }
  | { kind: 'note'; boardId: string; sheetId: string; id?: string; at?: Vec2 }
  | { kind: 'net'; pin: PinRef }
  | { kind: 'rename-net'; netId: string }
  | { kind: 'value'; partId: string }
  | { kind: 'frame'; boardId: string; sheetId: string }
  | { kind: 'length'; boardId: string; netId: string }
  | { kind: 'repeat'; ids: string[] }
  | { kind: 'bus'; boardId: string; sheetId: string; id?: string; points?: Vec2[] }
  | { kind: 'symbol'; moduleId: string }
  | { kind: 'component'; moduleId: string }
  | { kind: 'save-block'; ids: string[] }
  | { kind: 'units'; moduleId: string };

export function SchematicDialogs({ dialog, change, close }: { dialog: SchematicDialog | null; change(dialog: SchematicDialog): void; close(): void }) {
  if (!dialog) return null;
  if (dialog.kind === 'add') return <SchematicAddDialog key={JSON.stringify(dialog)} initialKind={dialog.initialKind} options={dialog} close={close} />;
  if (dialog.kind === 'manage') return <SchematicManageDialog key={JSON.stringify(dialog.target)} target={dialog.target} close={close} manage={(target) => change({ kind: 'manage', target })} customize={(target) => change({ kind: 'appearance', target })} />;
  if (dialog.kind === 'appearance') return <SchematicAppearanceDialog key={JSON.stringify(dialog.target)} target={dialog.target} close={close} />;
  if (dialog.kind === 'connect') return <SchematicConnectionDialog close={close} />;
  if (dialog.kind === 'export') return <SchematicExportDialog boardId={dialog.boardId} close={close} />;
  if (dialog.kind === 'note') return <SchematicNoteDialog key={`${dialog.boardId}/${dialog.sheetId}/${dialog.id ?? 'new'}`} boardId={dialog.boardId} sheetId={dialog.sheetId} id={dialog.id} at={dialog.at} close={close} />;
  if (dialog.kind === 'net') return <SchematicNetDialog pin={dialog.pin} close={close} />;
  if (dialog.kind === 'rename-net') return <SchematicRenameDialog netId={dialog.netId} close={close} />;
  if (dialog.kind === 'frame') return <SchematicFrameDialog key={`${dialog.boardId}/${dialog.sheetId}`} boardId={dialog.boardId} sheetId={dialog.sheetId} close={close} />;
  if (dialog.kind === 'length') return <SchematicLengthDialog key={`${dialog.boardId}/${dialog.netId}`} boardId={dialog.boardId} netId={dialog.netId} close={close} />;
  if (dialog.kind === 'units') return <SchematicUnitsDialog key={dialog.moduleId} moduleId={dialog.moduleId} close={close} />;
  if (dialog.kind === 'save-block') return <SchematicBlockSaveDialog key={dialog.ids.join()} ids={dialog.ids} close={close} />;
  if (dialog.kind === 'component') return <SchematicComponentDialog key={dialog.moduleId} moduleId={dialog.moduleId} close={close} />;
  if (dialog.kind === 'symbol') return <SchematicSymbolDialog key={dialog.moduleId} moduleId={dialog.moduleId} close={close} />;
  if (dialog.kind === 'bus') return <SchematicBusDialog key={`${dialog.boardId}/${dialog.sheetId}/${dialog.id ?? 'new'}`} boardId={dialog.boardId} sheetId={dialog.sheetId} id={dialog.id} points={dialog.points} close={close} />;
  if (dialog.kind === 'repeat') return <SchematicRepeatDialog key={dialog.ids.join()} ids={dialog.ids} close={close} />;
  if (dialog.kind === 'value') return <SchematicValueDialog key={dialog.partId} partId={dialog.partId} close={close} />;
  return <SchematicOrganizeDialog close={close} />;
}
