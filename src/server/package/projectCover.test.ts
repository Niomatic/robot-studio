import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { MANIFEST_NAME } from '@core/package';
import { ProjectStore } from '../store';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=', 'base64');
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const coverPng = `data:image/png;base64,${png.toString('base64')}`;
const coverWebp = `data:image/webp;base64,${webp.toString('base64')}`;

it('stores the image as a portable project file and restores it with Project Undo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-cover-'));
  try {
    const store = new ProjectStore(join(dir, 'original'));
    store.newProject('Cover test', 'test');
    const coverPath = join(store.folderPath, 'assets', 'cover.png');
    const webpPath = join(store.folderPath, 'assets', 'cover.webp');
    const setCover = (imageDataUrl: string | null) => store.dispatch({ type: 'project.cover.set', imageDataUrl }, 'test');
    expect(setCover(coverPng)).toEqual({ hasCustomCover: true });
    store.flush();
    expect(readFileSync(coverPath)).toEqual(png);
    expect(readFileSync(join(store.folderPath, MANIFEST_NAME), 'utf8')).not.toContain('base64');
    expect(store.listing().files).toContainEqual(expect.objectContaining({ path: 'assets/cover.png', kind: 'project-cover', holds: 'image', bytes: png.length }));
    expect(new ProjectStore(store.dataDir).project.coverImageDataUrl).toBe(coverPng);

    setCover(coverWebp);
    store.flush();
    expect(existsSync(coverPath)).toBe(false);
    expect(readFileSync(webpPath)).toEqual(webp);
    const archive = store.exportArchive(join(dir, 'cover.robotstudio')).path;
    const imported = new ProjectStore(join(dir, 'imported'));
    imported.openFile(archive, 'test');
    expect(imported.project.coverImageDataUrl).toBe(coverWebp);
    expect(readFileSync(join(imported.folderPath, 'assets', 'cover.webp'))).toEqual(webp);

    expect(() => setCover('https://example.invalid/remote.png')).toThrow(/PNG, JPEG or WebP/);
    expect(store.project.coverImageDataUrl).toBe(coverWebp);
    expect(setCover(null)).toEqual({ hasCustomCover: false });
    store.flush();
    expect(existsSync(webpPath)).toBe(false);
    expect(store.undo('test', 'project')).toBe(true);
    store.flush();
    expect(readFileSync(webpPath)).toEqual(webp);
    expect(store.project.coverImageDataUrl).toBe(coverWebp);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
