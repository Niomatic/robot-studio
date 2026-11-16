import { normalizeModule } from '../project';
import type { ModuleDef } from '../types';
import { bearingParts } from './bearings';
import { FAMILIES } from './electrical';
import { fastenerParts } from './fasteners';
import type { LibraryPackage } from './packages';
import { standardModule, standardPart } from './standard';

/**
 * A library package checked for what it makes (brief 148): every part of it goes through the
 * gate every module from outside goes through. It reads the parts as the app would use them,
 * so the package has to be in effect while it is checked (the server puts it there, and takes
 * it out again when this throws).
 */
export function checkLibrary(pkg: LibraryPackage): { bearings: number; fasteners: number; packages: number; modules: ModuleDef[] } {
  const gate = (def: ModuleDef) => normalizeModule(JSON.parse(JSON.stringify(def)), 'library');
  const fail = (what: string, e: unknown): never => {
    throw new Error(`Library ${pkg.id}: ${what} is not a part this Robot Studio can use — ${(e as Error).message}`);
  };

  let bearings = 0;
  for (const part of bearingParts()) {
    if (!pkg.bearings?.includes(part.series)) continue;
    try {
      gate(part.def);
    } catch (e) {
      fail(`bearing ${part.designation}`, e);
    }
    bearings++;
  }
  if (pkg.bearings?.length && !bearings) throw new Error(`Library ${pkg.id}: every bearing in it is already in the libraries you have.`);

  let fasteners = 0;
  for (const part of fastenerParts()) {
    if (!pkg.fasteners?.families.includes(part.family)) continue;
    try {
      gate(part.def);
    } catch (e) {
      fail(`fastener ${part.designation}`, e);
    }
    fasteners++;
  }
  if (pkg.fasteners?.families.length && !fasteners) throw new Error(`Library ${pkg.id}: every fastener in it is already in the libraries you have.`);

  let packages = 0;
  for (const family of pkg.electrical?.families ?? []) {
    const live = FAMILIES.find((item) => item.family === family.family);
    for (const technology of family.technologies) {
      for (const item of technology.packages) {
        // A package whose id was taken by a library that came first is not in effect.
        if (!live?.technologies.some((kind) => kind.packages.includes(item))) continue;
        const dielectric = technology.dielectrics?.[0];
        const voltage = (dielectric?.voltages ?? technology.voltages)?.[0];
        // A power of ten is in every E-series: the first one of the range that the library makes.
        let made: ModuleDef | undefined, why: unknown = new Error('no value of its range can be made');
        for (let exponent = Math.ceil(Math.log10(technology.values.min) - 1e-9); 10 ** exponent <= technology.values.max * (1 + 1e-9) && !made; exponent++) {
          try {
            made = standardModule(standardPart({ family: family.family, package: item.id, value: 10 ** exponent, ...(voltage !== undefined ? { voltage } : {}), ...(dielectric ? { dielectric: dielectric.id } : {}) }).id);
            if (made) gate(made);
          } catch (e) {
            made = undefined;
            why = e;
          }
        }
        if (!made) fail(`${family.family} package ${item.id}`, why);
        packages++;
      }
    }
  }
  if (pkg.electrical?.families.length && !packages) throw new Error(`Library ${pkg.id}: every package in it is already in the libraries you have.`);

  const modules = (pkg.modules ?? []).map((def) => {
    try {
      return normalizeModule(def, 'library');
    } catch (e) {
      return fail(`part "${(def as { id?: string })?.id}"`, e);
    }
  });
  if (!bearings && !fasteners && !packages && !modules.length) throw new Error(`Library ${pkg.id} holds nothing this Robot Studio can use.`);
  return { bearings, fasteners, packages, modules };
}

/**
 * The address of a source's index, from what a person pastes: an https address of an index.json,
 * of the folder it is in, or of a GitHub repository (its page, or a folder of it) — which is
 * read from raw.githubusercontent.com. Plain http only for this computer.
 */
export function sourceAddress(text: string): string {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    throw new Error('That is not an address. A library source is an https address, such as https://example.org/robot-studio/index.json.');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('A library source has to be an https address.');
  if (url.username || url.password) throw new Error('An address with a name or a password in it is not taken: a source is public.');
  url.hash = '';
  if (url.hostname === 'github.com') {
    // github.com/owner/repo[/tree/<branch>/<folder…>] → the same folder on raw.githubusercontent.com.
    const [owner, repo, kind, branch, ...folder] = url.pathname.split('/').filter(Boolean);
    if (!owner || !repo) throw new Error('A GitHub address needs the owner and the repository: https://github.com/owner/repository.');
    if (kind && kind !== 'tree' && kind !== 'blob') throw new Error('Of a GitHub repository, give its page or a folder of it.');
    url = new URL(`https://raw.githubusercontent.com/${owner}/${repo.replace(/\.git$/, '')}/${branch ?? 'HEAD'}/${folder.join('/')}`);
  }
  if (!url.pathname.endsWith('.json')) url.pathname = `${url.pathname.replace(/\/+$/, '')}/index.json`;
  return url.toString();
}
