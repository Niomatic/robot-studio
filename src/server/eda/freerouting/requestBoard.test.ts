import { expect, it } from 'vitest';
import { routeRequest } from '@core/boardCircuit';
import { electricalFixture, fixtureLookup } from '../../kicad/fixture';
import { requestBoard } from './requestBoard';

it('reuses identical native class definitions for more assigned nets than the class-count limit', async () => {
  const project=electricalFixture(),request=routeRequest(project,fixtureLookup(project));
  request.width=300;request.height=50;
  request.parts=[{id:'HEADER',courtyard:[[5,5],[275,5],[275,35],[5,35]],pads:Array.from({length:258},(_,index)=>({pin:'P'+index,x:10+Math.floor(index/2)*2,y:index%2?25:15,size:[.8,.8],drill:.4,shape:'circle',rotation:0}))}];
  request.nets=Array.from({length:129},(_,index)=>({name:'NET'+index,width:.4,minWidth:.2,maxWidth:.6,clearance:.3,viaDrill:.4,viaDiameter:.8,nodes:['HEADER.P'+(index*2),'HEADER.P'+(index*2+1)]}));
  const native=await requestBoard(request),settings=JSON.parse(native.project).net_settings;
  expect(settings.classes.filter((item:{name:string})=>item.name.startsWith('Routing class '))).toHaveLength(1);
  expect(Object.keys(settings.netclass_assignments)).toHaveLength(129);
},30000);
