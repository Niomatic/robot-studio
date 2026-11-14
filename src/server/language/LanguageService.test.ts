import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ProjectStore } from '../store';
import { LanguageService } from './LanguageService';
import { locateClangd } from './ClangdLocator';
import { LanguageWorkspace } from './LanguageWorkspace';

const available = (await locateClangd()).available;
const main = '#include "robot.h"\nvoid setup() {}\nvoid loop() { Robot r; r. }\n';
let store: ProjectStore;
let language: LanguageService;
let controller: string;

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-language-service-'));
  store = new ProjectStore(dir);
  controller = String(store.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano' }, 'test').id);
  store.dispatch({ type: 'firmware.write', partId: controller, path: 'main.ino', content: main }, 'test');
  store.dispatch({ type: 'firmware.write', partId: controller, path: 'robot.h', content: 'struct Robot { int walkingSpeed; };\n' }, 'test');
  language = new LanguageService(store, dir);
});

afterAll(() => { language?.close(); store?.flush(); });

describe('code intelligence service', () => {
  it('validates targets and coordinates without storing source overlays', async () => {
    await expect(language.query({ partId: 'missing', path: 'main.ino', kind: 'hover', line: 1, column: 1 })).rejects.toThrow('does not exist');
    await expect(language.query({ partId: controller, path: 'main.ino', kind: 'hover', line: 0, column: 1 })).rejects.toThrow('positive');
  });

  it.skipIf(!available)('completes a header symbol, maps its definition and follows source edits', async () => {
    const revision = store.rev;
    const line = main.split('\n')[2];
    const response = await language.query({ partId: controller, path: 'main.ino', kind: 'completion', line: 3, column: line.indexOf('r.') + 3 });
    const completion = response.result as { items?: { label: string }[] } | { label: string }[];
    const items = Array.isArray(completion) ? completion : completion?.items ?? [];
    expect(items.some((item) => item.label.includes('walkingSpeed')), JSON.stringify(response)).toBe(true);
    expect(response.stale).toBe(false);
    expect(store.rev).toBe(revision);
    const overlay = '#include "robot.h"\nvoid setup() {}\nvoid loop() { Robot r; r.walkingSpeed = 1; }\n';
    const found = await language.query({ partId: controller, path: 'main.ino', kind: 'definition', line: 3, column: overlay.split('\n')[2].indexOf('walkingSpeed') + 3, text: overlay });
    expect(found.result).toContainEqual(expect.objectContaining({ path: 'robot.h', line: 1 }));
    expect(store.project.firmware.find((f) => f.partId === controller && f.path === 'main.ino')!.content).toBe(main);
    const auxiliary = '#include "robot.h"\nint speed() { Robot r; r. }\n';
    store.dispatch({ type: 'firmware.write', partId: controller, path: 'drive.cpp', content: auxiliary }, 'test');
    const auxiliaryQuery = () => language.query({ partId: controller, path: 'drive.cpp', kind: 'completion', line: 2, column: auxiliary.split('\n')[1].indexOf('r.') + 3 });
    const auxiliaryInitial = await auxiliaryQuery();
    expect(JSON.stringify(auxiliaryInitial.result)).toContain('walkingSpeed');
    let previousMember = 'walkingSpeed';
    // Equal-length, rapid header edits must invalidate the preamble without sleeps or opening the header.
    for (const member of ['turningSpeed', 'walkingSpeed', 'turningSpeed', 'walkingSpeed', 'turningSpeed']) {
      store.dispatch({ type: 'firmware.write', partId: controller, path: 'robot.h', content: `struct Robot { int ${member}; };\n` }, 'test');
      const changed = await language.query({ partId: controller, path: 'main.ino', kind: 'completion', line: 3, column: line.indexOf('r.') + 3 });
      const changedItems = (changed.result as { items?: { label: string }[] }).items ?? changed.result as { label: string }[];
      expect(changedItems.some((item) => item.label.includes(member)), JSON.stringify(changed)).toBe(true);
      expect(changedItems.some((item) => item.label.includes(previousMember)), JSON.stringify(changed)).toBe(false);
      const auxiliaryChanged = await auxiliaryQuery();
      const auxiliaryItems = (auxiliaryChanged.result as { items?: { label: string }[] }).items ?? auxiliaryChanged.result as { label: string }[];
      expect(auxiliaryItems.some((item) => item.label.includes(member)), JSON.stringify(auxiliaryChanged)).toBe(true);
      expect(auxiliaryItems.some((item) => item.label.includes(previousMember)), JSON.stringify(auxiliaryChanged)).toBe(false);
      previousMember = member;
    }
  }, 60_000);

  it.skipIf(!available)('reopens the controller workspace after its main .ino is renamed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-language-rename-'));
    const renamedStore = new ProjectStore(dir);
    const partId = String(renamedStore.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano' }, 'test').id);
    renamedStore.dispatch({ type: 'firmware.write', partId, path: 'main.ino', content: main }, 'test');
    renamedStore.dispatch({ type: 'firmware.write', partId, path: 'robot.h', content: 'struct Robot { int renameSafeSpeed; };\n' }, 'test');
    const renamedLanguage = new LanguageService(renamedStore, dir);
    const line = main.split('\n')[2];
    const query = (path: string) => renamedLanguage.query({ partId, path, kind: 'completion', line: 3, column: line.indexOf('r.') + 3 });
    const labels = (reply: Awaited<ReturnType<typeof query>>) => {
      const result = reply.result as { items?: { label: string }[] } | { label: string }[];
      return (Array.isArray(result) ? result : result.items ?? []).map((item) => item.label);
    };
    try {
      expect(labels(await query('main.ino')).some((label) => label.includes('renameSafeSpeed'))).toBe(true);
      renamedStore.dispatch({ type: 'firmware.write', partId, path: 'controller.ino', content: main }, 'test');
      renamedStore.dispatch({ type: 'firmware.remove', partId, path: 'main.ino' }, 'test');
      const response = await query('controller.ino');
      expect(response).toMatchObject({ stale: false, path: 'controller.ino' });
      expect(labels(response).some((label) => label.includes('renameSafeSpeed'))).toBe(true);
      const overlay = '#include "robot.h"\nvoid setup() {}\nvoid loop() { Robot r; r.renameSafeSpeed = 1; }\n';
      const definition = await renamedLanguage.query({ partId, path: 'controller.ino', kind: 'definition', line: 3, column: overlay.split('\n')[2].indexOf('renameSafeSpeed') + 3, text: overlay });
      expect(definition.result).toContainEqual(expect.objectContaining({ path: 'robot.h', line: 1 }));
      await expect(query('main.ino')).rejects.toThrow('source workspace');
    } finally { renamedLanguage.close(); renamedStore.flush(); }
  }, 60_000);

  it.skipIf(!available)('uses regenerated compiler flags without changing source text', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-language-flags-'));
    const contextStore = new ProjectStore(dir);
    const partId = String(contextStore.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano' }, 'test').id);
    contextStore.dispatch({ type: 'firmware.write', partId, path: 'main.ino', content: main }, 'test');
    contextStore.dispatch({ type: 'firmware.write', partId, path: 'robot.h', content: '#if ROBOT_CONTEXT == 1\nstruct Robot { int firstContextSpeed; };\n#else\nstruct Robot { int otherContextSpeed; };\n#endif\n' }, 'test');
    const contextLanguage = new LanguageService(contextStore, dir);
    const prepare = LanguageWorkspace.prototype.prepare;
    let context = 1;
    // Emulate trusted toolchain flag regeneration while still querying a real clangd process.
    const patched = vi.spyOn(LanguageWorkspace.prototype, 'prepare').mockImplementation(async function (this: LanguageWorkspace, ...args) {
      const prepared = await prepare.apply(this, args);
      const database = join(prepared.root, 'compile_commands.json');
      const commands = JSON.parse(readFileSync(database, 'utf8')) as { directory: string; arguments: string[] }[];
      for (const command of commands) command.arguments.splice(1, 0, `-DROBOT_CONTEXT=${context}`);
      writeFileSync(database, JSON.stringify(commands));
      const contextIdentity = createHash('sha256').update(JSON.stringify(commands.map((entry) => [entry.directory, entry.arguments]))).digest('hex');
      return { ...prepared, contextIdentity };
    });
    const query = () => contextLanguage.query({ partId, path: 'main.ino', kind: 'completion', line: 3, column: main.split('\n')[2].indexOf('r.') + 3 });
    const labels = (response: Awaited<ReturnType<typeof query>>) => {
      const result = response.result as { items?: { label: string }[] } | { label: string }[];
      return (Array.isArray(result) ? result : result.items ?? []).map((item) => item.label);
    };
    try {
      const revision = contextStore.rev;
      expect(labels(await query()).some((label) => label.includes('firstContextSpeed'))).toBe(true);
      context = 2;
      const changed = labels(await query());
      expect(changed.some((label) => label.includes('otherContextSpeed'))).toBe(true);
      expect(changed.some((label) => label.includes('firstContextSpeed'))).toBe(false);
      expect(contextStore.rev).toBe(revision);
    } finally { patched.mockRestore(); contextLanguage.close(); contextStore.flush(); }
  }, 60_000);
});
