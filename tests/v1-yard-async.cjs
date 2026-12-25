// Actual interactive update uses worker while retaining a coherent old yard.
// Explicit stepping and replacement of the colony cancel pending artifacts.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const url=process.argv[2]||'http://127.0.0.1:8179/v1/';
 for(const fail of [false,true]){
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);if(fail)await p.route('**/yard-worker.js*',r=>r.abort());await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 const data=await p.evaluate(async fail=>{
  const a=afterbloomV1,s=a.sim,wait=ms=>new Promise(r=>setTimeout(r,ms)),yard=()=>a.world.root.children.find(o=>o.name.startsWith('Yard /'));
  const start=()=>{a.reset(19);s.state.v1Auto=true;a.step(0);};
  const sample=()=>[a.world.surfaceHeight(0,0),a.world.surfaceHeight(4,3),a.world.coastalSupport(8,8)];
  const buildAge=()=>{for(let i=0;i<280;i++)s.update(.025);};
  async function settle(limit=150){for(let i=0;i<limit;i++){await wait(100);a.world.update(0,s.state.age,true);if(!a.world.performance.pending)return true;}return false;}
  start();const first=yard(),support=sample();buildAge();a.world.update(0,s.state.age,true);
  const preserved=yard()===first&&JSON.stringify(support)===JSON.stringify(sample()),sent=a.world.performance.pending;
  const settled=await settle(),changed=yard()!==first,stats=a.world.performance;
  if(fail)return {fail,preserved,sent,settled,changed,stats,gl:a.renderer.getContext().getError()};
  // Same simulation snapshot, force a synchronous rebuild via reset/replay,
  // and compare actual packed-support samples.
  const after=sample(),workerYard=yard();
  start();buildAge();a.world.update(0,s.state.age);const sync=sample(),sameSupport=JSON.stringify(after)===JSON.stringify(sync);
  // A secondary pile-fragment update can supersede the in-flight art;
  // it must not publish the older snapshot just because walkability matches.
  start();buildAge();a.world.update(0,s.state.age,true);const oldYard=yard(),oldCount=a.world.performance.workerDiscarded;
  const pile=s.state.land.find(c=>c.pile?.more?.length>0).pile.more[0];pile.uid=(pile.uid??0)+1000000;
  let discarded=false,staleInstalled=false;
  for(let i=0;i<150&&!discarded;i++){await wait(100);a.world.update(0,s.state.age,true);discarded=a.world.performance.workerDiscarded>oldCount;if(!discarded&&yard()!==oldYard)staleInstalled=true;}
  // The next current-signature build must complete (not starve forever).
  a.world.update(0,s.state.age,true);const freshSettled=await settle(),newerInstalled=yard()!==oldYard;
  // After three successive obsolete snapshots, the old yard must catch up
  // even if rapid noncritical mutations otherwise prevent a worker commit.
  start();buildAge();a.world.update(0,s.state.age,true);const churnYard=yard(),churnCount=a.world.performance.workerDiscarded;
  const churn=s.state.land.find(c=>c.pile?.more?.length>0).pile.more[0];
  for(let round=0;round<3;round++){
   if(!a.world.performance.pending)throw Error('worker not pending in churn case');
   churn.uid=(churn.uid??0)+100000;
   for(let i=0;i<150&&a.world.performance.workerDiscarded<churnCount+round+1;i++){await wait(100);a.world.update(0,s.state.age,true);}
   if(a.world.performance.workerDiscarded!==churnCount+round+1)throw Error('obsolete worker not discarded');
   if(round<2)a.world.update(0,s.state.age,true);
  }
  const barrierUsed=a.world.performance.criticalPending;const churnSettled=await settle();const churnCaughtUp=barrierUsed&&churnSettled&&yard()!==churnYard&&!a.world.performance.pending;
  // Reset after one or more actual staged GL uploads. Every registered
  // staged geometry is disposed through the normal Three owner, including
  // those not yet visible. The replacement colony cannot see stale buffers.
  start();buildAge();a.world.update(0,s.state.age,true);
  const warmBefore=a.world.performance.warmFrames,gl=a.renderer.getContext(),origDelete=gl.deleteBuffer.bind(gl);let deleted=0;
  gl.deleteBuffer=(...args)=>{deleted++;return origDelete(...args);};
  let uploadBegan=false;
  for(let i=0;i<150&&a.world.performance.pending;i++){await wait(100);a.world.update(0,s.state.age,true);if(a.world.performance.uploadPending&&a.world.performance.warmFrames>warmBefore){uploadBegan=true;break;}}
  a.reset(25);a.step(0);
  const uploadCancelled=uploadBegan&&!a.world.performance.pending&&!a.world.performance.uploadPending&&deleted>0;
  gl.deleteBuffer=origDelete;
  // Start a worker then supersede the snapshot with a different colony.
  start();buildAge();a.world.update(0,s.state.age,true);const beforeReset=a.world.performance.pending;
  a.reset(25);a.step(0);const replacement=yard();await wait(2200);a.world.update(0,s.state.age,true);
  return {fail,preserved,sent,settled,changed,stats,sameSupport,discarded,staleInstalled,freshSettled,newerInstalled,barrierUsed,churnCaughtUp,uploadCancelled,beforeReset,resetSurvives:yard()===replacement&&yard()!==workerYard&&!a.world.performance.pending,gl:a.renderer.getContext().getError()};
 },fail);
 console.log(data);assert.ok(data.preserved&&data.sent&&data.settled&&data.changed&&data.gl===0);
 if(fail)assert.ok(data.stats.workerDisabled&&data.stats.workerSwaps===0);else assert.ok(data.stats.workerSwaps>=1&&!data.stats.workerDisabled&&data.sameSupport&&data.discarded&&!data.staleInstalled&&data.freshSettled&&data.newerInstalled&&data.churnCaughtUp&&data.uploadCancelled&&data.beforeReset&&data.resetSurvives);
 assert.deepEqual(errors,[]);await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
