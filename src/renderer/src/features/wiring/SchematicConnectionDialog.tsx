import { ArrowDown, Cable } from 'lucide-react';
import { useEffect, useState } from 'react';
import { projectBoards } from '@core/boards';
import type { PinRef } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import { currentSchematicEndpoint, endpointParts, type SchematicEndpoint } from '@/features/wiring/schematicUi';

const groups = [{ id: 'boards', name: 'Control boards' }, { id: 'actuators', name: 'Actuators' }, { id: 'batteries', name: 'Batteries' }, { id: 'modules', name: 'Modules' }] as const;

/** External pin wiring is global, regardless of how the parts are organised in the tree. */
export function SchematicConnectionDialog({ close }: { close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const selectNet = useApp((s) => s.selectNet);
  const boards = projectBoards(project);
  const [a, setA] = useState<SchematicEndpoint>({ section: 'boards', boardId: boards[0].id, partId: '', pinId: '' });
  const [b, setB] = useState<SchematicEndpoint>({ section: 'actuators', boardId: boards[0].id, partId: '', pinId: '' });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const from = currentSchematicEndpoint(project, lookup, a);
  const to = currentSchematicEndpoint(project, lookup, b);
  useEffect(() => {
    if (JSON.stringify(a) !== JSON.stringify(from)) setA(from);
    if (JSON.stringify(b) !== JSON.stringify(to)) setB(to);
  }, [JSON.stringify(a), JSON.stringify(b), JSON.stringify(from), JSON.stringify(to)]);
  const endpoint = (label: string, value: SchematicEndpoint, change: (endpoint: SchematicEndpoint) => void) => {
    const parts = endpointParts(project, lookup, value);
    const pins = lookup(parts.find((part) => part.id === value.partId)?.moduleId ?? '')?.pins ?? [];
    return <fieldset className="schematic-connection-endpoint"><legend>{label}</legend><div className="dialog-columns"><select aria-label={`${label} group`} value={value.section} onChange={(event) => change({ ...value, section: event.target.value as SchematicEndpoint['section'], partId: '', pinId: '' })}>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select>{value.section === 'boards' && <select aria-label={`${label} board`} value={value.boardId} onChange={(event) => change({ ...value, boardId: event.target.value, partId: '', pinId: '' })}>{boards.map((board) => <option key={board.id} value={board.id}>{board.name}</option>)}</select>}</div><div className="dialog-columns"><select aria-label={`${label} part`} value={value.partId} onChange={(event) => change({ ...value, partId: event.target.value, pinId: '' })}><option value="">Choose a part…</option>{parts.map((part) => <option key={part.id} value={part.id}>{part.id} · {part.name}</option>)}</select><select aria-label={`${label} pin`} disabled={!value.partId} value={value.pinId} onChange={(event) => change({ ...value, pinId: event.target.value })}><option value="">Choose a pin…</option>{pins.map((pin) => <option key={pin.id} value={pin.id}>{pin.id} · {pin.name}</option>)}</select></div>{!parts.length && <p className="dialog-note">No parts in this group yet. Add one from the electronics dialog.</p>}</fieldset>;
  };
  const valid = !!from.partId && !!from.pinId && !!to.partId && !!to.pinId && (from.partId !== to.partId || from.pinId !== to.pinId);
  const connect = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const pins: PinRef[] = [from, to].map((endpoint) => ({ partId: endpoint.partId, pinId: endpoint.pinId }));
    const result = await dispatch<{ netId: string }>({ type: 'net.connect', pins, ...(name.trim() ? { name: name.trim() } : {}) });
    setBusy(false);
    if (result) { selectNet(result.netId); close(); }
  };
  return <SchematicModal title="Connect external pins" description="Choose two electrical pins. Their connection is shared by every workspace." close={close}><form onSubmit={(event) => { event.preventDefault(); void connect(); }}><div className="schematic-dialog-body">{endpoint('From', from, setA)}<ArrowDown className="schematic-connection-arrow" size={16} />{endpoint('To', to, setB)}<label htmlFor="schematic-net-name">Net name (optional)</label><input id="schematic-net-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Automatic name" /><p className="dialog-note">Purchased modules expose their external pins. This does not edit their internal circuits or invent connector hardware.</p></div><footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!valid || busy}><Cable size={14} />{busy ? 'Connecting…' : 'Connect pins'}</button></footer></form></SchematicModal>;
}
