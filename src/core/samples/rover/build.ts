type CallTool = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;

type Id = { id: string };
type WheelModule = { specs: { diameter_mm: number } };

/** Builds the P1 proof from an empty project through the same tools an agent sees. */
export async function buildRover(call: CallTool) {
  const motorModule = 'motor.dc.n20-6v-100rpm';
  const wheelModule = 'wheel.n20-43mm';
  const casterModule = 'wheel.caster.ball-12mm';
  await call('new_project', { name: 'P1 Rover' });
  const wheel = await call<WheelModule>('get_module', { moduleId: wheelModule });
  const radius = wheel.specs.diameter_mm / 2;

  const frame = await call<{ moduleId: string }>('create_solid_part', {
    name: 'Rover chassis',
    material: 'petg',
    place: false,
    features: [
      { op: 'box', size: [90, 60, 4], center: [-25, 0, radius + 8] },
      { op: 'box', size: [24, 14, 13], center: [-55, 0, 21.5] },
      { op: 'box', size: [18, 2, 15], center: [0, 29, radius - 1] },
      { op: 'box', size: [18, 2, 15], center: [0, -29, radius - 1] },
      { op: 'hole', diameter: 3.4, at: [0, 30, radius], axis: [0, -1, 0] },
    ],
    ports: [
      { id: 'left_motor', kind: 'face', position: [0, 28, radius], axis: [0, -1, 0] },
      { id: 'right_motor', kind: 'face', position: [0, -28, radius], axis: [0, 1, 0] },
      { id: 'caster', kind: 'face', position: [-55, 0, 15], axis: [0, 0, -1] },
    ],
  });
  const chassis = await call<Id>('add_part', { moduleId: frame.moduleId, position: [0, 0, 0] });
  const caster = await call<Id>('add_part', { moduleId: casterModule });
  await call('mate_parts', { a: `${chassis.id}.caster`, b: `${caster.id}.top` });

  const wheels = [];
  for (const [side, angle] of [['left', -90], ['right', 90]] as const) {
    const motor = await call<Id>('add_part', { moduleId: motorModule, name: `${side} motor`, rotation: [angle, 0, 0] });
    await call('mate_parts', { a: `${chassis.id}.${side}_motor`, b: `${motor.id}.face` });
    const tire = await call<Id>('add_part', { moduleId: wheelModule, name: `${side} wheel` });
    const mate = await call<Id>('mate_parts', { a: `${motor.id}.shaft`, b: `${tire.id}.bore`, offset: 12 });
    await call('set_joint', { mateId: mate.id, actuator: motor.id, name: `${side} wheel`, type: 'continuous' });
    wheels.push({ part: tire.id, joint: mate.id, radius_mm: radius });
  }

  return { caster: caster.id, wheels };
}
