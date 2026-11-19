import { describe, expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { Project } from '@core/types';
import type { MenuItem } from '@/ui/ContextMenu';
import { sheetMenu, type SheetActions } from './sheetMenu';

/** What was right-clicked: an element inside a unit, a net, a note, or none of them. */
const on = (attrs: Record<string, string>) => ({ closest: (selector: string) => {
  const name = /\[(.+)\]/.exec(selector)![1];
  return name in attrs ? { getAttribute: () => attrs[name] } : null;
} }) as unknown as Element;

function setup(editable = true) {
  const project: Project = { ...createProject('Menu'), parts: [{ id: 'U1', moduleId: 'm', name: 'Gait controller', position: [0, 0, 0], rotation: [0, 0, 0], schematicAppearance: { title: 'ESP32 controller' } }], nets: [{ id: 'N1', name: 'TX', nodes: [] }] };
  const act: SheetActions = {
    editable, allPins: false, selected: 1, details: vi.fn(), customize: vi.fn(), manage: vi.fn(), showIn3D: vi.fn(), showOnPcb: vi.fn(), onBoard: () => false, openCode: vi.fn(), programmable: (id: string) => id === 'U1',
    turn: vi.fn(), turnable: () => false, mirror: vi.fn(), mirrorable: () => false, copy: vi.fn(), duplicate: vi.fn(), repeat: vi.fn(), symbolEditable: () => false, editSymbol: vi.fn(), componentEditable: () => false, editComponent: vi.fn(), saveBlock: vi.fn(), editUnits: vi.fn(), remove: vi.fn(), revalue: vi.fn(), revaluable: () => false, align: vi.fn(),
    selectAll: vi.fn(), connectFrom: vi.fn(), supplies: [{ id: 'G', name: 'GND', ground: true }, { id: 'V', name: '3V3', ground: false }], connectTo: vi.fn(), connectToNet: vi.fn(), netOfPin: () => undefined, disconnect: vi.fn(),
    noConnect: vi.fn(), flagged: () => false, labels: vi.fn(), selectNet: vi.fn(), routeAutomatically: vi.fn(), renameNet: vi.fn(), removeNet: vi.fn(),
    addHere: vi.fn(), noteHere: vi.fn(), editNote: vi.fn(), frameNote: vi.fn(), noteFramed: () => false, removeNote: vi.fn(),
    add: vi.fn(), newPage: vi.fn(), find: vi.fn(), erc: vi.fn(), netClassesOf: () => null, setNetClass: vi.fn(), directivesOf: () => null, pairWith: vi.fn(), unpair: vi.fn(), lengthTarget: vi.fn(), drawShape: vi.fn(), shapeOf: () => ({ kind: 'line' as const, dashed: false }), setShape: vi.fn(), removeShape: vi.fn(), frame: vi.fn(), drawBus: vi.fn(), busOf: () => undefined, editBus: vi.fn(), redrawBus: vi.fn(), removeBus: vi.fn(), fit: vi.fn(), actualSize: vi.fn(), togglePins: vi.fn(),
  };
  return { project, act };
}
const labels = (items: MenuItem[]) => items.map((item) => item === 'separator' ? '—' : item.label);
const pick = (items: MenuItem[], label: string) => (items.find((item) => item !== 'separator' && item.label === label) as Exclude<MenuItem, 'separator'>);

describe('the right-click menu of a schematic sheet (briefs 123, 129)', () => {
  it('offers a unit its details, its code when it is programmed, its picture and title, managing it, the 3D view and deleting it', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), act);
    expect(menu.title).toBe('U1 · ESP32 controller');
    expect(labels(menu.items)).toEqual(['Details', 'Wiring', '—', 'Open its code', '—', 'Copy', 'Duplicate', 'Repeat as channels…', 'Save as design block…', '—', 'Picture and title…', 'Manage…', '—', 'Show in 3D', '—', 'Delete']);
    pick(menu.items, 'Details').run();
    expect(act.details).toHaveBeenCalledWith({ part: 'U1' }, 'overview');
    pick(menu.items, 'Wiring').run();
    expect(act.details).toHaveBeenCalledWith({ part: 'U1' }, 'wiring');
    pick(menu.items, 'Open its code').run();
    expect(act.openCode).toHaveBeenCalledWith('U1');
    pick(menu.items, 'Picture and title…').run();
    expect(act.customize).toHaveBeenCalledWith({ kind: 'part', id: 'U1' });
    pick(menu.items, 'Show in 3D').run();
    expect(act.showIn3D).toHaveBeenCalledWith('U1');
    pick(menu.items, 'Save as design block…').run();
    expect(act.saveBlock).toHaveBeenCalledWith('U1');
    pick(menu.items, 'Delete').run();
    expect(act.remove).toHaveBeenCalledWith('U1');
    // A device view is read-only: nothing to manage or delete there.
    const readOnly = labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), setup(false).act).items);
    expect(readOnly).not.toContain('Manage…');
    expect(readOnly).not.toContain('Delete');
  });

  it('offers a net its details and its wires, automatic routing only when it was drawn by hand, renaming and deleting it', () => {
    const { project, act } = setup();
    pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items, 'Details').run();
    expect(act.details).toHaveBeenCalledWith({ net: 'N1' });
    expect(pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items, 'Route automatically').disabled).toBe(true);
    const drawn = { ...project, schematicWires: { N1: [{ from: { partId: 'U1', pinId: 'A' }, to: { partId: 'U1', pinId: 'B' }, via: [] }] } };
    const menu = sheetMenu(drawn, on({ 'data-net-id': 'N1' }), act);
    expect(menu.title).toBe('TX');
    pick(menu.items, 'Route automatically').run();
    expect(act.routeAutomatically).toHaveBeenCalledWith('N1');
    pick(menu.items, 'Rename…').run();
    expect(act.renameNet).toHaveBeenCalledWith('N1');
    pick(menu.items, 'Delete connection').run();
    expect(act.removeNet).toHaveBeenCalledWith('N1');
    expect(labels(sheetMenu(project, on({ 'data-net-id': 'N1' }), setup(false).act).items)).not.toContain('Delete connection');
  });

  it('offers the empty sheet what can be added there first, then paste, a new page, find and the view (brief 166)', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({}), act).items)).toEqual([
      'Add a resistor here…', 'Add a capacitor here…', 'Add an inductor here…', 'Add a component from the catalogue…', 'Add a part from KiCad’s libraries…', 'Define a new component here…', 'Add a module here…', 'Place a design block here…', 'Write a note here…', 'Draw from here', '—',
      'New page of this board…', 'Frame and title block…', 'Find…', 'Electrical rule check', 'Select all', '—', 'Fit view', 'Actual size', 'Show all pins',
    ]);
    const menu = sheetMenu(project, on({}), { ...act, paste: vi.fn() });
    expect(labels(menu.items).slice(11, 13)).toEqual(['Paste here', '—']);
    pick(menu.items, 'Place a design block here…').run();
    expect(act.addHere).toHaveBeenCalledWith('block');
    pick(menu.items, 'Define a new component here…').run();
    expect(act.addHere).toHaveBeenCalledWith('new');
    pick(pick(menu.items, 'Draw from here').items!, 'An arrow').run();
    expect(act.drawShape).toHaveBeenCalledWith('arrow');
    pick(menu.items, 'Frame and title block…').run();
    expect(act.frame).toHaveBeenCalled();
    pick(menu.items, 'Add a capacitor here…').run();
    expect(act.addHere).toHaveBeenCalledWith('capacitor');
    pick(menu.items, 'Add a module here…').run();
    expect(act.addHere).toHaveBeenCalledWith('module');
    pick(menu.items, 'Write a note here…').run();
    expect(act.noteHere).toHaveBeenCalled();
    pick(menu.items, 'Find…').run();
    expect(act.find).toHaveBeenCalled();
    // A device view has no pages: it adds a device.
    expect(labels(sheetMenu(project, on({}), setup(false).act).items)).toEqual(['Add a device…', '—', 'Find…', 'Electrical rule check', 'Select all', '—', 'Fit view', 'Actual size', 'Show all pins']);
  });

  it('offers to turn a symbol that can be turned, on a sheet that can be edited (brief 138)', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), act).items)).not.toContain('Turn a quarter');
    const turnable = { ...act, turnable: () => true };
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), turnable);
    expect(labels(menu.items)).toContain('Turn a quarter');
    pick(menu.items, 'Turn a quarter').run();
    expect(act.turn).toHaveBeenCalledWith('U1');
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...turnable, editable: false }).items)).not.toContain('Turn a quarter');
  });

  it('offers a free pin a connection, the supplies and a net by name, and a no-connect flag; a wired pin its disconnection (brief 166)', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), act);
    expect(menu.title).toBe('U1.IO4');
    expect(labels(menu.items).slice(0, 4)).toEqual(['Connect from U1.IO4', 'Connect to', 'Mark as not connected', '—']);
    const to = pick(menu.items, 'Connect to');
    expect(labels(to.items!)).toEqual(['GND', '3V3', '—', 'A net by its name…']);
    pick(to.items!, 'GND').run();
    expect(act.connectTo).toHaveBeenCalledWith({ partId: 'U1', pinId: 'IO4' }, 'G');
    pick(to.items!, 'A net by its name…').run();
    expect(act.connectToNet).toHaveBeenCalledWith({ partId: 'U1', pinId: 'IO4' });
    pick(menu.items, 'Mark as not connected').run();
    expect(act.noConnect).toHaveBeenCalledWith({ partId: 'U1', pinId: 'IO4' }, true);
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), { ...act, flagged: () => true }).items)).toContain('Remove the no-connect flag');
    const wired = sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), { ...act, netOfPin: () => ({ id: 'N1', name: 'TX' }) });
    expect(labels(wired.items).slice(0, 3)).toEqual(['Connect from U1.IO4', 'Disconnect from TX', '—']);
    pick(wired.items, 'Disconnect from TX').run();
    expect(act.disconnect).toHaveBeenCalledWith({ partId: 'U1', pinId: 'IO4' });
    // Read-only: a connection can start from it (to an external pin), nothing more.
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1', 'data-pin-id': 'IO4' }), setup(false).act).items).slice(0, 2)).toEqual(['Connect from U1.IO4', '—']);
  });

  it('mirrors, copies, aligns and cross-probes a unit, and names how many symbols an action takes', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...act, mirrorable: () => true, onBoard: () => true, selected: 3 });
    expect(labels(menu.items)).toEqual(expect.arrayContaining(['Mirror 3 symbols', 'Align 3 symbols', 'Copy 3 symbols', 'Duplicate 3 symbols', 'Show on the PCB', 'Delete 3 symbols']));
    pick(menu.items, 'Mirror 3 symbols').run();
    expect(act.mirror).toHaveBeenCalledWith('U1');
    pick(menu.items, 'Show on the PCB').run();
    expect(act.showOnPcb).toHaveBeenCalledWith('U1');
    const align = pick(menu.items, 'Align 3 symbols').items!;
    pick(align, 'Distribute across').run();
    expect(act.align).toHaveBeenCalledWith('distributeX');
    // Two symbols align, but take three to be distributed.
    const two = pick(sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...act, selected: 2 }).items, 'Align 2 symbols').items!;
    expect(pick(two, 'Align left edges').disabled).toBe(false);
    expect(pick(two, 'Distribute down').disabled).toBe(true);
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), act).items).some((label) => label.startsWith('Align'))).toBe(false);
  });

  it('edits a component of the project\'s own whole, and arranges the box of any other (brief 166, S3c, S3e)', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...act, symbolEditable: () => true }).items)).toContain('Edit symbol…');
    const own = sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...act, symbolEditable: () => true, componentEditable: () => true });
    expect(labels(own.items)).toContain('Edit component…');
    expect(labels(own.items)).not.toContain('Edit symbol…');
    pick(own.items, 'Edit component…').run();
    expect(act.editComponent).toHaveBeenCalledWith('U1');
    // Any box is drawn as sub-components from here (brief 166, S3g).
    expect(labels(own.items)).toContain('Sub-components…');
    pick(own.items, 'Sub-components…').run();
    expect(act.editUnits).toHaveBeenCalledWith('U1');
  });

  it('changes a standard part\'s value in place (brief 166)', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-part-id': 'U1' }), { ...act, revaluable: () => true });
    pick(menu.items, 'Change value…').run();
    expect(act.revalue).toHaveBeenCalledWith('U1');
  });

  it('offers a note its edit, its frame and its deletion (brief 166)', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-note-id': 'T1' }), act);
    expect(menu.title).toBe('Note T1');
    expect(labels(menu.items)).toEqual(['Edit…', 'Draw a frame round it', '—', 'Delete']);
    pick(menu.items, 'Draw a frame round it').run();
    expect(act.frameNote).toHaveBeenCalledWith('T1', true);
    pick(sheetMenu(project, on({ 'data-note-id': 'T1' }), { ...act, noteFramed: () => true }).items, 'Take the frame away').run();
    expect(act.frameNote).toHaveBeenCalledWith('T1', false);
    pick(menu.items, 'Delete').run();
    expect(act.removeNote).toHaveBeenCalledWith('T1');
  });

  it('offers a line its dash, its arrowhead and its deletion (brief 166)', () => {
    const { project, act } = setup();
    const menu = sheetMenu(project, on({ 'data-shape-id': 'G1' }), act);
    expect(menu.title).toBe('Line G1');
    expect(labels(menu.items)).toEqual(['Draw it dashed', 'Turn it into an arrow', '—', 'Delete']);
    pick(menu.items, 'Turn it into an arrow').run();
    expect(act.setShape).toHaveBeenCalledWith('G1', { kind: 'arrow' });
    pick(menu.items, 'Delete').run();
    expect(act.removeShape).toHaveBeenCalledWith('G1');
    expect(labels(sheetMenu(project, on({ 'data-shape-id': 'G2' }), { ...act, shapeOf: () => ({ kind: 'rect', dashed: true }) }).items)).toEqual(['Draw it solid', '—', 'Delete']);
  });

  it('puts a net in one of its board\'s net classes, or none (brief 166)', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items)).not.toContain('Net class');
    const classes = { ...act, netClassesOf: () => ({ classes: [{ id: 'power', name: 'Power', detail: '' }, { id: 'signal', name: 'Signal', detail: '' }], current: 'power' }) };
    const item = pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), classes).items, 'Net class');
    expect(item.detail).toBe('Power');
    expect(item.items!.map((entry) => entry === 'separator' ? '—' : `${entry.label}${entry.on ? ' ✓' : ''}`)).toEqual(['Power ✓', 'Signal', '—', 'The board\'s own rules']);
    pick(item.items!, 'Signal').run();
    expect(act.setNetClass).toHaveBeenCalledWith('N1', 'signal');
    pick(item.items!, 'The board\'s own rules').run();
    expect(act.setNetClass).toHaveBeenCalledWith('N1', null);
    const none = pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), { ...act, netClassesOf: () => ({ classes: [], current: null }) }).items, 'Net class');
    expect(none.disabled).toBe(true);
  });

  it('pairs a net with the other half of its name, takes it out of its pair, and sets its length (brief 166, S3)', () => {
    const { project, act } = setup();
    expect(labels(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items)).not.toContain('Differential pair');
    const single = { ...act, directivesOf: () => ({ pair: null, partners: [{ id: 'N2', name: 'RX', pairName: 'TX/RX' }], length: null }) };
    const menu = sheetMenu(project, on({ 'data-net-id': 'N1' }), single).items;
    const pair = pick(menu, 'Differential pair');
    expect(labels(pair.items!)).toEqual(['With RX']);
    pick(pair.items!, 'With RX').run();
    expect(act.pairWith).toHaveBeenCalledWith('N1', 'N2');
    pick(menu, 'Length target…').run();
    expect(act.lengthTarget).toHaveBeenCalledWith('N1');
    const paired = { ...act, directivesOf: () => ({ pair: { name: 'USB', sign: 'p' as const, partner: 'USB_DN' }, partners: [], length: '50 ±1 mm' }) };
    const items = sheetMenu(project, on({ 'data-net-id': 'N1' }), paired).items;
    expect(pick(items, 'Differential pair').detail).toBe('USB +');
    expect(pick(items, 'Length target…').detail).toBe('50 ±1 mm');
    pick(pick(items, 'Differential pair').items!, 'Take it out of the pair').run();
    expect(act.unpair).toHaveBeenCalledWith('N1');
  });

  it('draws a net with labels, or as wires again', () => {
    const { project, act } = setup();
    pick(sheetMenu(project, on({ 'data-net-id': 'N1' }), act).items, 'Draw as labels').run();
    expect(act.labels).toHaveBeenCalledWith('N1', true);
    pick(sheetMenu({ ...project, schematicLabels: ['N1'] }, on({ 'data-net-id': 'N1' }), act).items, 'Draw as wires').run();
    expect(act.labels).toHaveBeenCalledWith('N1', false);
  });
});
