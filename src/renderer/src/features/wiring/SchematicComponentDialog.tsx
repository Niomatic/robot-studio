import { useMemo, useState } from 'react';
import { componentOf, type ComponentSpec } from '@core/componentSpec';
import { request, useApp, useLookup } from '@/state/store';
import { ComponentEditor } from '@/features/library/ComponentEditor';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/**
 * One of the project's own components changed whole (brief 166, S3e): its name, pins and footprint. Every part of it follows; a
 * pin it no longer has is taken off its net, and the dialog says which before anything is saved.
 */
export function SchematicComponentDialog({ moduleId, close }: { moduleId: string; close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const def = lookup(moduleId);
  const initial = useMemo(() => def && componentOf(def), [moduleId]);
  const [draft, setDraft] = useState<{ spec: ComponentSpec; ready: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!def || !initial) return null;
  const parts = project.parts.filter((part) => part.moduleId === moduleId).map((part) => part.id);
  const save = async () => {
    if (!draft?.ready || busy) return;
    setBusy(true);
    const result = await request<{ warnings?: string[] }>('component.save', { spec: draft.spec, moduleId });
    setBusy(false);
    if (result) {
      for (const warning of result.warnings ?? []) useApp.getState().toast('info', warning);
      close();
    }
  };
  return <SchematicModal wide title={`Component ${def.name}`} description={`A component of this project. ${parts.length ? `${parts.length > 1 ? `All ${parts.length} parts of it follow` : 'Its part follows'} (${parts.join(', ')}); a pin it no longer has is taken off its net.` : 'No part uses it yet.'}`} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body schematic-component-body">
        <ComponentEditor initial={initial} moduleId={moduleId} known={typeof def.specs.kicad_footprint === 'string' && def.specs.kicad_footprint.includes(':') ? def.specs.kicad_footprint : undefined} onChange={setDraft} />
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!draft?.ready || busy}>{busy ? 'Saving…' : 'Save'}</button></footer>
    </form>
  </SchematicModal>;
}
