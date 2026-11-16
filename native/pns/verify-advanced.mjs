import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const flag = process.argv.indexOf('--executable');
const executable = flag < 0 ? resolve(root, '.tools/kicad-pns/robot-pns.exe') : resolve(process.argv[flag + 1]);
const evidence = resolve(root, '.tools/pns-spike/advanced-proof'); mkdirSync(evidence, { recursive: true });
const nm = (value) => Math.round(value * 1e6), at = (x, y) => [nm(x), nm(y)];
const op = (method, params = {}) => ({ method, params });
const pad = (key, netId, x, y) => ({ id: 'pad:' + key, key, netId, atNm: at(x,y), sizeNm: at(.7,.7), drillNm: nm(.3), shape:'circle', rotation:0 });
const pair = { positiveNetId:'P', negativeNetId:'N', gapNm:nm(.75), viaGapNm:nm(.75) };
const tuning = { targetNm:nm(80), toleranceNm:nm(.1), spacingNm:nm(1), minAmplitudeNm:nm(.5), maxAmplitudeNm:nm(3) };
function fixture(copper=false) { return { sizeNm:at(100,50), layers:['top','bottom'], layerZNm:[0,nm(1.6)], nets:[{id:'P',name:'Positive signal',minWidthNm:nm(.25)},{id:'N',name:'Companion signal',minWidthNm:nm(.25)}], pads:[pad('P1','P',5,10),pad('N1','N',5,11),pad('P2','P',75,10),pad('N2','N',75,11)], holes:[], traces:copper ? [{id:'PSEG:0',sourceId:'PSEG:0',netId:'P',layer:'top',widthNm:nm(.25),pointsNm:[at(5,10),at(75,10)]},{id:'NSEG:0',sourceId:'NSEG:0',netId:'N',layer:'top',widthNm:nm(.25),pointsNm:[at(5,11),at(75,11)]}] : [], vias:[], rules:{clearanceNm:nm(.2),edgeClearanceNm:nm(.5),viaDrillNm:nm(.4),viaDiameterNm:nm(.8)} }; }
function run(name, requests, rejection = false) {
  const inputs = [op('hello'),...requests].map((request,id)=>({id:id+1,...request}));
  const child = spawnSync(executable,[],{input:inputs.map(JSON.stringify).join('\n')+'\n',encoding:'utf8',timeout:20000,maxBuffer:32e6,windowsHide:true,env:{...process.env,PATH:resolve(root,'.tools/kicad-pns-build/deps/wx-3.3.3/lib/vc14x_x64_dll')+';'+process.env.PATH}});
  const replies=child.stdout.trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
  writeFileSync(resolve(evidence,name+'.json'),JSON.stringify({requests:inputs,replies,exitCode:child.status,stderr:child.stderr},null,2));
  assert.equal(child.status,0, name+': process failed'); assert.equal(replies.length,inputs.length);
  for(const reply of replies) if(!rejection) assert.equal(reply.ok,true,name+': '+reply.error);
  console.log('PASS',name); return replies.map(reply=>reply.ok?reply.result.state:{error:reply.error});
}
const routeStart = op('start',{mode:'differential',netId:'P',anchorId:'pad:P1',atNm:at(5,10),layer:'top',widthNm:nm(.25),behavior:'shove',angle:'45',pair});
const endMove = op('move',{atNm:at(75,10),anchorId:'pad:P2'}), endFix=op('fix',{atNm:at(75,10),anchorId:'pad:P2',finish:true});
const routed=run('differential-native-route',[op('init',{snapshot:fixture()}),routeStart,endMove,op('checkpoint'),endFix]).at(-1);
assert.equal(routed.status,'idle'); assert(routed.traces.some(trace=>trace.netId==='P')); assert(routed.traces.some(trace=>trace.netId==='N'));
assert.deepEqual(routed.connections,[{netId:'P',fromPadId:'pad:P1',toPadId:'pad:P2'},{netId:'N',fromPadId:'pad:N1',toPadId:'pad:N2'}]);
const opposite=run('differential-negative-endpoint',[op('init',{snapshot:fixture()}),routeStart,op('move',{atNm:at(75,11),anchorId:'pad:N2'}),op('fix',{atNm:at(75,11),anchorId:'pad:N2',finish:true})]).at(-1);
assert.equal(opposite.status,'idle'); assert.equal(opposite.traces.length,2);
assert.deepEqual(opposite.connections,routed.connections);
const back=run('differential-corner-back-replay',[op('init',{snapshot:fixture()}),routeStart,op('move',{atNm:at(30,20)}),op('fix',{atNm:at(30,20),finish:false}),op('back'),endMove,op('checkpoint'),endFix,op('restore'),endFix]);
assert.equal(back.at(-1).status,'idle'); assert.equal(back.at(-1).traces.length,2);
const stacked=fixture(); stacked.layers=['top','inner1','inner2','bottom']; stacked.layerZNm=[0,nm(.54),nm(1.06),nm(1.6)];
const vias=run('differential-paired-vias',[op('init',{snapshot:stacked}),routeStart,op('move',{atNm:at(30,10)}),op('via',{layer:'inner2'}),endMove,endFix]).at(-1);
assert.equal(vias.status,'idle'); assert.equal(vias.vias.length,2); assert(vias.traces.some(trace=>trace.layer==='inner2'));
const viaBack=run('differential-fixed-corner-via-back-repeat',[op('init',{snapshot:stacked}),routeStart,op('move',{atNm:at(30,10)}),op('fix',{atNm:at(30,10),finish:false}),op('via',{layer:'inner2'}),op('back'),op('move',{atNm:at(30,10)}),op('via',{layer:'inner2'}),endMove,endFix]).at(-1);
assert.equal(viaBack.status,'idle'); assert.equal(viaBack.vias.length,2); assert(viaBack.traces.some(trace=>trace.layer==='top'));
const restoredLayer=run('differential-back-authoritative-layer',[op('init',{snapshot:stacked}),routeStart,op('move',{atNm:at(30,10)}),op('fix',{atNm:at(30,10),finish:false}),op('via',{layer:'inner2'}),op('back')]).at(-1);
assert.equal(restoredLayer.vias.length,0); assert.equal(restoredLayer.heads.length,0); assert.equal(restoredLayer.activeLayer,'top');
for(const mode of ['tune-length','tune-pair','tune-skew']) {
  const snapshot=fixture(true);
  if(mode==='tune-skew') {snapshot.pads[3].atNm=at(80,11);snapshot.traces[1].pointsNm[1]=at(80,11);}
  const start=op('start',{mode,netId:'P',anchorId:'PSEG:0',atNm:at(15,10),layer:'top',widthNm:nm(.25),behavior:'shove',angle:'45',pair,tuning:{...tuning,targetNm:mode==='tune-skew'?0:tuning.targetNm}});
  const moved=op('move',{atNm:at(65,10)}), fixed=op('fix',{atNm:at(65,10),finish:true});
  const result=run(mode+'-native',[op('init',{snapshot}),start,moved,op('checkpoint'),fixed]);
  const last=result.at(-1); assert.equal(last.status,'idle'); assert(last.traces.length>2); assert.equal(last.metrics.mode,mode);
  assert(last.traces.every(trace=>trace.sourceId==='PSEG:0'||trace.sourceId==='NSEG:0'));
  assert.equal(last.metrics.tuningStatus,'tuned');
  if(mode==='tune-skew') assert(Math.abs(last.metrics.skewNm)<=tuning.toleranceNm);
  else assert(Math.abs(last.metrics.lengthNm-tuning.targetNm)<=tuning.toleranceNm);
  const restored=run(mode+'-restore-configure',[op('init',{snapshot}),start,moved,op('checkpoint'),fixed,op('restore'),op('configure',{tuning:{...tuning,targetNm:mode==='tune-skew'?0:nm(82)}}),fixed]).at(-1);
  assert.equal(restored.status,'idle'); assert.equal(restored.metrics.tuningStatus,'tuned');
  const cancelled=run(mode+'-cancel',[op('init',{snapshot}),start,moved,op('cancel')]).at(-1);
  assert.equal(cancelled.traces.length,2); assert.equal(cancelled.status,'idle');
  const rounded=structuredClone(snapshot); rounded.traces=last.traces.map(trace=>({...trace,pointsNm:trace.pointsNm.map(point=>point.map(value=>Math.round(value/1000)*1000))}));
  const measured=run(mode+'-rounded-measure',[op('measure',{snapshot:rounded,mode,netId:'P',atNm:at(15,10),pair,tuning:{...tuning,targetNm:mode==='tune-skew'?0:tuning.targetNm}})]).at(-1);
  assert.equal(measured.metrics.tuningStatus,'tuned');
  if(mode!=='tune-length') assert.equal(measured.metrics.skewNm,measured.metrics.positiveLengthNm-measured.metrics.negativeLengthNm);
  if(mode==='tune-length') {
    const strict=run('rounded-measure-detects-quantization',[op('measure',{snapshot:rounded,mode,netId:'P',atNm:at(15,10),tuning:{targetNm:last.metrics.lengthNm,toleranceNm:1}})]).at(-1);
    assert.notEqual(strict.metrics.tuningStatus,'tuned');
  }
}
const negative=fixture(true); negative.pads[2].atNm=at(80,10); negative.traces[0].pointsNm[1]=at(80,10);
const negativeStart=op('start',{mode:'tune-skew',netId:'N',anchorId:'NSEG:0',atNm:at(15,11),layer:'top',widthNm:nm(.25),pair,tuning:{...tuning,targetNm:nm(-1)}});
const negativeResult=run('skew-negative-net-negative-target',[op('init',{snapshot:negative}),negativeStart,op('move',{atNm:at(65,13)}),op('flip'),op('flip'),op('fix',{atNm:at(65,13),finish:true})]).at(-1);
assert.equal(negativeResult.metrics.tuningStatus,'tuned'); assert(Math.abs(negativeResult.metrics.skewNm-nm(-1))<=tuning.toleranceNm);
const negativeRounded=structuredClone(negative); negativeRounded.traces=negativeResult.traces.map(trace=>({...trace,pointsNm:trace.pointsNm.map(point=>point.map(value=>Math.round(value/1000)*1000))}));
const vertical=negativeRounded.traces.find(trace=>trace.netId==='N'&&trace.pointsNm[0][0]===trace.pointsNm[1][0]); assert(vertical);
const linked=run('skew-measure-from-uncoupled-meander',[op('measure',{snapshot:negativeRounded,mode:'tune-skew',netId:'N',anchorId:vertical.id,atNm:vertical.pointsNm[0],pair,tuning:{targetNm:nm(-1),toleranceNm:tuning.toleranceNm}})]).at(-1);
assert.equal(linked.metrics.tuningStatus,'tuned'); assert(Math.abs(linked.metrics.skewNm-nm(-1))<=tuning.toleranceNm);
const source=fixture(true), lengthStart=op('start',{mode:'tune-length',netId:'P',anchorId:'PSEG:0',atNm:at(15,10),layer:'top',widthNm:nm(.25),tuning:{...tuning,targetNm:nm(1000)}});
assert.equal(run('unreachable-tuning-target',[op('init',{snapshot:source}),lengthStart,op('move',{atNm:at(65,10)})]).at(-1).metrics.tuningStatus,'too-short');
const multilayer=fixture(true); multilayer.traces=[{...multilayer.traces[0],pointsNm:[at(5,10),at(30,10)]},{...multilayer.traces[0],id:'PLOW:0',sourceId:'PLOW:0',layer:'bottom',pointsNm:[at(30,10),at(75,10)]}];
multilayer.vias=[{id:'VP',sourceId:'VP',netId:'P',atNm:at(30,10),drillNm:nm(.4),diameterNm:nm(.8)}];
const path=run('native-multilayer-path-measure',[op('measure',{snapshot:multilayer,mode:'tune-length',netId:'P',atNm:at(15,10),tuning:{targetNm:nm(71.6),toleranceNm:10}})]).at(-1);
assert.equal(path.metrics.lengthNm,nm(71.6)); assert.equal(path.metrics.tuningStatus,'tuned');
const missing=run('reject-invented-pair-net',[op('init',{snapshot:fixture()}),{...routeStart,params:{...routeStart.params,pair:{...pair,negativeNetId:'missing'}}}],true).at(-1);
assert.match(missing.error,/Unknown native net/);
const angle=run('reject-unsupported-differential-angle',[op('init',{snapshot:fixture()}),{...routeStart,params:{...routeStart.params,angle:'orthogonal'}}],true).at(-1);
assert.match(angle.error,/45-degree/);
const overflow=run('reject-skew-tolerance-overflow',[op('init',{snapshot:fixture(true)}),op('start',{mode:'tune-skew',netId:'P',anchorId:'PSEG:0',atNm:at(15,10),layer:'top',widthNm:nm(.25),pair,tuning:{...tuning,targetNm:1_400_000_000,toleranceNm:1_400_000_000}})],true).at(-1);
assert.match(overflow.error,/native signed range/);
const narrow=fixture(); narrow.sizeNm=at(100,5); for(const pad of narrow.pads) pad.atNm[1]-=nm(8);
const narrowStart={...routeStart,params:{...routeStart.params,atNm:at(5,2),pair:{...pair,viaGapNm:nm(10)}}};
const rejectedVia=run('paired-via-failure-keeps-gesture',[op('init',{snapshot:narrow}),narrowStart,op('move',{atNm:at(30,2)}),op('via',{layer:'bottom'}),op('move',{atNm:at(75,2),anchorId:'pad:P2'}),op('fix',{atNm:at(75,2),anchorId:'pad:P2',finish:true})],true);
assert(rejectedVia[4].error); assert.equal(rejectedVia.at(-1).status,'idle'); assert.equal(rejectedVia.at(-1).vias.length,0); assert.equal(rejectedVia.at(-1).traces.length,2);
async function dynamicPairVia() {
  const child=spawn(executable,[],{windowsHide:true,env:{...process.env,PATH:resolve(root,'.tools/kicad-pns-build/deps/wx-3.3.3/lib/vc14x_x64_dll')+';'+process.env.PATH}});
  const log=[], pending=new Map(); let sequence=0;
  createInterface({input:child.stdout}).on('line',line=>{const reply=JSON.parse(line), waiter=pending.get(reply.id); if(waiter){pending.delete(reply.id);clearTimeout(waiter.timer);waiter.resolve(reply);}});
  child.on('error',error=>{for(const waiter of pending.values())waiter.reject(error);});
  const ended=new Promise(resolve=>child.on('exit',code=>{for(const waiter of pending.values())waiter.reject(new Error('Native process exited: '+code));resolve(code);}));
  async function call(request) {
    const input={id:++sequence,...request};
    const reply=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(new Error('Dynamic paired-via test timed out'));},10000);pending.set(input.id,{resolve,reject,timer});child.stdin.write(JSON.stringify(input)+'\n');});
    log.push({input,reply}); assert.equal(reply.ok,true,reply.error);return reply.result.state;
  }
  try {
    await call(op('hello'));await call(op('init',{snapshot:stacked}));await call(routeStart);
    await call(op('move',{atNm:at(30,10)}));await call(op('fix',{atNm:at(30,10),finish:false}));
    await call(op('via',{layer:'inner2'}));const back=await call(op('back'));
    const top=back.traces.find(trace=>trace.layer==='top'&&trace.netId==='P');assert(top);
    await call(op('move',{atNm:top.pointsNm[1],anchorId:top.id}));
    const repeated=await call(op('via',{layer:'inner2'}));assert.equal(repeated.vias.length,2);
    await call(endMove);await call(op('checkpoint'));assert.equal((await call(endFix)).status,'idle');
    await call(op('restore'));const final=await call(endFix);assert.equal(final.status,'idle');assert.equal(final.vias.length,2);
    assert(final.traces.some(trace=>trace.layer==='top'));assert(final.traces.some(trace=>trace.layer==='inner2'));
    console.log('PASS dynamic-paired-corner-anchor-via-replay');
  } finally {child.stdin.end();writeFileSync(resolve(evidence,'dynamic-paired-corner-anchor-via-replay.json'),JSON.stringify(log,null,2));}
  assert.equal(await ended,0);
}
await dynamicPairVia();
console.log('Native advanced routing verification passed:',evidence);
