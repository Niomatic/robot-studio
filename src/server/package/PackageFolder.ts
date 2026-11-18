import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { MANIFEST_NAME, OLD_MANIFEST_NAME, checkPath, readManifest, toJson, unpackProject, type Manifest, type Package, type Unpacked } from '@core/package';

const ASSETS = 'assets/models';

/**
 * A project package on disk (docs/project-format.md): reads the folder into a project,
 * and writes a project back as the files that changed. It touches only what the manifest
 * lists — a file somebody else put into the folder is left alone.
 */
export class PackageFolder {
  /** Every text file as it is on disk — read or written here last — by path; the manifest among them. */
  private onDisk = new Map<string, string>();
  /** The same for the binary files the project holds (its pictures). */
  private bytesOnDisk = new Map<string, Uint8Array>();

  constructor(readonly dir: string) {}

  /** Where the manifest goes: the project's file, by which the project is named. */
  get manifestPath(): string {
    return join(this.dir, MANIFEST_NAME);
  }

  /** The name of the manifest the folder has now: its own, or the one packages had before; null when it has none. */
  private get manifestName(): string | null {
    return [MANIFEST_NAME, OLD_MANIFEST_NAME].find((name) => existsSync(join(this.dir, name))) ?? null;
  }

  get exists(): boolean {
    return this.manifestName !== null;
  }

  /** The folder's manifest has the name packages had before: the next save gives it the new one. */
  get oldManifest(): boolean {
    return this.manifestName === OLD_MANIFEST_NAME;
  }

  private text(path: string): string {
    const file = join(this.dir, path);
    if (!existsSync(file)) throw new Error(`The project is incomplete: ${MANIFEST_NAME} lists "${path}", which is not in ${this.dir}.`);
    const text = readFileSync(file, 'utf8');
    this.onDisk.set(path, text);
    return text;
  }

  private bytes(path: string): Uint8Array {
    const file = join(this.dir, path);
    if (!existsSync(file)) throw new Error(`The project is incomplete: ${MANIFEST_NAME} lists "${path}", which is not in ${this.dir}.`);
    const bytes = new Uint8Array(readFileSync(file));
    this.bytesOnDisk.set(path, bytes);
    return bytes;
  }

  /** The manifest alone: enough to say what a package is without loading it. */
  manifest(): Manifest {
    const name = this.manifestName;
    if (!name) throw new Error(`There is no ${MANIFEST_NAME} in ${this.dir}: not a Robot Studio project.`);
    return readManifest(readFileSync(join(this.dir, name), 'utf8'));
  }

  /** The project this folder holds, still to be validated; `missing` names the assets that are listed but not there. */
  read(): Unpacked & { missing: string[] } {
    this.onDisk.clear();
    this.bytesOnDisk.clear();
    const name = this.manifestName;
    if (!name) throw new Error(`There is no ${MANIFEST_NAME} in ${this.dir}: not a Robot Studio project.`);
    // A manifest read under its old name is a file this folder no longer needs: once the new one is written, write() takes it away.
    const unpacked = unpackProject(readManifest(this.text(name)), (path) => this.text(path), (path) => this.bytes(path));
    return { ...unpacked, missing: unpacked.assets.filter((path) => !existsSync(join(this.dir, path))) };
  }

  /**
   * Writes the package: each changed file whole (a temporary file, then a rename), the
   * manifest last, and then removes the files it wrote before that the project no
   * longer has (its texts and pictures; never an imported model). `asset` supplies an asset the folder does not have yet.
   */
  write(pkg: Package, asset: (name: string) => Uint8Array | null): void {
    const texts: Record<string, string> = { ...pkg.texts, [MANIFEST_NAME]: toJson(pkg.manifest) };
    // Pictures first: the manifest, written last, may name them.
    for (const [path, bytes] of Object.entries(pkg.binaries)) {
      const was = this.bytesOnDisk.get(path);
      if (was && Buffer.from(was).equals(Buffer.from(bytes))) continue;
      const file = join(this.dir, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.tmp`, bytes);
      renameSync(`${file}.tmp`, file);
      this.bytesOnDisk.set(path, bytes);
    }
    for (const [path, text] of Object.entries(texts)) {
      if (this.onDisk.get(path) === text) continue;
      const file = join(this.dir, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.tmp`, text, 'utf8');
      renameSync(`${file}.tmp`, file);
      this.onDisk.set(path, text);
    }
    for (const entry of pkg.manifest.files) {
      if (entry.holds !== 'asset' || existsSync(join(this.dir, entry.path))) continue;
      const bytes = asset(basename(entry.path));
      if (bytes) this.putAsset(basename(entry.path), bytes);
    }
    for (const path of [...this.onDisk.keys(), ...this.bytesOnDisk.keys()]) {
      if (path in texts || path in pkg.binaries) continue;
      rmSync(join(this.dir, path), { force: true });
      this.onDisk.delete(path);
      this.bytesOnDisk.delete(path);
      // A folder this left empty goes too, up to the project folder itself.
      for (let dir = dirname(join(this.dir, path)); dir.length > this.dir.length && existsSync(dir) && !readdirSync(dir).length; dir = dirname(dir)) rmdirSync(dir);
    }
  }

  /** Where an imported model of this project is, by the name its features use; null when it is not here. */
  assetPath(name: string): string | null {
    const file = join(this.dir, ASSETS, basename(name));
    return existsSync(file) ? file : null;
  }

  putAsset(name: string, bytes: Uint8Array): void {
    mkdirSync(join(this.dir, ASSETS), { recursive: true });
    writeFileSync(join(this.dir, ASSETS, basename(name)), bytes);
  }

  /** Where a file of the package is on disk, by its path in the manifest. A file of an extension is read from there: a save never rewrites it. */
  filePath(path: string): string {
    return join(this.dir, checkPath(path));
  }

  /** Puts a file the project brings with it — a file of an extension — into the folder, whole. */
  putFile(path: string, bytes: Uint8Array): void {
    const file = this.filePath(path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, bytes);
    renameSync(`${file}.tmp`, file);
  }
}
