import {expect,it} from 'vitest';
import {normalizePcbNetClasses} from '@core/pcbNetClasses';
import {electricalFixture} from './fixture';
import {configureNativeNetClasses,nativeNetClassRules,type NativeNetSettings} from './netClassRules';

it('keeps explicit literal assignments and avoids colliding with generated routing class names',()=>{
  const project=electricalFixture(),net=project.nets[0];net.name="REAL*?'signal";
  project.nets.push({id:'OTHER',name:'OTHER',nodes:[]});
  project.pcb.netClasses=normalizePcbNetClasses({classes:[{id:'saved',name:'Trace Width 0.5 mm',trackWidth:.4,minWidth:.2,maxWidth:.6,clearance:.3}],assignments:[{netId:net.id,classId:'saved'}]});
  const settings:NativeNetSettings={classes:[{name:'Default',track_width:.25},{name:'Trace Width 0.5 mm',track_width:.5}],netclass_patterns:[{pattern:'*',netclass:'Default'}]};
  configureNativeNetClasses(settings,project.pcb,project.nets,[{type:'source_net',name:net.name,trace_width:.4},{type:'source_net',name:'OTHER',trace_width:.5}]);
  expect(settings.netclass_patterns).toEqual([]);expect(settings.netclass_assignments?.[net.name]).toEqual(['Trace Width 0.5 mm']);
  const unassigned=settings.netclass_assignments?.OTHER[0];expect(unassigned).not.toBe('Trace Width 0.5 mm');
  expect(settings.classes.find(item=>item.name===unassigned)?.track_width).toBe(.5);
  expect(nativeNetClassRules(project.pcb,project.nets)).toContain('track_width (min 0.2mm) (opt 0.4mm) (max 0.6mm)');
  net.name='UNSUPPORTED\\';expect(()=>nativeNetClassRules(project.pcb,project.nets)).toThrow(/unambiguous literal/);
});
