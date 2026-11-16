import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {normalizePcbNetClasses} from '@core/pcbNetClasses';
import {localEda} from '../eda/Eda';
import {electricalFixture} from '../kicad/fixture';
import {ProjectStore} from '../store';
import {PnsRoutingService} from './PnsRoutingService';

it('uses real class preferred width, permits a smaller legal width, checks the native result and commits one Undo',async context=>{
  const store=new ProjectStore(mkdtempSync(join(tmpdir(),'robot-pns-class-')));store.project=electricalFixture();store.project.pcb.traces=[];
  const netId=store.project.nets[0].id;
  store.project.pcb.netClasses=normalizePcbNetClasses({classes:[{id:'signal',name:'Signal width range',trackWidth:.4,minWidth:.2,maxWidth:.6,clearance:.2,viaDrill:.3,viaDiameter:.7}],assignments:[{netId,classId:'signal'}]});
  const service=new PnsRoutingService(store,localEda);
  try {
    const status=await service.status();if(!status.available){context.skip();return;}expect(status.netClasses).toBe(true);
    const before=structuredClone(store.project),revision=store.rev;
    const session=await service.begin({boardId:'PCB1',netId,at:[20,20],layer:'top',anchorId:store.project.parts[0].id+'.SIG'});
    const preferred=await service.operation(session.sessionId,'move',{at:[30,20]});expect(preferred.candidate.heads?.[0].width).toBe(.4);
    await expect(service.operation(session.sessionId,'configure',{width:.7})).rejects.toThrow(/maximum/);
    await service.operation(session.sessionId,'configure',{width:.3});
    await service.operation(session.sessionId,'move',{at:[40,20],anchorId:store.project.parts[1].id+'.SIG'});
    const result=await service.finish(session.sessionId,'test');expect(result.problems).toEqual([]);expect(result.ok).toBe(true);
    expect(store.project.pcb.traces.every(trace=>trace.width===.3)).toBe(true);expect(store.rev).toBe(revision+1);
    expect(store.undo('test')).toBe(true);expect(store.project).toEqual(before);
  }finally{service.close();store.flush();}
},60000);
