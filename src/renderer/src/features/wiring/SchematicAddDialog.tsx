import { Check, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { assemblyPath } from '@core/assembly';
import { projectBoards } from '@core/boards';
import { searchModules } from '@core/catalog';
import { electricalRole } from '@core/electricalRole';
import { standardModule } from '@core/library/standard';
import { symbolLayout, symbolOriginAt } from '@core/schematic';
import { boardSheets } from '@core/schematicSheets';
import { dispatch, request, useApp } from '@/state/store';
import { ComponentTabs, type ComponentSource } from '@/features/library/ComponentTabs';
import { KicadPartPicker, type KicadChoice } from '@/features/library/KicadPartPicker';
import { ComponentEditor, EMPTY_COMPONENT } from '@/features/library/ComponentEditor';
import { DesignBlockPicker } from '@/features/wiring/DesignBlockPicker';
import type { ComponentSpec } from '@core/componentSpec';
import { StandardPartPicker } from '@/features/library/StandardPartPicker';
import { SchematicIcon } from '@/features/wiring/SchematicIcons';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import { SCHEMATIC_ADD_KINDS, type SchematicAddKind } from '@/features/wiring/schematicUi';
import type { SchematicAddOptions } from '@/features/wiring/SchematicDialogs';
import { newBoardSettings } from '@/state/settings';

/** One explicit creation dialog; all six kinds use existing shared commands. `options` come from a right-click: a board and page, the point, a family (brief 166). */
export function SchematicAddDialog({ close, initialKind = 'board', options = {} }: { close(): void; initialKind?: SchematicAddKind; options?: SchematicAddOptions }) {
  const project = useApp((s) => s.project)!;
  const catalog = useApp((s) => s.catalog);
  const selectedBoard = useApp((s) => s.boardId);
  const section = useApp((s) => s.schematicSection);
  const currentAssembly = useApp((s) => s.schematicAssemblyId);
  const selectedSheet = useApp((s) => s.schematicSheetId);
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const [kind, setKind] = useState(initialKind);
  const [name, setName] = useState('');
  const [target, setTarget] = useState(options.boardId ?? (section === 'boards' ? selectedBoard ?? '' : ''));
  const [sheetId, setSheetId] = useState(options.sheetId ?? (section === 'boards' ? selectedSheet ?? '' : ''));
  const [assemblyId, setAssemblyId] = useState(currentAssembly ?? '');
  const [query, setQuery] = useState('');
  const [moduleId, setModuleId] = useState('');
  // A board component is a standard resistor, capacitor or inductor first (brief 134); the catalogue holds the rest.
  const [source, setSource] = useState<ComponentSource>(options.source ?? 'resistor');
  const [kicad, setKicad] = useState<KicadChoice | null>(null);
  const [drafted, setDrafted] = useState<{ spec: ComponentSpec; ready: boolean } | null>(null);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boards = projectBoards(project);
  const boardId = boards.some((board) => board.id === target) ? target : kind === 'module' ? '' : boards[0].id;
  const sheets = boardId ? boardSheets(project, boardId) : [];
  const currentSheet = sheets.find((sheet) => sheet.id === sheetId)?.id ?? sheets[0]?.id;
  const removedBoard = !!target && !boards.some((board) => board.id === target);
  const removedSheet = !!boardId && !!sheetId && !sheets.some((sheet) => sheet.id === sheetId);
  const onPage = kind === 'component' || kind === 'block';
  const invalidPlacement = (kind === 'sheet' || onPage || kind === 'module') && (removedBoard || kind !== 'sheet' && removedSheet);
  const isPart = kind !== 'board' && kind !== 'sheet' && kind !== 'block';
  const title = SCHEMATIC_ADD_KINDS.find((item) => item.kind === kind)!;
  const modules = useMemo(() => {
    const merged = Array.from(new Map([...catalog, ...project.customModules].map((def) => [def.id, def])).values());
    return searchModules(merged, { query }).filter((def) => electricalRole(def) === kind).sort((a, b) => a.name.localeCompare(b.name));
  }, [catalog, project.customModules, query, kind]);
  const fromKicad = kind === 'component' && source === 'kicad';
  const drafting = kind === 'component' && source === 'new';
  const fromLibrary = kind === 'component' && source !== 'catalogue' && source !== 'kicad' && !drafting;
  const chosen = fromLibrary ? standardModule(moduleId) : modules.find((def) => def.id === moduleId);
  // The point right-clicked holds while the part still goes onto that page.
  const here = options.at && boardId === options.boardId && currentSheet === options.sheetId ? options.at : undefined;
  const valid = !busy && !invalidPlacement && (kind === 'block' ? !!blockId && !!boardId && !!currentSheet : isPart ? (fromKicad ? !!kicad : drafting ? !!drafted?.ready : !!chosen) && (kind !== 'component' || !!boardId && !!currentSheet) : !!name.trim() && (kind !== 'sheet' || !!boardId));

  const create = async () => {
    if (!valid) return;
    setBusy(true);
    if (kind === 'board') {
      const result = await dispatch<{ id: string }>({ type: 'board.create', name: name.trim(), ...newBoardSettings() });
      if (result) { select([]); navigate({ section: 'boards', boardId: result.id, sheetId: 'SCH1', assemblyId: null }); close(); }
    } else if (kind === 'sheet') {
      const result = await dispatch<{ sheetId: string }>({ type: 'schematic.sheet.create', boardId, name: name.trim() });
      if (result) { select([]); navigate({ section: 'boards', boardId, sheetId: result.sheetId, assemblyId: null }); close(); }
    } else if (fromKicad && kicad) {
      // The server reads the symbol and its footprint from KiCad's libraries and adds a part of it, centred where right-clicked.
      const result = await request<{ id: string; warnings?: string[] }>('kicad.symbols.add', { ...kicad, ...(name.trim() ? { partName: name.trim() } : {}), boardId, sheetId: currentSheet, ...(here ? { at: { x: here[0], y: here[1] } } : {}) });
      if (result) {
        for (const warning of result.warnings ?? []) useApp.getState().toast('info', warning);
        navigate({ section: 'boards', boardId, sheetId: currentSheet, assemblyId: null });
        select([result.id]); close();
      }
    } else if (kind === 'block' && blockId) {
      // The server reads the block kept on this computer and places it, its top-left where right-clicked.
      const result = await request<{ ids: string[]; unjoined?: string[]; renamed?: Record<string, string> }>('blocks.place', { id: blockId, boardId, sheetId: currentSheet, ...(here ? { at: { x: here[0], y: here[1] } } : {}) });
      if (result) {
        if (result.unjoined?.length) useApp.getState().toast('info', `Left unconnected, as this project has no such supply yet: ${result.unjoined.join(', ')}.`);
        if (result.renamed) useApp.getState().toast('info', `A module of the same id but different was here already: the block's is kept as ${Object.values(result.renamed).join(', ')}.`);
        navigate({ section: 'boards', boardId, sheetId: currentSheet, assemblyId: null });
        select(result.ids); close();
      }
    } else if (drafting && drafted?.ready) {
      // The server reads the footprint chosen from KiCad's libraries, defines the component and adds a part of it, centred where right-clicked.
      const result = await request<{ id: string; warnings?: string[] }>('component.save', { spec: drafted.spec, place: { boardId, sheetId: currentSheet, ...(name.trim() ? { name: name.trim() } : {}), ...(here ? { at: { x: here[0], y: here[1] } } : {}) } });
      if (result) {
        for (const warning of result.warnings ?? []) useApp.getState().toast('info', warning);
        navigate({ section: 'boards', boardId, sheetId: currentSheet, assemblyId: null });
        select([result.id]); close();
      }
    } else if (chosen && !fromKicad && !drafting) {
      const mounted = (kind === 'component' || kind === 'module') && boardId;
      const result = await dispatch<{ id: string }>({ type: 'part.add', moduleId: chosen.id, ...(name.trim() ? { name: name.trim() } : {}), ...(mounted ? { boardId, schematicSheetId: currentSheet, ...(here ? { schematic: symbolOriginAt(chosen, { x: here[0], y: here[1] }) } : {}) } : {}), ...(kind === 'actuator' && assemblyId ? { assemblyId } : {}) });
      if (result) {
        navigate(mounted ? { section: 'boards', boardId, sheetId: currentSheet, assemblyId: null } : { section: kind === 'actuator' ? 'actuators' : kind === 'battery' ? 'batteries' : 'modules', assemblyId: kind === 'actuator' ? assemblyId || null : null });
        select([result.id]); close();
      }
    }
    setBusy(false);
  };

  return <SchematicModal wide title="Add to electronics" description="Choose what you are adding. Each item has a clear place in the project." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void create(); }}>
      <div className="schematic-add-layout">
        <nav className="schematic-add-kinds" aria-label="What to add">{SCHEMATIC_ADD_KINDS.map((item) => <button type="button" key={item.kind} className={`schematic-add-kind ${kind === item.kind ? 'active' : ''}`} onClick={() => { setKind(item.kind); setModuleId(''); setName(''); setQuery(''); }}><SchematicIcon kind={item.kind} size={18} /><span><strong>{item.name}</strong><small>{item.description}</small></span></button>)}</nav>
        <section className="schematic-add-fields" key={kind}>
          <h3>Add {title.name.toLowerCase()}</h3><p>{title.description}</p>
          {kind === 'component' && <ComponentTabs source={source} onPick={(next) => { setSource(next); setModuleId(''); setKicad(null); setDrafted(null); }} />}
          {fromLibrary && source !== 'new' && <StandardPartPicker family={source} onChange={(id) => setModuleId(id ?? '')} />}
          {fromKicad && <KicadPartPicker onChange={setKicad} />}
          {drafting && <ComponentEditor initial={EMPTY_COMPONENT} onChange={setDrafted} />}
          {kind === 'block' && <DesignBlockPicker onChange={setBlockId} />}
          {isPart && !fromLibrary && !fromKicad && !drafting && <><div className="schematic-catalog-search"><Search size={15} /><input data-autofocus aria-label="Search catalog" placeholder={kind === 'battery' ? 'Search batteries…' : `Search ${title.name.toLowerCase()}s…`} value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="schematic-catalog-list" aria-label="Catalog choices">{modules.map((def) => { const layout = symbolLayout(def); return <button type="button" key={def.id} className={`schematic-catalog-item ${chosen?.id === def.id ? 'active' : ''}`} onClick={() => setModuleId(def.id)}><svg viewBox={`-24 -8 ${layout.width + 48} ${layout.height + 16}`} aria-hidden="true"><SymbolDrawing primitives={layout.primitives} /></svg><span><b>{def.name}</b><small>{def.schematicSymbol?.value ?? `${def.pins!.length} external pins · ${def.subcategory ?? def.category}`}</small></span>{chosen?.id === def.id && <Check className="catalog-pick" size={14} />}</button>; })}{!modules.length && <p className="schematic-catalog-note">No matching catalog parts.</p>}</div></>}
          {/* What follows a part's choice says where it goes: set apart by a line, board and sheet side by side. */}
          <div className={isPart || kind === 'block' ? 'schematic-add-where' : undefined}>
          {!drafting && kind !== 'block' && <><label htmlFor="schematic-new-name">{fromLibrary ? 'What it is for' : 'Name'}{isPart && <span className="schematic-optional"> (optional)</span>}</label><input id="schematic-new-name" data-autofocus={!isPart || undefined} autoFocus={!isPart} required={!isPart} maxLength={120} value={name} placeholder={fromLibrary ? 'Pull-up, decoupling, filter …' : fromKicad ? kicad?.name ?? 'Use the symbol’s name' : drafting ? drafted?.spec.name || 'Use the component’s name' : isPart ? chosen?.name ?? 'Use the catalog name' : kind === 'board' ? 'Motion controller' : 'Power and protection'} onChange={(event) => setName(event.target.value)} /></>}
          {(kind === 'sheet' || onPage || kind === 'module') && <div className="schematic-add-pair">
            <div><label htmlFor="schematic-add-board">{kind === 'module' ? 'Mount on board' : 'Control board'}</label><select id="schematic-add-board" value={removedBoard ? '__removed_board__' : boardId} onChange={(event) => { setTarget(event.target.value); setSheetId(''); }}>{kind === 'module' && <option value="">Not mounted yet</option>}{removedBoard && <option value="__removed_board__" disabled>This board was removed</option>}{boards.map((board) => <option key={board.id} value={board.id}>{board.name}</option>)}</select></div>
            {kind !== 'sheet' && !!boardId && !removedBoard && <div><label htmlFor="schematic-add-sheet">Schematic sheet</label><select id="schematic-add-sheet" value={removedSheet ? '__removed_sheet__' : currentSheet} onChange={(event) => setSheetId(event.target.value)}>{removedSheet && <option value="__removed_sheet__" disabled>This sheet was removed</option>}{sheets.map((sheet) => <option key={sheet.id} value={sheet.id}>{sheet.name}</option>)}</select></div>}
          </div>}
          {kind === 'actuator' && <><label htmlFor="schematic-add-assembly">Assembly</label><select id="schematic-add-assembly" value={assemblyId} onChange={(event) => setAssemblyId(event.target.value)}><option value="">Robot</option>{project.assemblies.map((assembly) => <option key={assembly.id} value={assembly.id}>{assemblyPath(project, assembly.id).map((item) => item.name).join(' / ')}</option>)}</select></>}
          </div>
          <div className="dialog-callout"><SchematicIcon kind={kind} size={15} /><span>{here && kind === 'block' ? 'Its top-left goes where you right-clicked on the sheet. ' : here && (kind === 'component' || kind === 'module') ? 'It goes where you right-clicked on the sheet, or as near as it can without covering a symbol or touching a pin. ' : ''}{kind === 'board' ? 'The board starts with one sheet. Add more pages under the same board.' : fromLibrary ? 'A standard part: any maker’s part of this size, value and rating fits. Its symbol, picture and footprint come from the library.' : fromKicad ? 'A part of KiCad’s libraries: its symbol, pins and footprint are copied into this project, which opens without KiCad. A chip of several units is one box here.' : drafting ? 'A component of this project: its symbol is a box of its pins, its footprint KiCad’s. Change it later from its right-click, Edit component…; every part of it follows.' : kind === 'block' ? 'A block’s parts get designators of this project and keep their connections; a supply pin joins this project’s supply of that name. Blocks are kept on this computer, for every project.' : kind === 'sheet' || kind === 'component' ? 'Board sheets share the project’s electrical nets and the same physical PCB.' : kind === 'module' ? 'The library defines the internal pinout. Mount the module and wire its external pins.' : 'This adds one real device. It does not create an editable collection of schematic sheets.'}</span></div>
        </section>
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!valid}>{busy ? 'Adding…' : kind === 'block' ? 'Place block' : `Add ${title.name.toLowerCase()}`}</button></footer>
    </form>
  </SchematicModal>;
}
