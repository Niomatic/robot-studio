import capacitors from '../../../library/electrical/families/capacitors.json';
import inductors from '../../../library/electrical/families/inductors.json';
import resistors from '../../../library/electrical/families/resistors.json';
import capacitorSmd from '../../../library/electrical/footprints/Capacitor_SMD.json';
import capacitorTantalum from '../../../library/electrical/footprints/Capacitor_Tantalum_SMD.json';
import capacitorTht from '../../../library/electrical/footprints/Capacitor_THT.json';
import inductorSmd from '../../../library/electrical/footprints/Inductor_SMD.json';
import inductorTht from '../../../library/electrical/footprints/Inductor_THT.json';
import resistorSmd from '../../../library/electrical/footprints/Resistor_SMD.json';
import resistorTht from '../../../library/electrical/footprints/Resistor_THT.json';
import passives from '../../../library/electrical/library.json';
import ball from '../../../library/mechanical/bearings/ball.json';
import bearings from '../../../library/mechanical/bearings/library.json';
import linear from '../../../library/mechanical/bearings/linear.json';
import plain from '../../../library/mechanical/bearings/plain.json';
import roller from '../../../library/mechanical/bearings/roller.json';
import thrust from '../../../library/mechanical/bearings/thrust.json';
import fasteners from '../../../library/mechanical/fasteners/library.json';
import locknuts from '../../../library/mechanical/fasteners/locknuts.json';
import nuts from '../../../library/mechanical/fasteners/nuts.json';
import pins from '../../../library/mechanical/fasteners/pins.json';
import rings from '../../../library/mechanical/fasteners/rings.json';
import screws from '../../../library/mechanical/fasteners/screws.json';
import setscrews from '../../../library/mechanical/fasteners/setscrews.json';
import washersSmall from '../../../library/mechanical/fasteners/washers-small.json';
import washers from '../../../library/mechanical/fasteners/washers.json';
import { assemblePackage } from './assemble';
import { packageManifest, setBuiltinLibraries } from './packages';

/**
 * The libraries that ship with the app (brief 148): the packages of the `library/` folder, put
 * together from their own manifests exactly as a package fetched from an address is — so the
 * folder can be published as it stands. A file a manifest names has to be imported here: the
 * app is built with its libraries inside.
 */
export const BUILTIN_FILES: Record<string, Record<string, unknown>> = {
  'electrical/library.json': {
    'families/resistors.json': resistors,
    'families/capacitors.json': capacitors,
    'families/inductors.json': inductors,
    'footprints/Resistor_SMD.json': resistorSmd,
    'footprints/Resistor_THT.json': resistorTht,
    'footprints/Capacitor_SMD.json': capacitorSmd,
    'footprints/Capacitor_Tantalum_SMD.json': capacitorTantalum,
    'footprints/Capacitor_THT.json': capacitorTht,
    'footprints/Inductor_SMD.json': inductorSmd,
    'footprints/Inductor_THT.json': inductorTht,
  },
  'mechanical/bearings/library.json': { 'ball.json': ball, 'roller.json': roller, 'thrust.json': thrust, 'linear.json': linear, 'plain.json': plain },
  'mechanical/fasteners/library.json': { 'screws.json': screws, 'setscrews.json': setscrews, 'nuts.json': nuts, 'locknuts.json': locknuts, 'washers.json': washers, 'washers-small.json': washersSmall, 'rings.json': rings, 'pins.json': pins },
};

/** The manifests of the built-in packages, by their path in `library/` — as `library/index.json` lists them. */
export const BUILTIN_MANIFESTS: Record<string, unknown> = { 'electrical/library.json': passives, 'mechanical/bearings/library.json': bearings, 'mechanical/fasteners/library.json': fasteners };

setBuiltinLibraries(
  Object.entries(BUILTIN_MANIFESTS).map(([path, manifest]) =>
    assemblePackage(packageManifest(manifest), (file) => {
      const content = BUILTIN_FILES[path][file];
      if (content === undefined) throw new Error(`it is named by the manifest but not built into the app (src/core/library/builtin.ts).`);
      return content;
    }),
  ),
);
