export type Replicad = typeof import('replicad');

let ready: Promise<Replicad> | null = null;

/**
 * Loads Open CASCADE (compiled to WebAssembly) once for this thread and hands back the
 * replicad API on top of it. Everything else in this folder goes through here.
 */
export function loadOcct(): Promise<Replicad> {
  ready ??= (async () => {
    const [{ default: init }, replicad] = await Promise.all([import('replicad-opencascadejs'), import('replicad')]);
    // OCCT narrates every STEP read and write on stdout; nobody reads that.
    const oc = await init({ print: () => undefined, printErr: () => undefined });
    replicad.setOC(oc as never);
    return replicad;
  })();
  return ready;
}
