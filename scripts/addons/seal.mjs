// Seals the add-ons of addons/: writes into each manifest the size and SHA-256 of every file it lists, and writes
// addons/index.json from the manifests — so that the folder can be published as it stands. Run it after changing
// an add-on's code or manifest: npm run addons. The tests fail while the folder is not sealed.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'addons');
const entries = [];
for (const folder of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
  const path = join(root, folder, 'addon.json');
  if (!existsSync(path)) continue;
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.files = manifest.files.map((file) => {
    // Byte for byte: .gitattributes keeps addons/ as it is written, in every checkout.
    const bytes = readFileSync(join(root, folder, ...file.path.split('/')));
    return { path: file.path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  });
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
  entries.push({
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description,
    manifest: `${folder}/addon.json`,
    bytes: manifest.files.reduce((sum, file) => sum + file.bytes, 0),
    provides: {
      ...(manifest.provides.printerLinks ? { printerLinks: manifest.provides.printerLinks.map((link) => ({ kind: link.kind, label: link.label, ...(link.finds ? { finds: true } : {}) })) } : {}),
      ...(manifest.provides.slicers ? { slicers: manifest.provides.slicers.map((slicer) => ({ id: slicer.id, name: slicer.name })) } : {}),
      ...(manifest.provides.trainers ? { trainers: manifest.provides.trainers.map((trainer) => ({ id: trainer.id, name: trainer.name })) } : {}),
    },
  });
  console.log(`sealed ${manifest.id} ${manifest.version}`);
}
writeFileSync(join(root, 'index.json'), `${JSON.stringify({ format: 'robot-studio-addons', formatVersion: 1, name: 'Robot Studio add-ons', addons: entries }, null, 2)}\n`);
