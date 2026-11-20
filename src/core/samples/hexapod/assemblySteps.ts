import type { AssemblyStepInput } from '../../commands/assemblySteps';
import { groupOf } from '../../groups';
import type { ModuleLookup, PartInstance, Project } from '../../types';
import type { Run } from './assembler';

/**
 * How the hexapod is put together (brief 174): the steps a builder follows, written from the way the model
 * itself is built (mechanics.ts, electronics.ts, covers.ts) — which screw holds what, what turns on which
 * bearing. Every part that is not a fastener or a wire is fitted in exactly one step. Nobody has built the
 * robot yet: the order is the one the design allows, not one a bench has proved.
 */
export function buildAssemblySteps(run: Run, look: () => { project: Project; lookup: ModuleLookup }): void {
  const { project, lookup } = look();
  const def = (p: PartInstance) => lookup(p.moduleId);
  const solid = project.parts.filter((p) => groupOf(p, def(p)) !== 'wiring' && !def(p)?.boardLand);
  const taken = new Set<string>();
  /** The parts a step fits: those its test names that no earlier step has taken. */
  const fit = (test: (p: PartInstance) => boolean): string[] => {
    const ids = solid.filter((p) => !taken.has(p.id) && test(p)).map((p) => p.id);
    for (const id of ids) taken.add(id);
    return ids;
  };
  const named = (pattern: RegExp) => fit((p) => pattern.test(p.name));
  const hex = ['2.5 mm hex key', '5.5 mm nut driver'];

  const steps: AssemblyStepInput[] = [
    {
      title: 'Press the bearings into the printed parts',
      text: 'Each femur frame takes two F693ZZ bearings, one at its hip end and one at its knee end, pressed in from the inside, flange first; each coxa bracket takes one in its lower arm. Press them in square, by hand or in a vice between two flat blocks — the printed seats are a press fit. Press the M3 nuts into the pockets of the coxa brackets and the tibias now, while they can still be reached.',
      parts: fit((p) => def(p)?.category === 'bearing'),
      tools: ['small vice, or an arbor press'],
    },
    {
      title: 'Centre all eighteen servos',
      text: 'Before any horn goes on, connect each servo to a servo tester (or to the powered and programmed controller board) and send it to its middle, 1500 µs. The robot is built in the pose every joint calls 0 — femurs level, tibias straight down — and a horn put on a servo that is not centred cannot be corrected later without taking the leg apart.',
      tools: ['servo tester'],
    },
    {
      title: 'Fit the six coxa servos into the top plate',
      text: 'Each coxa servo is held to the top plate, shaft up, by four M3 × 10 screws through its tabs with nuts under the plate.',
      assembly: 'Body',
      parts: [...named(/^Top plate$/), ...named(/ coxa servo$/)],
      tools: hex,
    },
    {
      title: 'Close the frame: eight standoffs, the battery, the bottom plate',
      text: 'Screw the eight frame standoffs under the top plate with M3 × 8 screws from above. Lay the battery on its seat on the bottom plate, then close the frame with the bottom plate and eight M3 × 8 screws from below.',
      assembly: 'Body',
      parts: [...named(/^Frame standoff /), ...named(/^Battery$/), ...named(/^Bottom plate$/)],
      tools: hex,
    },
    {
      title: 'Hang a coxa bracket on each coxa servo',
      text: 'Push a horn onto each centred coxa servo, the bracket pointing straight out from the body. Screw the bracket to the horn: one M3 × 10 through the middle into the servo shaft, four M3 × 8 into the horn. From below, pass an M3 × 12 screw up through the bearing in the bracket\'s lower arm and through the bottom plate, and lock it with its nut inside the frame: the bracket now turns on the servo above and on that screw below. Tighten the nut until the play is gone and the bracket still turns freely.',
      parts: [...named(/ coxa horn$/), ...named(/ coxa bracket$/)],
      tools: hex,
    },
    {
      title: 'Fit a femur servo into each bracket',
      text: 'The femur servo stands upright in the bracket, shaft pointing across the leg, held by four M3 × 10 screws with nuts. Opposite its shaft, put the M3 × 8 pivot screw through the bracket\'s far wall with its nut: the femur frame\'s hip bearing will ride on it.',
      parts: named(/ femur servo$/),
      tools: hex,
    },
    {
      title: 'Build the six femurs',
      text: 'Push a horn onto each centred femur servo, level. Screw the femur plate to it — M3 × 10 into the shaft, four M3 × 6 into the horn. Bring the femur frame up on the other side: its hip bearing slides onto the pivot screw of the bracket, and one M3 × 16 screw with a nut joins frame and plate through the post between them. Screw the second horn to the knee end of the plate with four M3 × 6 screws: the tibia servo will hang from it.',
      parts: [...named(/ femur horn$/), ...named(/ femur plate$/), ...named(/ femur frame$/), ...named(/ tibia horn$/)],
      tools: hex,
    },
    {
      title: 'Hang the tibias',
      text: 'Push each centred tibia servo onto the horn at the knee, its body straight down, and fix it with the M3 × 10 screw into the shaft. Screw the printed tibia to the servo\'s tabs with four M3 × 10 screws and nuts, and put its M3 × 8 pivot screw through the knee bearing of the femur frame with its nut. Push the foot onto the end of the tibia.',
      parts: [...named(/ tibia servo$/), ...named(/ tibia$/), ...named(/ foot$/)],
      tools: hex,
    },
    {
      title: 'Mount the electronics on the top plate',
      text: 'Test the controller board on the bench first (Build → Make → its board → Test). Screw the four board standoffs onto the top plate with M3 × 8 screws from below, and the camera mast at the nose with two M3 × 12 screws and nuts; the camera goes onto the mast with four M2 × 10 screws and nuts. Fix the two servo supplies on their seats on the top plate. Lay the board on its standoffs — the cover\'s standoffs will hold it down — with every module seated on its headers.',
      assembly: 'Electronics',
      parts: [...named(/^Board standoff /), ...fit((p) => groupOf(p, def(p)) === 'electronics' && !/antenna/i.test(p.name)), ...named(/^Camera mast$/)],
      tools: [...hex, '1.5 mm hex key'],
    },
    {
      title: 'Lay the wires',
      text: 'Plug each servo lead into the channel the design gives its joint (the Schematic, or ROBOT_JOINTS in the gait controller\'s generated robot_model.h), and lay it along its ties: a lead that crosses a joint needs its slack at the joint, not along the leg. Then the power leads, as the schematic shows them. Cut each wire to the length the cut list gives.',
      tools: ['side cutters', 'cable ties'],
    },
    {
      title: 'Put the cover on',
      text: 'Screw the four cover standoffs down through the corners of the controller board into the board\'s own standoffs — their studs are what holds the board. Stick the flex antenna to its place on the cover and plug it into the gait controller. Press the orange line into the groove of the cover\'s roof, set the cover on its standoffs and fix it with four M3 × 6 screws from above.',
      parts: [...named(/^Cover standoff /), ...named(/antenna/i), ...fit((p) => groupOf(p, def(p)) === 'cover')],
      tools: hex,
    },
    {
      title: 'First power, on a stand',
      text: 'Set the robot on a stand with its legs free, power it from the battery and move one joint at a time from the Controls of the studio. Check that every joint turns the way the model does, and trim each servo\'s neutral in the firmware until the leg stands as it is drawn. Only then put it on the floor. The direction signs and the neutral trims have never been set on a real robot.',
    },
  ];
  run({ type: 'assembly.steps.set', steps });
}
