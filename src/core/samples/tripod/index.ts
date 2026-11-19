import { hexapodParts, PART as H1_PART } from '../hexapod/parts';
import { moduleInput } from '../hexapod';
import type { Run } from '../hexapod/assembler';
import type { ModuleLookup, Project } from '../../types';
import { tripodParts } from './parts';
import { t2Accessories } from './accessories';
import { buildMechanics } from './mechanics';
import { pivotModules } from './pivots';
import { LEG_DETAIL, legDetailParts, tibiaOverride } from './legDetails';
import { t2ElectronicsModules } from './electronics';
import { t2LightingModules } from './lighting';
import { PART } from './parts';
import { buildDecks, deckModules, deckParts } from './decks';
import { buildElectronics } from './electronics';
import { buildT2Harness, t2HarnessModules } from './harness';
import { buildBehaviour, poseTracks } from './behaviour';
import { tripodFirmware, visionFirmware } from './firmware';
import { sensorModule, sensorBracket, buildRangeSensor } from './rangeSensor';

export const TRIPOD = {
  id: 'tripod-t2',
  name: 'Tripod T2 · Gen 2',
  description: 'Detailed three-legged Gen 2 robot: twelve removable body and roof panels, curved shin guards, 45 addressable lights, a front camera and ToF, nine bearing-supported servos, onboard computers and attached harnesses. Shared pose motions and firmware; dynamic walking and hardware endurance remain unvalidated. Hexapod H1 remains a separate sample.',
} as const;

/** Existing leg interfaces are reused in this project without changing H1's definitions. */
export function tripodModules(): Record<string, unknown>[] {
  const legParts: string[] = [H1_PART.bracket, H1_PART.femurPlate, H1_PART.femurFrame, H1_PART.tibia, H1_PART.foot];
  return [
    ...hexapodParts().filter((part) => legParts.includes(part.id)).map((source) => ({
      ...moduleInput(source.id === H1_PART.tibia ? tibiaOverride() : { ...source, color: source.id === H1_PART.foot ? '#222a32' : '#77828e' }),
      subcategory: 'Tripod T2',
    })),
    ...[...tripodParts(), ...legDetailParts(), ...deckParts(), sensorBracket()].map((part) => {
      const module = moduleInput(part);
      if ([LEG_DETAIL.diffuser, PART.diffuserLower, PART.diffuserUpper, PART.statusDiffuser].includes(part.id as typeof LEG_DETAIL.diffuser)) {
        module.solid = { ...(module.solid as object), material: 'emissive' };
      }
      return { ...module, subcategory: 'Tripod T2' };
    }),
    ...t2Accessories().map((part) => ({ ...moduleInput(part), subcategory: 'Tripod T2' })),
    ...pivotModules(),
    ...t2ElectronicsModules(), ...t2LightingModules(),
    ...deckModules(), ...t2HarnessModules(),
    sensorModule(),
  ];
}

export function buildTripod(run: Run, look: () => { project: Project; lookup: ModuleLookup }): void {
  const { asm, body, legs, head, lights } = buildMechanics(run, look);
  const mounts = buildDecks(asm, run, body, look);
  const range = buildRangeSensor(asm, body.electronics, head.collar);
  const electronics = buildElectronics(asm, run, body, legs, { ...mounts, camera: head.camera, lights, range });
  buildT2Harness(run, look, body, legs, electronics, mounts.deck);
  const tracks = poseTracks(look().project, look().lookup, legs);
  for (const [partId, files] of [[electronics.esp32, tripodFirmware(tracks)], [electronics.pi, visionFirmware()]] as const) {
    for (const [path, content] of Object.entries(files)) run({ type: 'firmware.write', partId, path, content });
  }
  buildBehaviour(run, tracks, electronics.esp32);
  run({ type: 'project.meta', name: TRIPOD.name, description: TRIPOD.description, projection: 'first' });
  run({ type: 'control.set', input: 'key:KeyQ', label: 'T1 hip −5° · articulation only', action: { kind: 'joint', joint: 'T1 femur', step: -5 } });
  run({ type: 'control.set', input: 'key:KeyE', label: 'T1 hip +5° · articulation only', action: { kind: 'joint', joint: 'T1 femur', step: 5 } });
}
