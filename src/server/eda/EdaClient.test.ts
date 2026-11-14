import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { routeRequest } from '@core/boardCircuit';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { WorkerEda } from './EdaClient';

it('forwards the immutable routing request and managed tool location across the real worker boundary', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-eda-worker-'));
  try {
    const file = join(folder, 'echo-worker.cjs');
    writeFileSync(file, `const {parentPort}=require('node:worker_threads');parentPort.once('message',({id,method,args})=>{parentPort.postMessage({id,ok:true,result:{method,args}});parentPort.close();});`);
    const project = electricalFixture(), request = routeRequest(project, fixtureLookup(project));
    const options = { toolsDir: join(folder, 'managed tools with spaces') };
    const result = await new WorkerEda(file).route(request, options);
    expect(result).toEqual({ method: 'route', args: [request, options] });
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
