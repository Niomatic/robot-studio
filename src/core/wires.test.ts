import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { runChecks } from './checks';
import { isRouted, type RoutedPart } from './routes';
import { buildArm } from './testing/arm';
import { isWireKind, SLACK, wireFacts } from './wires';

const sample = { primitives: [{ shape: { type: 'box', size: [40, 2, 2] } }] };
const THIN = { id: 'test.wire.thin', name: 'Thin wire', group: 'wiring', specs: { outer_diameter_mm: 2, min_bend_radius_mm: 5 }, geometry: sample };
const THICK = { id: 'test.wire.thick', name: 'Thick wire', group: 'wiring', specs: { outer_diameter_mm: 4, min_bend_radius_mm: 10 }, geometry: sample };

/** The two-link arm with two kinds of wire to lay on it. */
function arm() {
  const t = buildArm();
  t.run({ type: 'module.define', module: THIN });
  t.run({ type: 'module.define', module: THICK });
  const [base, upper] = t.project.parts.map((p) => p.id);
  const wire = () => t.project.parts.find(isRouted) as RoutedPart;
  const facts = () => wireFacts(t.project, t.lookup, wire());
  return { t, base, upper, wire, facts };
}

describe('a wire', () => {
  it('is as long as its route where it runs along one body', () => {
    const { t, upper, facts } = arm();
    t.run({ type: 'part.add', moduleId: THIN.id, route: [{ partId: upper, at: [10, 0, 10] }, { partId: upper, at: [90, 0, 10] }] });
    expect(facts()).toMatchObject({ kind: 'Thin wire', ties: 2, diameter_mm: 2, length_mm: 80, route_mm: 80, spare_mm: 0, own_length: false, allowed_bend_mm: 5 });
  });

  it('has a little to spare where it crosses a joint, whatever pose the robot was left in', () => {
    const { t, base, upper, facts } = arm();
    // From the base to the middle of the upper arm: the shoulder joint lies between the two ties.
    t.run({ type: 'part.add', moduleId: THIN.id, route: [{ partId: base, at: [0, 0, 30] }, { partId: upper, at: [50, 0, 10] }] });
    const way = Math.hypot(50, 10);
    expect(facts().route_mm).toBeCloseTo(way, 1);
    expect(facts().length_mm).toBeCloseTo(way * (1 + SLACK), 1);
    const built = facts();
    t.run({ type: 'joint.move', values: { shoulder: 70 } });
    expect(facts()).toEqual(built);
  });

  it('is long enough for the whole travel of a joint it crosses', () => {
    const { t, base, upper, facts } = arm();
    // Tied to the base 30 mm off the shoulder's axis: turning the arm a quarter turn either way takes the other tie away from it.
    t.run({ type: 'part.add', moduleId: THIN.id, route: [{ partId: base, at: [30, 0, 30] }, { partId: upper, at: [50, 0, 10] }] });
    const built = Math.hypot(20, 10);
    const turned = Math.hypot(30, 50, 10);
    expect(facts().route_mm).toBeCloseTo(built, 1);
    expect(facts().length_mm).toBeCloseTo(turned + built * SLACK, 1);
  });

  it('takes the length it is given, and says when that is shorter than its route', () => {
    const { t, upper, wire, facts } = arm();
    t.run({ type: 'part.add', moduleId: THIN.id, length: 120, route: [{ partId: upper, at: [10, 0, 10] }, { partId: upper, at: [90, 0, 10] }] });
    expect(facts()).toMatchObject({ length_mm: 120, own_length: true, spare_mm: 40 });
    expect(runChecks(t.project, t.lookup).filter((i) => i.code.startsWith('wire.'))).toEqual([]);
    t.run({ type: 'wire.set', id: wire().id, length: 60 });
    const issue = runChecks(t.project, t.lookup).find((i) => i.code === 'wire.short')!;
    expect(issue.severity).toBe('error');
    expect(issue.message).toMatch(/60 mm long, but its route needs 80 mm/);
    // Back to what the route needs.
    expect(t.run({ type: 'wire.set', id: wire().id, length: null })).toMatchObject({ length_mm: 80, own_length: false });
    expect(() => t.run({ type: 'wire.set', id: wire().id, length: -5 })).toThrow(/length must be/);
    expect(() => t.run({ type: 'part.add', moduleId: 'test.arm', length: 50 })).toThrow(/Only a wire has a length/);
  });

  it('changes to another size and keeps its route', () => {
    const { t, upper, wire } = arm();
    t.run({ type: 'part.add', moduleId: THIN.id, route: [{ partId: upper, at: [10, 0, 10] }, { partId: upper, at: [90, 0, 10] }] });
    const route = wire().route;
    expect(t.run({ type: 'wire.set', id: wire().id, kind: THICK.id })).toMatchObject({ kind: 'Thick wire', diameter_mm: 4, allowed_bend_mm: 10, length_mm: 80 });
    // Its name followed its kind, because nobody had given it one of its own.
    expect(wire()).toMatchObject({ moduleId: THICK.id, name: 'Thick wire', route });
    t.run({ type: 'part.update', id: wire().id, patch: { name: 'Knee lead' } });
    t.run({ type: 'wire.set', id: wire().id, kind: THIN.id });
    expect(wire().name).toBe('Knee lead');
    expect(() => t.run({ type: 'wire.set', id: wire().id, kind: 'test.arm' })).toThrow(/not a kind of wire/);
    expect(() => t.run({ type: 'wire.set', id: upper, kind: THIN.id })).toThrow(/not a wire/);
  });
});

describe('the kinds of wire in the catalogue', () => {
  const kinds = BUILTIN_CATALOG.filter(isWireKind);
  const family = (name: string) => kinds.filter((k) => k.subcategory === name);

  it('has single wire and pairs in standard sizes, a servo lead and a hose', () => {
    expect(family('Single wire').map((k) => k.specs.gauge_awg)).toEqual([28, 26, 24, 22, 20, 18, 16, 14, 12]);
    expect(family('Power pair').map((k) => k.specs.gauge_awg)).toEqual([20, 18, 16, 14, 12]);
    expect(family('Servo lead')).toHaveLength(1);
    expect(family('Pneumatic tube')).toHaveLength(1);
    expect(new Set(kinds.map((k) => k.id)).size).toBe(kinds.length);
  });

  it('says of every kind how thick it is and how tightly it may bend, and thicker wire is thicker', () => {
    for (const kind of kinds) {
      expect(Number(kind.specs.outer_diameter_mm), kind.id).toBeGreaterThan(0);
      expect(Number(kind.specs.min_bend_radius_mm), kind.id).toBeGreaterThan(0);
    }
    const outer = family('Single wire').map((k) => Number(k.specs.outer_diameter_mm));
    expect([...outer].sort((a, b) => a - b)).toEqual(outer);
  });
});
