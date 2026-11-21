import { Assembler, type Run } from './assembler';
import { buildElectronics } from './electronics';
import { buildSchematics } from './schematics';
import { esp32Firmware } from './firmware/esp32';
import { piFirmware } from './firmware/pi';
import { buildBehaviour } from './behaviour';
import { buildCover } from './covers';
import { buildAssemblySteps } from './assemblySteps';
import { buildExtensions } from './extensions';
import { buildWires } from './wires';
import { buildBody, buildLegs } from './mechanics';
import { hexapodParts, type PartInput } from './parts';
import type { ModuleLookup, Project } from '../../types';
import { poseMatrix } from '../../math';
import { h1PcbEngineering } from './pcbEngineering';
import { h1PcbNetClasses } from './pcbNetClasses';
import { buildH1PcbRegions } from './pcbRegions';
import { buildH1PcbMarkings } from './pcbMarkings';
import purchaseEstimates from './purchaseEstimates.json';

/**
 * The reference robot: an 18-servo hexapod that is complete in every view. It is built
 * by code, through the same commands an agent uses, so it can be rebuilt at any time and
 * serves as the project the software is tested against.
 */
export const HEXAPOD = {
  id: 'hexapod',
  name: 'Hexapod H1',
  description:
    'Six-legged walking robot, 18 × DS3218 servos (three joints per leg), ESP32 gait controller with Wi-Fi, Raspberry Pi Zero 2 W with a camera for vision, 2S LiPo. The body plates, brackets, femurs, tibias and feet are 3D printed; everything else is a standard part. Built in the pose all joints call 0: femurs level, tibias straight down.',
} as const;

/** A made part of the sample as the module input the solid service builds. */
export function moduleInput(part: PartInput): Record<string, unknown> {
  return {
    id: part.id,
    name: part.name,
    domain: 'mechanical',
    category: 'custom',
    subcategory: 'Hexapod H1',
    ...(part.group ? { group: part.group } : {}),
    description: part.description,
    tags: ['hexapod', 'custom', 'solid'],
    specs: { material: part.material },
    refPrefix: 'P',
    ...(part.mass_g !== undefined ? { mass_g: part.mass_g } : {}),
    manufacturing: {
      process: part.process,
      material: part.material,
      ...(part.steps ? { steps: part.steps } : {}),
      ...(part.print ? { print: part.print } : {}),
      ...(part.note ? { note: part.note } : {}),
      ...(part.fill ? { fill: part.fill } : {}),
      ...(part.tolerance ? { tolerance: part.tolerance } : {}),
      ...(part.tolerances ? { tolerances: part.tolerances } : {}),
      ...(part.finish ? { finish: part.finish } : {}),
      revision: 'A',
    },
    solid: { features: part.features, color: part.color },
    ports: part.ports,
  };
}

export const hexapodModules = (): Record<string, unknown>[] => hexapodParts().map(moduleInput);

export { WALK } from './behaviour';
export { REMOTE, hexapodFiles } from './extensions';

/**
 * Builds the robot into a project whose made parts (hexapodModules) are already defined.
 * `look` gives the project as it stands, for the steps that are worked out on the model itself.
 */
export function buildHexapod(run: Run, look: () => { project: Project; lookup: ModuleLookup }): void {
  const asm = new Assembler(run);
  const body = buildBody(asm, run);
  const legs = buildLegs(asm, body);
  const electronics = buildElectronics(asm, run, body, legs);
  run({ type: 'pcb.configure', configuration: { engineering: h1PcbEngineering(look().project) } });
  buildSchematics(run, electronics, look);
  const { esp32, pi } = electronics;
  buildWires(run, look, body, legs, electronics);
  const cover = buildCover(asm, body);
  const antenna = look().project.parts.find((part) => part.id === electronics.antenna)!;
  asm.mate(`${cover.shell}.antenna_mount`, `${antenna.id}.adhesive`, { expect: poseMatrix(antenna.position, antenna.rotation) });
  for (const [partId, files] of [[esp32, esp32Firmware(electronics.drivers)], [pi, piFirmware()]] as const) {
    for (const [path, content] of Object.entries(files)) run({ type: 'firmware.write', partId, path, content });
  }
  buildBehaviour(run, look, legs, esp32);
  buildH1PcbRegions(run, look().project, look().lookup);
  buildH1PcbMarkings(run, look().project, look().lookup);
  run({ type: 'pcb.configure', configuration: { netClasses: h1PcbNetClasses(look().project, look().lookup) } });
  buildExtensions(run, esp32);
  buildAssemblySteps(run, look);
  for (const { moduleId, ...estimate } of purchaseEstimates) run({ type: 'purchase.set', moduleId, estimate });
  run({ type: 'project.meta', name: HEXAPOD.name, description: HEXAPOD.description });
}
