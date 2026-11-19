import { useMemo, useState } from 'react';
import { blockSlug, blockSummary, designBlockOf } from '@core/designBlocks';
import { request, useApp, useLookup } from '@/state/store';
import { useAnswer } from '@/features/library/useAnswer';
import { blockLine, DesignBlockPreview } from '@/features/wiring/DesignBlockPicker';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import '@/features/wiring/designBlocks.css';

/**
 * Symbols kept as a design block on this computer (brief 166, S3f): named, said what they hold, drawn as they will be placed,
 * and what is left out said — a connection to a part that is not saved with them.
 */
export function SchematicBlockSaveDialog({ ids, close }: { ids: string[]; close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const first = project.parts.find((part) => part.id === ids[0]);
  const [name, setName] = useState(ids.length === 1 ? first?.schematicAppearance?.title ?? first?.name ?? '' : '');
  const [description, setDescription] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const kept = useAnswer<{ blocks: ReturnType<typeof blockSummary>[] }>('blocks.list', {});
  const draft = useMemo(() => {
    try { return { block: designBlockOf(project, lookup, ids, { name: name.trim() || 'Block' }) }; } catch (error) { return { problem: (error as Error).message }; }
  }, [project, lookup, ids.join(), name]);
  // A connection the block leaves out: a net of these symbols that reaches a symbol not saved with them, not a supply.
  const leftOut = useMemo(() => {
    const inside = new Set(ids);
    return project.nets.filter((net) => net.nodes.some((node) => inside.has(node.partId)) && net.nodes.some((node) => !inside.has(node.partId))
      && !draft.block?.nets.some((item) => item.supply && item.name === net.name)).map((net) => net.name);
  }, [project, ids.join(), draft]);
  const clash = kept.answer?.blocks.find((item) => item.id === blockSlug(name.trim()));
  const save = async () => {
    if (!name.trim() || !draft.block || busy) return;
    setBusy(true);
    const result = await request<ReturnType<typeof blockSummary>>('blocks.save', { ids, name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}), ...(clash && replace ? { replace: clash.id } : {}) });
    setBusy(false);
    if (result) { useApp.getState().toast('info', `Kept as the design block “${result.name}”: place it from Add → Design block, in any project.`); close(); }
  };
  return <SchematicModal title="Save as design block" description={`${ids.length} symbol${ids.length > 1 ? 's' : ''} kept on this computer, to be placed again — here or in another project — with the connections among them.`} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body design-block-save">
        <label htmlFor="block-name">Name</label>
        <input id="block-name" data-autofocus autoFocus maxLength={80} required placeholder="Motor driver channel, I2C pull-ups …" value={name} onChange={(event) => setName(event.target.value)} />
        <label htmlFor="block-description">What it is for <span className="schematic-optional">(optional)</span></label>
        <input id="block-description" maxLength={1000} placeholder="One servo channel with its decoupling" value={description} onChange={(event) => setDescription(event.target.value)} />
        {clash && <div className="seg design-block-clash" role="radiogroup" aria-label="A block of this name is kept already">
          <button type="button" role="radio" aria-checked={!replace} className={!replace ? 'on' : ''} onClick={() => setReplace(false)}>Keep both</button>
          <button type="button" role="radio" aria-checked={replace} className={replace ? 'on' : ''} onClick={() => setReplace(true)}>Replace “{clash.name}”</button>
        </div>}
        {draft.block && <>
          <DesignBlockPreview block={draft.block} />
          <p className="design-block-facts">{blockLine(blockSummary(draft.block))}{draft.block.modules.length ? ` · brings ${draft.block.modules.length} module${draft.block.modules.length > 1 ? 's' : ''} of this project with it` : ''}.</p>
          {!!leftOut.length && <p className="kicad-note">{leftOut.join(', ')} also reach{leftOut.length === 1 ? 'es' : ''} symbols not saved with these: the block keeps {leftOut.length === 1 ? 'it' : 'them'} only among its own.</p>}
        </>}
        {draft.problem && <div className="std-problem">{draft.problem}</div>}
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!name.trim() || !draft.block || busy}>{busy ? 'Saving…' : clash && replace ? 'Replace' : 'Save block'}</button></footer>
    </form>
  </SchematicModal>;
}
