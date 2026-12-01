import { describe, expect, it } from 'vitest';
import { PLACES, fallbackPlace, heldPlaces, isEditor, parseView, placeOf, showsPlace, viewKey, type StudioWindow, type WindowView } from './windows';

const win = (view: WindowView): StudioWindow => ({ id: viewKey(view), view });

describe('the name of what a window shows', () => {
  it('reads back what it wrote, for a place and for a file in a folder', () => {
    for (const view of [{ place: 'schematic' }, { file: { partId: 'U1', path: 'main.ino' } }, { file: { partId: 'U2', path: 'src/gait:v2.h' } }] as WindowView[]) expect(parseView(viewKey(view))).toEqual(view);
    expect(viewKey({ place: 'pcb' })).toBe('place:pcb');
    expect(viewKey({ file: { partId: 'U1', path: 'main.ino' } })).toBe('file:U1:main.ino');
  });

  it('names a sub-assembly or a part that is edited in a window of its own', () => {
    for (const view of [{ assembly: 'A3' }, { part: 'U1' }, { part: 'leg-1_knee' }] as WindowView[]) expect(parseView(viewKey(view))).toEqual(view);
    expect(viewKey({ assembly: 'A3' })).toBe('assembly:A3');
    expect(viewKey({ part: 'U1' })).toBe('part:U1');
    expect(isEditor({ assembly: 'A3' })).toBe(true);
    expect(isEditor({ part: 'U1' })).toBe(true);
    expect(isEditor({ place: 'assembly' })).toBe(false);
    expect(isEditor(null)).toBe(false);
    for (const bad of ['assembly:', 'part:', 'part:U 1', 'assembly:a/b', `part:${'x'.repeat(41)}`]) expect(parseView(bad), bad).toBeNull();
  });

  it('refuses what is not a view: it comes from an address, a file on disk, an agent', () => {
    // Controls is a mode of the Robot place, not a place that can be taken out by itself.
    for (const bad of [null, undefined, 7, '', 'schematic', 'place:', 'place:controls', 'place:nowhere', 'file:', 'file:U1', 'file:U1:', 'file::main.ino', 'file:U 1:main.ino', 'file:U1:a\nb', `file:U1:${'x'.repeat(201)}`]) expect(parseView(bad), String(bad)).toBeNull();
  });

  it('accepts a custom design id independently of its placed instances', () => {
    const design = { design: 'hexapod.femur-plate' };
    expect(parseView(viewKey(design))).toEqual(design);
    expect(heldPlaces([win(design)])).toEqual([]);
    expect(parseView('design:invalid/id')).toBeNull();
    const draft = { newDesign: 'draft-1' };
    expect(parseView(viewKey(draft))).toEqual(draft);
    expect(parseView('new-design:')).toBeNull();
    expect(heldPlaces([win(draft)])).toEqual([]);
  });

  it('names the Source Control window, which holds no place', () => {
    expect(viewKey({ sourceControl: true })).toBe('source-control');
    expect(parseView('source-control')).toEqual({ sourceControl: true });
    expect(heldPlaces([win({ sourceControl: true })])).toEqual([]);
    expect(parseView('source-control:x')).toBeNull();
  });
});

describe('where a place is shown', () => {
  it('has nine places, and control mode belongs to Robot', () => {
    expect(PLACES).toEqual(['assembly', 'motion', 'schematic', 'pcb', 'code', 'ai', 'mechanical', 'project', 'build']);
    expect(placeOf('controls')).toBe('assembly');
    expect(placeOf('pcb')).toBe('pcb');
  });

  it('is the main window for every place that is not out, and the place\'s own window when it is', () => {
    const windows = [win({ place: 'schematic' }), win({ file: { partId: 'U1', path: 'main.ino' } })];
    expect(heldPlaces(windows)).toEqual(['schematic']);
    expect(showsPlace(null, windows, 'assembly')).toBe(true);
    expect(showsPlace(null, windows, 'schematic')).toBe(false);
    // A file's window is not the Code place: the main window still shows that.
    expect(showsPlace(null, windows, 'code')).toBe(true);
    expect(showsPlace({ place: 'schematic' }, windows, 'schematic')).toBe(true);
    expect(showsPlace({ place: 'schematic' }, windows, 'pcb')).toBe(false);
    // The Robot window goes into control mode itself.
    expect(showsPlace({ place: 'assembly' }, [win({ place: 'assembly' })], 'controls')).toBe(true);
    expect(showsPlace({ file: { partId: 'U1', path: 'main.ino' } }, windows, 'code')).toBe(false);
    // A window that edits a piece of the robot takes no place out: the main window still shows Robot, and the editor shows none.
    const editing = [win({ assembly: 'A3' }), win({ part: 'U1' })];
    expect(heldPlaces(editing)).toEqual([]);
    expect(showsPlace(null, editing, 'assembly')).toBe(true);
    expect(showsPlace({ assembly: 'A3' }, editing, 'assembly')).toBe(false);
    expect(showsPlace({ part: 'U1' }, editing, 'code')).toBe(false);
  });

  it('sends the main window to Robot when its place is taken out, else to the first one left', () => {
    expect(fallbackPlace(['schematic'])).toBe('assembly');
    expect(fallbackPlace(['assembly', 'motion'])).toBe('schematic');
    expect(fallbackPlace([...PLACES])).toBeNull();
  });
});
