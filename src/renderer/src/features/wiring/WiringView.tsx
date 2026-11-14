import { Cable, ChevronRight, Layers, List, LockKeyhole, MoreHorizontal, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '@/state/store';
import { SchematicDialogs, type SchematicDialog } from '@/features/wiring/SchematicDialogs';
import { SchematicOverview } from '@/features/wiring/SchematicOverview';
import { SchematicSheet } from '@/features/wiring/SchematicSheet';
import { SheetNavigator } from '@/features/wiring/SheetNavigator';
import { SheetTabs } from '@/features/wiring/SheetTabs';
import { scopeKey, type SchematicScope } from '@/features/wiring/schematicScope';
import { schematicDocument, type SchematicAddKind, type SchematicManageTarget } from '@/features/wiring/schematicUi';
import '@/features/wiring/wiring.css';

/** Boards own editable pages; actuator, battery and purchased-module workspaces share the same parts. */
export function WiringView() {
  const project = useApp((s) => s.project)!;
  const section = useApp((s) => s.schematicSection);
  const boardId = useApp((s) => s.boardId);
  const sheetId = useApp((s) => s.schematicSheetId);
  const assemblyId = useApp((s) => s.schematicAssemblyId);
  const selection = useApp((s) => s.selection);
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const [dialog, setDialog] = useState<SchematicDialog | null>(null);
  const [connections, setConnections] = useState(false);
  const document = schematicDocument(project, section, boardId, sheetId, assemblyId);
  const scope: SchematicScope | null = document ? document.section === 'boards'
    ? { kind: 'board', boardId: document.boardId!, sheetId: document.sheetId! }
    : { kind: document.section, assemblyId: document.assemblyId } : null;
  const add = (initialKind: SchematicAddKind = section === 'boards' ? 'component' : section === 'actuators' ? 'actuator' : section === 'batteries' ? 'battery' : section === 'modules' ? 'module' : 'board') => setDialog({ kind: 'add', initialKind });
  const manage = (target: SchematicManageTarget) => setDialog({ kind: 'manage', target });
  const selectedPart = selection.length === 1 ? project.parts.find((part) => part.id === selection[0]) : undefined;
  const manageTarget: SchematicManageTarget | null = selectedPart ? { kind: 'part', partId: selectedPart.id } : document?.section === 'boards' ? { kind: 'sheet', boardId: document.boardId!, sheetId: document.sheetId! } : null;
  useEffect(() => {
    const cancel = () => { setDialog(null); setConnections(false); };
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);
  useEffect(() => { setDialog(null); }, [project.id]);

  return <div className="view schematic-workspace">
    <div className="schematic-command-bar">
      <div className="schematic-breadcrumb"><button onClick={() => { select([]); navigate({ section: 'overview' }); }} title="Show the electrical system"><Layers size={15} /><span>System overview</span></button>{document && <><ChevronRight size={13} />{document.parent !== document.name && <><span>{document.parent}</span><ChevronRight size={13} /></>}<strong>{document.name}</strong></>}</div>
      <div className="schematic-command-actions">{section === 'modules' && <span className="schematic-context-readonly"><LockKeyhole size={12} />Predefined pinouts</span>}<button className={`btn sm ${connections ? 'active' : ''}`} onClick={() => setConnections(!connections)}><List size={14} />Connections</button><button className="btn sm" onClick={() => setDialog({ kind: 'connect' })}><Cable size={14} />Connect</button>{document && <button className="btn sm" title={manageTarget ? 'Manage this item' : 'Select a device to manage'} disabled={!manageTarget} onClick={() => manageTarget && manage(manageTarget)}><MoreHorizontal size={14} />Manage</button>}<button className="btn sm primary" onClick={() => add()}><Plus size={14} />Add</button></div>
    </div>
    <div className="schematic-stage">
      <SheetNavigator key={`tree:${project.id}`} add={add} manage={manage} organize={() => setDialog({ kind: 'organize' })} />
      {scope && document ? <SchematicSheet key={`sheet:${project.id}:${scopeKey(scope)}`} scope={scope} name={document.name} connections={connections} place={() => add(document.section === 'boards' ? 'component' : document.section === 'actuators' ? 'actuator' : document.section === 'batteries' ? 'battery' : 'module')} /> : <SchematicOverview key={`overview:${project.id}`} connect={() => setDialog({ kind: 'connect' })} connections={connections} organize={() => setDialog({ kind: 'organize' })} customize={(target) => setDialog({ kind: 'appearance', target })} />}
      <SheetTabs key={`tabs:${project.id}`} current={document} addSheet={() => add('sheet')} />
    </div>
    <SchematicDialogs key={`dialogs:${project.id}`} dialog={dialog} change={setDialog} close={() => setDialog(null)} />
  </div>;
}
